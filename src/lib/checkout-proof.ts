import { createHmac, timingSafeEqual } from "node:crypto";
import { env } from "node:process";
import type { SiteFormData } from "./site-form";

const MAX_AGE_MS = 24 * 60 * 60 * 1000;

function signature(formData: SiteFormData, html: string, expiry: number, secret: string): Buffer {
  const form = Object.entries(formData).sort(([left], [right]) => left.localeCompare(right));
  return createHmac("sha256", secret).update(JSON.stringify(["oneflash-preview-v1", expiry, form, html])).digest();
}

export function issueCheckoutProof(formData: SiteFormData, html: string): string | undefined {
  const secret = env.UPLOAD_SECRET;
  if (!secret) return undefined;
  const expiry = Date.now() + MAX_AGE_MS;
  return `${expiry}.${signature(formData, html, expiry, secret).toString("base64url")}`;
}

export function verifyCheckoutProof(formData: SiteFormData, html: string, proof: unknown): boolean {
  const secret = env.UPLOAD_SECRET;
  if (!secret || typeof proof !== "string" || !/^\d{13}\.[A-Za-z0-9_-]{43}$/u.test(proof)) return false;
  const [expiry, encoded] = proof.split(".");
  return Number(expiry) > Date.now() && timingSafeEqual(Buffer.from(encoded, "base64url"), signature(formData, html, Number(expiry), secret));
}
