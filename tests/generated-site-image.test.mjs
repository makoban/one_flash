import assert from "node:assert/strict";
import test from "node:test";
import { attachGeneratedImage, HERO_SLOT, separateGeneratedImage } from "../src/lib/generated-site-image.ts";

test("retains the generated cover across revisions without putting its bytes in the AI prompt", () => {
  const original = "<main><h1>店舗名</h1>" + HERO_SLOT + "</main>";
  const cover = "UklGRgAAAABXRUJQ";
  const published = attachGeneratedImage(original, cover);
  const { html, image } = separateGeneratedImage(published);
  assert.equal(html, original);
  assert.equal(image, cover);
  assert.equal(attachGeneratedImage(html, image), published);
});

test("uses one cover even if the model repeats the image marker", () => {
  const html = "<h1>見出し</h1>" + HERO_SLOT + HERO_SLOT;
  const published = attachGeneratedImage(html, "UklGRgAAAABXRUJQ");
  assert.equal(published.match(/data-oneflash-cover/g).length, 1);
  assert.doesNotMatch(published, /data-oneflash-hero-slot/);
});

test("removes the marker when the image API does not produce a cover", () => {
  assert.equal(attachGeneratedImage("<h1>見出し</h1>" + HERO_SLOT), "<h1>見出し</h1>");
  assert.equal(separateGeneratedImage("<main>既存サイト</main>").html, "<main>既存サイト</main>");
});
