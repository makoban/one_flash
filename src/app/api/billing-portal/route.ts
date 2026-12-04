import { createHash, randomBytes } from "node:crypto";
import { env } from "node:process";
import { NextRequest, NextResponse } from "next/server";
import { stripe } from "@/lib/stripe";
import { ensureTablesExist, withTransaction } from "@/lib/db";
import { sendBillingAccessEmail } from "@/lib/email";
import { stripeObjectId } from "@/lib/checkout-details";

const noStore = { "Cache-Control": "no-store" };
const hash = (value: string) => createHash("sha256").update(value).digest("hex");

export async function POST(request: NextRequest): Promise<NextResponse> {
  const value: unknown = await request.json().catch(() => null);
  if (!value || typeof value !== "object") return NextResponse.json({ error: "入力をご確認ください。" }, { status: 400, headers: noStore });
  const { open, email } = value as { open?: unknown; email?: unknown };
  const token = request.cookies.get("oneflash-billing-access")?.value;
  const appUrl = env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
  try {
    await ensureTablesExist();
    if (open === true) {
      if (!token || !/^[A-Za-z0-9_-]{43}$/u.test(token)) {
        return NextResponse.json({ error: "確認メールから契約管理を開いてください。" }, { status: 410, headers: noStore });
      }
      const url = await withTransaction(async (client) => {
        const result = await client.query<{ stripe_subscription_id: string }>(`DELETE FROM opf_billing_links links
          USING opf_subscriptions sub
          WHERE links.token_hash = $1 AND links.expires_at > NOW() AND sub.id = links.subscription_id
          RETURNING sub.stripe_subscription_id`, [hash(token)]);
        const record = result.rows[0];
        if (!record) return null;
        const subscription = await stripe.subscriptions.retrieve(record.stripe_subscription_id);
        const customer = stripeObjectId(subscription.customer);
        if (!customer) throw new Error("Stripe customer missing for subscription");
        const portal = await stripe.billingPortal.sessions.create({ customer, return_url: `${appUrl}/manage`, locale: "ja" });
        return portal.url;
      });
      const reply = url ? NextResponse.json({ url }, { headers: noStore }) :
        NextResponse.json({ error: "このリンクは無効か、有効期限が切れています。メールをもう一度お申し込みください。" }, { status: 410, headers: noStore });
      reply.cookies.delete("oneflash-billing-access");
      return reply;
    }

    const address = typeof email === "string" ? email.trim().toLowerCase() : "";
    if (address.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(address)) {
      return NextResponse.json({ error: "メールアドレスをご確認ください。" }, { status: 400, headers: noStore });
    }
    const links = await withTransaction(async (client) => {
      // Rate-limit delivery per address in addition to the request IP limit.
      await client.query("SELECT pg_advisory_xact_lock(hashtextextended($1, 0))", [`oneflash-billing:${address}`]);
      await client.query("DELETE FROM opf_billing_links WHERE expires_at <= NOW()");
      const sites = (await client.query<{ id: string; name: string }>(`SELECT DISTINCT ON (sub.id)
        sub.id, COALESCE(s.site_name, s.subdomain, 'OnePage-Flash') AS name
        FROM opf_subscriptions sub
        JOIN opf_users u ON u.id = sub.user_id
        LEFT JOIN opf_sites s ON s.subscription_id = sub.id
        WHERE lower(u.email) = $1 AND sub.payment_source = 'stripe' AND sub.stripe_subscription_id IS NOT NULL
          AND NOT EXISTS (SELECT 1 FROM opf_billing_links recent
            WHERE recent.subscription_id = sub.id AND recent.expires_at > NOW() + INTERVAL '14 minutes')
        ORDER BY sub.id, s.created_at DESC`, [address])).rows;
      const entries = [];
      for (const site of sites) {
        const token = randomBytes(32).toString("base64url");
        await client.query("INSERT INTO opf_billing_links (token_hash, subscription_id) VALUES ($1,$2)", [hash(token), site.id]);
        entries.push({ siteName: site.name, url: `${appUrl}/manage/access?token=${token}` });
      }
      return entries;
    });
    if (links.length) await sendBillingAccessEmail(address, links);
    return NextResponse.json({ sent: true }, { headers: noStore });
  } catch (error) {
    console.error("[billing-portal] Request failed", error);
    return NextResponse.json({ error: "契約管理を一時的に開けません。少し時間を置いてお試しください。" }, { status: 503, headers: noStore });
  }
}
