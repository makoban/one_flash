import { env } from "node:process";
import { NextRequest, NextResponse } from "next/server";
import { stripe, INITIAL_FEE, MONTHLY_FEE, CURRENCY } from "@/lib/stripe";
import { TRIAL_DAYS } from "@/lib/oneflash-offer";
import { ONEPAGE_FLASH_CHECKOUT_APP } from "@/lib/stripe-checkout-ownership.mjs";
import { ensureTablesExist, query } from "@/lib/db";
import { checkoutDetails, checkoutDraftId, CHECKOUT_VERSION } from "@/lib/checkout-details";
import { verifyCheckoutProof } from "@/lib/checkout-proof";
import { notifyCustomerError } from "@/lib/slack";

export async function POST(request: NextRequest): Promise<NextResponse> {
  const value: unknown = await request.json().catch(() => null);
  if (!value || typeof value !== "object") {
    return NextResponse.json({ error: "内容を読み込めませんでした。プレビュー画面からもう一度お試しください。" }, { status: 400 });
  }
  const { formData, html, utm, sessionId, attemptId, checkoutProof } = value as Record<string, unknown>;
  const details = checkoutDetails(formData, utm, sessionId);
  if (!details || typeof html !== "string" || html.trim().length === 0 || Buffer.byteLength(html) > 2_000_000) {
    return NextResponse.json({ error: "入力内容を確認して、プレビューからもう一度お試しください。" }, { status: 400 });
  }
  const input = details.formData;
  if (!verifyCheckoutProof(input, html, checkoutProof)) {
    return NextResponse.json({ error: "プレビューの有効期限が切れました。入力を保ったまま、もう一度プレビューを作ってください。" }, { status: 409 });
  }
  try {
    await ensureTablesExist();
    const draftId = checkoutDraftId(details, html, attemptId);
    await query(`INSERT INTO opf_drafts (draft_id, html, metadata, expires_at)
      VALUES ($1, $2, $3, NOW() + INTERVAL '7 days') ON CONFLICT (draft_id) DO NOTHING`, [draftId, html, details]);
    const appUrl = env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
    const session = await stripe.checkout.sessions.create({
      payment_method_types: ["card"],
      line_items: [
        {
          price_data: {
            currency: CURRENCY,
            product_data: { name: "OnePage-Flash 初期制作費", description: `「${input.siteName}」のホームページ制作` },
            unit_amount: INITIAL_FEE,
          },
          quantity: 1,
        },
        {
          price_data: {
            currency: CURRENCY,
            product_data: { name: "OnePage-Flash 月額利用料", description: "ホームページ公開・維持費" },
            unit_amount: MONTHLY_FEE,
            recurring: { interval: "month" },
          },
          quantity: 1,
        },
      ],
      mode: "subscription",
      subscription_data: { trial_period_days: TRIAL_DAYS, metadata: { app: ONEPAGE_FLASH_CHECKOUT_APP } },
      success_url: `${appUrl}/complete?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${appUrl}/create?checkout=cancelled`,
      customer_email: input.email,
      metadata: { app: ONEPAGE_FLASH_CHECKOUT_APP, checkoutVersion: CHECKOUT_VERSION, draftId },
      locale: "ja",
    }, { idempotencyKey: `oneflash-checkout-${draftId}` });
    const current = await stripe.checkout.sessions.retrieve(session.id);
    if (current.status === "complete") return NextResponse.json({ url: `${appUrl}/complete?session_id=${current.id}` });
    if (current.status !== "open" || !current.url) {
      return NextResponse.json({ error: "この決済ページは終了しました。プレビューから新しい決済を開始してください。" }, { status: 409 });
    }
    return NextResponse.json({ url: current.url });
  } catch (error: unknown) {
    console.error("[create-checkout-session] Error:", error);
    await notifyCustomerError("create-checkout-session", "Checkout作成失敗", {
      siteName: input.siteName, error: error instanceof Error ? error.message : String(error),
    }).catch(() => undefined);
    return NextResponse.json({ error: "決済ページを開けませんでした。入力を保ったまま、もう一度お試しください。" }, { status: 503 });
  }
}
