import assert from "node:assert/strict";
import test from "node:test";
import { industrySlugs } from "../src/lib/industry-guides.ts";
import { addPreviewBar } from "../src/lib/sample-page.ts";

const page = '<!doctype html><html lang="ja"><head><title>作例</title></head><body><main>$& 650円</main></body></html>';

test("links every sample page to the free preview and its guide without touching the sample itself", () => {
  for (const slug of industrySlugs) {
    const html = addPreviewBar(page, slug);
    assert.equal(html.match(/href="\/create"/g)?.length, 1, slug);
    assert.ok(html.includes(`href="/examples/${slug}"`), slug);
    assert.ok(html.includes("<main>$& 650円</main>"), slug);
    assert.ok(html.indexOf("opf-sample-bar\"") > html.indexOf("</main>") && html.trimEnd().endsWith("</body></html>"), slug);
  }
});
