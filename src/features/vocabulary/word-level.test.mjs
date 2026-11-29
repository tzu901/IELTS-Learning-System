import assert from "node:assert/strict";
import test from "node:test";
import { wordLevel } from "./word-level.js";

const dictionary = new Map(Object.entries({
  purpose: { f: 655, b: 700 },
  exacerbate: { f: 7171 },
  corroborate: { b: 11342 },
  goggle: { f: 12000 },
  take: { f: 60 }, for: { f: 10 }, granted: { f: 2500 },
  in: { f: 5 }, accordance: { f: 9800 }, with: { f: 15 },
  "check-up": { b: 15000 },
}));
const lookup = word => dictionary.get(word);

test("single words follow corpus frequency: high (≤3,000) → 6, mid (≤9,000) → 7, low → 8", () => {
  assert.equal(wordLevel("purpose", lookup), 6);
  assert.equal(wordLevel("Exacerbate", lookup), 7);
  assert.equal(wordLevel("corroborate", lookup), 8);
});

test("the lower of the two corpus ranks decides", () => {
  assert.equal(wordLevel("purpose", word => word === "purpose" ? { f: 9500, b: 2900 } : undefined), 6);
});

test("plural forms fall back to the singular entry", () => {
  assert.equal(wordLevel("goggles", lookup), 8);
});

test("multi-word items are at least level 7 and take their rarest word", () => {
  assert.equal(wordLevel("take for granted", lookup), 7);
  assert.equal(wordLevel("in accordance with", lookup), 8);
  assert.equal(wordLevel("check-up", lookup), 8);
});

test("words missing from the frequency list default to level 7", () => {
  assert.equal(wordLevel("homestay", lookup), 7);
  assert.equal(wordLevel("bump into", lookup), 7);
});
