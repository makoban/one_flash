import assert from "node:assert/strict";
import test from "node:test";
import { contactLinks, descriptionEntries, linkedPhraseHtml, organizeSiteContent, phraseHtml, readSitePlan } from "../src/lib/site-content.ts";

const input = {
  siteName: "喫茶 青時",
  catchphrase: "深煎りの一杯と、固めのプリン。",
  description: "町家の窓際で珈琲を淹れます。\n・青時ブレンド 650円。\n土日祝は9:00〜11:00にモーニングを提供。\n木曜はお休みです。",
  contactInfo: "予約 https://example.com/reserve?from=hp&people=2\n電話 075-000-0202",
  colorTheme: "dark-dining",
};

test("keeps the complete business description when the plan drops or duplicates entries", () => {
  const plan = readSitePlan('{"layout":"poster","introduction":0,"sections":[{"kind":"services","entries":[1,1,99]},{"kind":"constructor","entries":[2]}]}');
  const result = organizeSiteContent(input, plan);
  const displayed = [result.introduction, ...result.sections.flatMap(([, entries]) => entries)];
  assert.deepEqual(displayed, descriptionEntries(input.description));
  assert.deepEqual(organizeSiteContent(input).sections.flatMap(([, entries]) => entries), descriptionEntries(input.description).slice(1));
});

test("keeps business names, prices and business hours together in the HTML", () => {
  const raw = "喫茶 青時は650円、土日祝は9:00〜11:00です。";
  const html = phraseHtml(raw, 16, input.siteName);
  assert.equal(html.replace(/<[^>]+>/g, ""), raw);
  assert.match(html, /class="phrase">[^<]*喫茶 青時[^<]*</u);
  assert.match(html, /class="phrase">[^<]*650円[^<]*</u);
  assert.match(html, /class="phrase">[^<]*9:00〜11:00[^<]*</u);
  assert.match(phraseHtml("平日のみ、2名から4名まで。"), /class="phrase">[^<]*2名から4名[^<]*</u);
});

test("keeps booking, contact and bare business URLs actionable and escaped", () => {
  const line = "予約 https://example.com/reserve?from=hp&people=2";
  const links = contactLinks(line);
  assert.equal(links[0].label, "予約する");
  assert.match(linkedPhraseHtml(line, links), /href="https:\/\/example.com\/reserve\?from=hp&amp;people=2"/u);
  assert.deepEqual(contactLinks("電話 075-000-0202、mail@example.com、案内 example.co.jp/shop").map(({ href }) => href), [
    "tel:0750000202", "mailto:mail@example.com", "https://example.co.jp/shop",
  ]);
  assert.equal(contactLinks("営業時間 9:00〜11:00、料金3,980円").length, 0);
  assert.doesNotMatch(phraseHtml('<script>alert("x")</script>'), /<script>/u);
});
