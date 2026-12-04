import test from "node:test";
import assert from "node:assert/strict";
import { env } from "node:process";
import { issueCheckoutProof, verifyCheckoutProof } from "../src/lib/checkout-proof.ts";

const form = {
  siteName: "喫茶 青時", catchphrase: "毎日の珈琲", description: "土日の朝はプリンをご用意します。",
  contactInfo: "予約 https://example.com/reserve", colorTheme: "sunset-cafe",
  email: "operator@example.com", subdomain: "qa-sample",
};
const html = "<html lang=ja><body>土日の朝はプリン</body></html>";

test("checkout proof binds the server preview and each form value, not field insertion order", () => {
  env.UPLOAD_SECRET = "oneflash-unit-test-signing-key";
  const proof = issueCheckoutProof(form, html);
  const reordered = Object.fromEntries(Object.entries(form).reverse());
  assert.equal(verifyCheckoutProof(reordered, html, proof), true);
  assert.equal(verifyCheckoutProof(form, html + "<small>変更</small>", proof), false);
  assert.equal(verifyCheckoutProof({ ...form, contactInfo: "予約 https://example.com/other" }, html, proof), false);
  assert.equal(verifyCheckoutProof({ ...form, email: "second@example.com" }, html, proof), false);
  assert.equal(verifyCheckoutProof(form, html, undefined), false);
  assert.equal(verifyCheckoutProof(form, html, "0000000000000." + proof.split(".")[1]), false);
});
