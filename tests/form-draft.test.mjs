import assert from "node:assert/strict";
import test from "node:test";
import { parseFormDraft, reachableStep } from "../src/lib/form-draft.ts";

const initial = { siteName: "", catchphrase: "", description: "", contactInfo: "", colorTheme: "clean-light", email: "", subdomain: "" };
const themes = ["clean-light", "sunset-cafe"];
const answers = { siteName: "喫茶 青時", catchphrase: "深煎りの一杯", description: "珈琲\n650円", contactInfo: "075-000-0202", colorTheme: "sunset-cafe", email: "" };
const parse = (value) => parseFormDraft(typeof value === "string" || value === null ? value : JSON.stringify(value), initial, themes, 6);

test("resumes the six questions with every answer intact", () => {
  assert.deepEqual(parse({ step: 5, formData: answers }), { step: 5, formData: { ...initial, ...answers } });
});

test("never resumes beyond the first unanswered question", () => {
  assert.equal(parse({ step: 6, formData: { ...answers, description: " " } })?.step, 3);
  assert.equal(parse({ step: 99, formData: answers })?.step, 6);
  assert.equal(parse({ step: -1, formData: answers })?.step, 1);
});

test("starts empty when the saved draft is missing, broken or blank", () => {
  for (const value of [null, "", "{", "[]", "3", { step: 2 }, { step: "2", formData: answers }, { step: 1, formData: initial }]) assert.equal(parse(value), null);
});

test("ignores unknown fields, wrong types and themes that no longer exist", () => {
  const draft = parse({ step: 4, formData: { ...answers, contactInfo: 5, colorTheme: "retired", subdomain: "site-old", extra: "x" } });
  assert.deepEqual(draft, { step: 4, formData: { ...initial, siteName: answers.siteName, catchphrase: answers.catchphrase, description: answers.description } });
});

test("opens the answer to fix without skipping a question left blank", () => {
  const filled = { ...initial, ...answers };
  assert.deepEqual([1, 2, 3, 4].map((step) => reachableStep(step, filled, 6)), [1, 2, 3, 4]);
  assert.equal(reachableStep(4, { ...filled, catchphrase: " " }, 6), 2);
  assert.equal(reachableStep(6, filled, 5), 5);
});
