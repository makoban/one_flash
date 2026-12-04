/**
 * API Route: POST /api/webhook/stripe
 *
 * Stripe Webhook を受信してサブスクリプション関連の処理を実行する。
 *
 * 対応イベント:
 *   - checkout.session.completed   → サイト公開 + DB登録 + メール送信
 *   - customer.subscription.updated → サブスク状態更新
 *   - customer.subscription.deleted → サイト非公開化
 *   - invoice.payment_succeeded     → 期間更新
 *   - invoice.payment_failed        → past_due に更新
 */

import { NextRequest, NextResponse } from "next/server";
import { stripe } from "@/lib/stripe";
import {
  ensureTablesExist,
  getSubscriptionByStripeId,
  getSiteBySubscriptionId,
  updateSubscriptionStatus,
  updateSiteIsActive,
  query,
} from "@/lib/db";
import { deactivateSite } from "@/lib/r2";
import { sendPaymentFailureEmail } from "@/lib/email";
import { notifyCustomerError } from "@/lib/slack";
import { isOnePageFlashCheckoutMetadata } from "@/lib/stripe-checkout-ownership.mjs";
import { env } from "node:process";
import { publishPaidCheckout } from "@/lib/checkout-publication";
import { billingPeriod } from "@/lib/checkout-details";
import type Stripe from "stripe";

export const runtime = "nodejs";

// ---------------------------------------------------------------------------
// ハンドラー
// ---------------------------------------------------------------------------

export async function POST(request: NextRequest): Promise<NextResponse> {
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;

  if (!webhookSecret) {
    console.error("[webhook/stripe] STRIPE_WEBHOOK_SECRET is not set");
    return NextResponse.json(
      { error: "Webhook secret not configured" },
      { status: 500 }
    );
  }

  const rawBody = await request.text();
  const signature = request.headers.get("stripe-signature");

  if (!signature) {
    return NextResponse.json(
      { error: "Missing stripe-signature header" },
      { status: 400 }
    );
  }

  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(rawBody, signature, webhookSecret);
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : "Webhook signature verification failed";
    console.error("[webhook/stripe] Signature verification failed:", message);
    return NextResponse.json({ error: message }, { status: 400 });
  }

  const configuredMode = /^(?:sk|rk)_live_/.test(env.STRIPE_SECRET_KEY ?? "");
  if (event.livemode !== configuredMode) {
    return NextResponse.json({ error: "Stripe mode mismatch" }, { status: 400 });
  }

  console.log(`[webhook/stripe] Event received: ${event.type} (${event.id})`);

  try {
    if (event.type === "checkout.session.completed" &&
      !isOnePageFlashCheckoutMetadata((event.data.object as Stripe.Checkout.Session).metadata)) {
      return NextResponse.json({ received: true });
    }
    await ensureTablesExist();
    switch (event.type) {
      case "checkout.session.completed":
        await publishPaidCheckout(event.data.object as Stripe.Checkout.Session);
        break;

      case "customer.subscription.updated":
        await handleSubscriptionUpdated(event.data.object as Stripe.Subscription);
        break;

      case "customer.subscription.deleted":
        await handleSubscriptionDeleted(event.data.object as Stripe.Subscription);
        break;

      case "invoice.payment_succeeded":
        await handlePaymentSucceeded(event.data.object as Stripe.Invoice);
        break;

      case "invoice.payment_failed":
        await handlePaymentFailed(event.data.object as Stripe.Invoice);
        break;

      default:
        console.log(`[webhook/stripe] Unhandled event type: ${event.type}`);
    }
  } catch (error: unknown) {
    console.error(`[webhook/stripe] Error handling ${event.type}:`, error);
    await notifyCustomerError("webhook/stripe", `イベント処理失敗: ${event.type}`, {
      event_id: event.id,
      error: error instanceof Error ? error.message : String(error),
    }).catch(() => undefined);
    return NextResponse.json({ error: "Event processing failed" }, { status: 500 });
  }

  return NextResponse.json({ received: true }, { status: 200 });
}

// ---------------------------------------------------------------------------
// Invoice からサブスクリプションIDを取り出すヘルパー
// Stripe API 2025+ で invoice.subscription が廃止され
// invoice.parent.subscription_details.subscription に移動したため両対応
// ---------------------------------------------------------------------------

function extractSubscriptionId(invoice: Stripe.Invoice): string | null {
  const data = invoice as unknown as Record<string, unknown>;
  const parent = data.parent as
    | { subscription_details?: { subscription?: string | { id?: string } } }
    | undefined;
  const raw = parent?.subscription_details?.subscription ?? data.subscription;
  if (!raw) return null;
  return typeof raw === "string" ? raw : (raw as { id?: string }).id ?? null;
}

// ---------------------------------------------------------------------------
// customer.subscription.updated
// サブスク状態変更（cancel_at_period_end 等）
// ---------------------------------------------------------------------------

async function handleSubscriptionUpdated(subscription: Stripe.Subscription): Promise<void> {
  const existing = await getSubscriptionByStripeId(subscription.id);
  if (!existing) {
    console.log(`[webhook/stripe] Subscription not found in DB: ${subscription.id}`);
    return;
  }

  const { currentPeriodStart, currentPeriodEnd } = billingPeriod(subscription);

  await query(
    `UPDATE opf_subscriptions SET
       status = $2,
       cancel_at_period_end = $3,
       current_period_start = $4,
       current_period_end = $5,
       updated_at = NOW()
     WHERE stripe_subscription_id = $1`,
    [
      subscription.id,
      subscription.status,
      subscription.cancel_at_period_end,
      currentPeriodStart ?? null,
      currentPeriodEnd ?? null,
    ]
  );

  console.log(`[webhook/stripe] Subscription updated: ${subscription.id} → ${subscription.status}`);
}

// ---------------------------------------------------------------------------
// customer.subscription.deleted
// サブスク解約完了 → サイト非公開化
// ---------------------------------------------------------------------------

async function handleSubscriptionDeleted(subscription: Stripe.Subscription): Promise<void> {
  // DB: ステータス更新
  await updateSubscriptionStatus(subscription.id, "canceled", new Date());

  // DB: サイトの is_active を false に
  const sub = await getSubscriptionByStripeId(subscription.id);
  if (sub) {
    const site = await getSiteBySubscriptionId(sub.id);
    if (site) {
      if (site.is_active) {
        await deactivateSite(site.subdomain, site.site_name ?? "");
        await updateSiteIsActive(site.subdomain, false);
      }

      console.log(`[webhook/stripe] Site deactivated: ${site.subdomain}`);
    }
  }

  console.log(`[webhook/stripe] Subscription deleted: ${subscription.id}`);
}

// ---------------------------------------------------------------------------
// invoice.payment_succeeded
// 月次決済成功 → 期間更新
// ---------------------------------------------------------------------------

async function handlePaymentSucceeded(invoice: Stripe.Invoice): Promise<void> {
  // サブスクIDを取得（Stripe API 2025+ の新形状に対応）
  const subId = extractSubscriptionId(invoice);
  if (!subId || !(await getSubscriptionByStripeId(subId))) return;
  await handleSubscriptionUpdated(await stripe.subscriptions.retrieve(subId));

  console.log(`[webhook/stripe] Payment succeeded for subscription: ${subId}`);
}

// ---------------------------------------------------------------------------
// invoice.payment_failed
// 決済失敗 → past_due に更新
// ---------------------------------------------------------------------------

async function handlePaymentFailed(invoice: Stripe.Invoice): Promise<void> {
  // サブスクIDを取得（Stripe API 2025+ の新形状に対応）
  const subId = extractSubscriptionId(invoice);

  if (!subId) return;

  await updateSubscriptionStatus(subId, "past_due");
  console.warn(`[webhook/stripe] Payment failed for subscription: ${subId}`);

  // ユーザーへ決済失敗通知メールを送信
  try {
    const sub = await getSubscriptionByStripeId(subId);
    if (sub) {
      const site = await getSiteBySubscriptionId(sub.id);
      if (site) {
        const userResult = await query<{ email: string }>(
          `SELECT email FROM opf_users WHERE id = $1`,
          [site.user_id]
        );
        const email = userResult.rows[0]?.email;
        if (email) {
          const appUrl = env.NEXT_PUBLIC_APP_URL ?? "https://oneflash.bantex.jp";
          const billingPortalUrl = `${appUrl}/manage`;
          await sendPaymentFailureEmail({
            to: email,
            siteName: site.site_name ?? site.subdomain,
            billingPortalUrl,
          });
          console.log(`[webhook/stripe] Payment failure email sent to ${email}`);
        }
      }
    }
  } catch (emailErr) {
    console.error("[webhook/stripe] Failed to send payment failure email:", emailErr);
    await notifyCustomerError("webhook/stripe", "決済失敗通知メール送信失敗", {
      subscription_id: subId,
      error: emailErr instanceof Error ? emailErr.message : String(emailErr),
    });
  }
}
