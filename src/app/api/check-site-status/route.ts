import { env } from "node:process";
import { NextRequest, NextResponse } from "next/server";
import { checkoutIsPaid, getCheckoutSite } from "@/lib/checkout-publication";
import { isOnePageFlashCheckoutMetadata } from "@/lib/stripe-checkout-ownership.mjs";
import { ensureTablesExist } from "@/lib/db";
import { stripe } from "@/lib/stripe";

const headers = { "Cache-Control": "no-store" };

export async function GET(request: NextRequest): Promise<NextResponse> {
  const sessionId = request.nextUrl.searchParams.get("session_id");
  if (!sessionId || !/^cs_(?:test|live)_[A-Za-z0-9]+$/u.test(sessionId)) {
    return NextResponse.json({ status: "unavailable" }, { status: 400, headers });
  }
  try {
    const session = await stripe.checkout.sessions.retrieve(sessionId);
    if (!isOnePageFlashCheckoutMetadata(session.metadata) || session.status === "expired") {
      return NextResponse.json({ status: "unavailable" }, { status: 404, headers });
    }
    if (!checkoutIsPaid(session)) return NextResponse.json({ status: "awaiting_payment" }, { headers });
    await ensureTablesExist();
    const site = await getCheckoutSite(session);
    if (site?.is_published && !site.is_active) return NextResponse.json({ status: "inactive" }, { headers });
    if (!site?.is_published) return NextResponse.json({ status: "publishing" }, { headers });
    const siteUrl = env.WORKER_URL ? `${env.WORKER_URL}/s/${site.subdomain}` : `https://${site.subdomain}.${env.SITE_DOMAIN ?? "oneflash.net"}`;
    return NextResponse.json({ status: "complete", publicUrl: siteUrl, siteName: site.site_name ?? "" }, { headers });
  } catch (error) {
    if (error && typeof error === "object" && "statusCode" in error && error.statusCode === 404) {
      return NextResponse.json({ status: "unavailable" }, { status: 404, headers });
    }
    console.error("[check-site-status] Request failed", error);
    return NextResponse.json({ status: "retry" }, { status: 503, headers });
  }
}
