import { createHmac, randomBytes, randomUUID } from "node:crypto";
import { env } from "node:process";
import type Stripe from "stripe";
import type { PoolClient } from "pg";
import { billingPeriod, CHECKOUT_VERSION, stripeObjectId, validCheckoutSubdomain, type CheckoutDetails } from "./checkout-details";
import { createSubscription, findOrCreateUser, insertAdEvent, query, withTransaction, type OpfSiteRow } from "./db";
import { sendSiteCompletionEmail } from "./email";
import { deleteDraftHTML, getDraftHTML, getSiteHTML } from "./r2";
import { CURRENCY, INITIAL_FEE, stripe } from "./stripe";
import type { SiteFormData } from "./site-form";

export function checkoutIsPaid(session: Stripe.Checkout.Session): boolean {
  return session.mode === "subscription" && session.status === "complete" && session.payment_status === "paid" &&
    (session.metadata?.checkoutVersion !== CHECKOUT_VERSION || (session.currency === CURRENCY && session.amount_total === INITIAL_FEE));
}

export async function getCheckoutSite(session: Stripe.Checkout.Session): Promise<OpfSiteRow | undefined> {
  const result = await query<OpfSiteRow>(`SELECT s.* FROM opf_sites s
    LEFT JOIN opf_subscriptions sub ON sub.id = s.subscription_id
    WHERE s.stripe_checkout_id = $1 OR (s.stripe_checkout_id IS NULL AND sub.stripe_subscription_id = $2)
    ORDER BY (s.stripe_checkout_id IS NOT NULL) DESC, s.created_at LIMIT 1`, [session.id, stripeObjectId(session.subscription)]);
  return result.rows[0];
}

async function readDraft(session: Stripe.Checkout.Session) {
  const meta = session.metadata ?? {};
  const draftId = meta.draftId;
  if (!draftId) throw new Error("Checkout draft reference is missing");
  const draft = (await query<{ html: string; metadata: CheckoutDetails | null }>(
    "SELECT html, metadata FROM opf_drafts WHERE draft_id = $1", [draftId],
  )).rows[0];
  if (meta.checkoutVersion === CHECKOUT_VERSION) {
    if (!draft?.html || !draft.metadata?.formData) throw new Error("Paid checkout draft is unavailable");
    return { draftId, html: draft.html, details: draft.metadata, legacy: false };
  }
  const html = draft?.html ?? await getDraftHTML(draftId);
  if (!html || !meta.subdomain) throw new Error("Legacy paid checkout draft is unavailable");
  const details: CheckoutDetails = {
    formData: {
      siteName: meta.siteName ?? "", catchphrase: meta.catchphrase ?? "", description: meta.description ?? "",
      contactInfo: meta.contactInfo ?? "", colorTheme: (meta.colorTheme ?? "clean-light") as SiteFormData["colorTheme"],
      email: meta.email ?? "", subdomain: meta.subdomain,
    },
    attribution: meta,
  };
  return { draftId, html, details, legacy: true };
}

const lockCheckout = (client: PoolClient, id: string) => client.query("SELECT pg_advisory_xact_lock(hashtextextended($1, 0))", [id]);

async function reserveSite(session: Stripe.Checkout.Session, subscription: Stripe.Subscription, draft: Awaited<ReturnType<typeof readDraft>>) {
  const input = draft.details.formData;
  const email = (session.customer_details?.email ?? input.email).trim();
  if (!email) throw new Error("Paid checkout customer email is missing");
  return withTransaction(async (client) => {
    await lockCheckout(client, session.id);
    const reserved = (await client.query<OpfSiteRow>("SELECT * FROM opf_sites WHERE stripe_checkout_id = $1", [session.id])).rows[0];
    if (reserved) return reserved;
    const user = await findOrCreateUser(email, stripeObjectId(subscription.customer) ?? undefined, client);
    const record = await createSubscription({
      userId: user.id, stripeSubscriptionId: subscription.id, status: subscription.status, ...billingPeriod(subscription),
    }, client);
    const existing = (await client.query<OpfSiteRow>("SELECT * FROM opf_sites WHERE subscription_id = $1 ORDER BY created_at LIMIT 1", [record.id])).rows[0];
    if (existing?.is_published) return existing;

    for (let attempt = 0; attempt < 5; attempt++) {
      const preferred = input.subdomain;
      const subdomain = draft.legacy && attempt === 0 && validCheckoutSubdomain(preferred) ? preferred : `site-${randomBytes(9).toString("hex")}`;
      if (await getSiteHTML(subdomain)) continue;
      const site = (await client.query<OpfSiteRow>(`INSERT INTO opf_sites
        (user_id, subscription_id, subdomain, r2_key, site_name, is_active, is_published, input_snapshot,
          revision_token, revision_token_expires_at, stripe_checkout_id)
        VALUES ($1,$2,$3,$4,$5,true,false,$6,$7,NOW() + INTERVAL '30 days',$8)
        ON CONFLICT DO NOTHING RETURNING *`, [user.id, record.id, subdomain, `${subdomain}/index.html`, input.siteName,
        { ...input, email, subdomain }, randomUUID(), session.id])).rows[0];
      if (site) return site;
    }
    throw new Error("Unable to reserve a site address");
  });
}

export async function publishPaidCheckout(session: Stripe.Checkout.Session): Promise<void> {
  if (!checkoutIsPaid(session)) return;
  const previous = await getCheckoutSite(session);
  if (previous?.is_published && (previous.completion_email_sent_at || !previous.stripe_checkout_id)) return;
  const workerUrl = env.WORKER_URL;
  const secret = env.UPLOAD_SECRET;
  const subscriptionId = stripeObjectId(session.subscription);
  if (!workerUrl || !secret || !subscriptionId) throw new Error("Checkout publication configuration is incomplete");

  const draft = await readDraft(session);
  const subscription = await stripe.subscriptions.retrieve(subscriptionId);
  const site = previous ?? await reserveSite(session, subscription, draft);
  if (!site.stripe_checkout_id) return;
  const email = (session.customer_details?.email ?? draft.details.formData.email).trim();
  const { subdomain } = site;
  await withTransaction(async (client) => {
    await lockCheckout(client, session.id);
    const fresh = (await client.query<OpfSiteRow>("SELECT * FROM opf_sites WHERE id = $1", [site.id])).rows[0];
    if (!fresh) throw new Error("Checkout site reservation is missing");
    if (fresh.is_published) return;
    const password = createHmac("sha256", secret).update(`oneflash-site:${session.id}`).digest("base64url").slice(0, 24);
    const response = await fetch(`${workerUrl}/_api/publish`, {
      method: "POST", headers: { "Content-Type": "application/json" }, signal: AbortSignal.timeout(15000),
      body: JSON.stringify({ subdomain, html: draft.html, secret, password, email, formData: { ...draft.details.formData, subdomain, email } }),
    });
    if (!response.ok) throw new Error(`Worker publication HTTP ${response.status}`);
    await client.query("UPDATE opf_sites SET is_published = true, updated_at = NOW() WHERE id = $1", [site.id]);
    const tags = draft.details.attribution;
    await client.query("SAVEPOINT checkout_ad_event");
    try {
      await insertAdEvent({ eventType: "subscribed", userId: site.user_id,
        utmSource: tags.utm_source, utmMedium: tags.utm_medium, utmCampaign: tags.utm_campaign,
        utmContent: tags.utm_content, utmTerm: tags.utm_term, gclid: tags.gclid, twclid: tags.twclid,
        sessionId: tags.session_id,
      }, client);
    } catch (error) {
      await client.query("ROLLBACK TO SAVEPOINT checkout_ad_event");
      console.warn("[checkout] Ad event could not be recorded", error);
    }
  });
  await withTransaction(async (client) => {
    await lockCheckout(client, session.id);
    const fresh = (await client.query<OpfSiteRow>("SELECT * FROM opf_sites WHERE id = $1", [site.id])).rows[0];
    if (fresh?.completion_email_sent_at) return;
    const appUrl = env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
    await sendSiteCompletionEmail({
      to: email, siteName: site.site_name ?? "", publicUrl: `${workerUrl}/s/${subdomain}`,
      revisionUrl: `${appUrl}/revise?token=${site.revision_token}`, billingPortalUrl: `${appUrl}/manage`,
      idempotencyKey: `oneflash-completion/${session.id}`,
    });
    await client.query("UPDATE opf_sites SET completion_email_sent_at = NOW() WHERE id = $1", [site.id]);
  });
  await deleteDraftHTML(draft.draftId).catch((error) => console.warn("[checkout] Draft cleanup failed", error));
}
