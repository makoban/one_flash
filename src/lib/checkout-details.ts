import { createHash } from "node:crypto";
import type Stripe from "stripe";
import type { SiteFormData } from "./site-form";
import { SITE_THEMES } from "./site-themes";

export const CHECKOUT_VERSION = "2";
const ATTRIBUTION_FIELDS = ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term", "gclid", "twclid", "session_id"] as const;

type Attribution = Partial<Record<typeof ATTRIBUTION_FIELDS[number], string>>;
export interface CheckoutDetails {
  formData: SiteFormData;
  attribution: Attribution;
}

export function checkoutDetails(input: unknown, utm: unknown, analyticsSession: unknown): CheckoutDetails | null {
  if (!input || typeof input !== "object") return null;
  const fields = input as Record<string, unknown>;
  const lengths = { siteName: 100, catchphrase: 200, description: 8000, contactInfo: 8000, email: 254, subdomain: 63, colorTheme: 40 };
  const clean: Record<string, string> = {};
  for (const [field, limit] of Object.entries(lengths)) {
    const value = fields[field];
    if (typeof value !== "string" || !value.trim() || value.length > limit) return null;
    clean[field] = value.trim();
  }
  if (!Object.hasOwn(SITE_THEMES, clean.colorTheme) || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(clean.email) || !validCheckoutSubdomain(clean.subdomain)) return null;
  const attribution: Attribution = {};
  const campaign = utm && typeof utm === "object" ? utm as Record<string, unknown> : {};
  for (const field of ATTRIBUTION_FIELDS) {
    const value = field === "session_id" ? analyticsSession : campaign[field];
    if (typeof value === "string" && value) attribution[field] = value.slice(0, 500);
  }
  return { formData: clean as unknown as SiteFormData, attribution };
}

export function validCheckoutSubdomain(value: string): boolean {
  return /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/u.test(value);
}

export function checkoutDraftId(details: CheckoutDetails, html: string, attempt: unknown): string {
  const privateAttempt = typeof attempt === "string" && /^[a-f\d-]{36}$/i.test(attempt) ? attempt : "";
  return createHash("sha256").update(JSON.stringify([details.formData, html, privateAttempt])).digest("hex");
}

export function stripeObjectId(value: string | { id: string } | null | undefined): string | null {
  return typeof value === "string" ? value : value?.id ?? null;
}

export function billingPeriod(subscription: Stripe.Subscription) {
  const legacy = subscription as Stripe.Subscription & { current_period_start?: number; current_period_end?: number };
  const item = subscription.items.data[0];
  const start = item?.current_period_start ?? legacy.current_period_start;
  const end = item?.current_period_end ?? legacy.current_period_end;
  return { currentPeriodStart: start ? new Date(start * 1000) : undefined, currentPeriodEnd: end ? new Date(end * 1000) : undefined };
}
