import assert from "node:assert/strict";
import test from "node:test";
import { industryGuides } from "../src/lib/industry-guides.ts";
import { descriptionEntries } from "../src/lib/site-content.ts";

test("gives every guide a real calendar date for the sitemap", () => {
  for (const { label, updated } of Object.values(industryGuides)) {
    assert.equal(new Date(updated).toISOString().slice(0, 10), updated, label);
  }
});

test("keeps each case-study sample as one labelled entry when pasted into the form", () => {
  const samples = Object.values(industryGuides).flatMap(({ caseStudy }) => caseStudy?.sample ?? []);
  assert.ok(samples.length > 0);
  assert.deepEqual(descriptionEntries(samples.join("\n")), samples);
  for (const sample of samples) assert.match(sample, /^[^：｜]{2,20}｜/u);
});
