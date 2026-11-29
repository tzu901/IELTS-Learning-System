import test from "node:test";
import assert from "node:assert/strict";
import { mergeDecks } from "./bank-merge.js";

const key = cue => cue.toLowerCase();
const row = cue => ({ id: cue, data: { cue } });
const deck = (cues, extra = {}) => ({ rows: cues.map(cue => ({ cue })), make: entry => row(entry.cue), ...extra });
const cues = bank => bank.map(({ data }) => data.cue);

test("two decks take turns after the existing bank", () => {
  const bank = mergeDecks([row("p")], [deck(["a1", "a2", "a3"]), deck(["e1"])], key);
  assert.deepEqual(cues(bank), ["p", "a1", "e1", "a2", "a3"]);
});

test("a single deck keeps its own order when the other is empty", () => {
  const alone = mergeDecks([row("p")], [deck(["a1", "a2", "a3"])], key);
  const paired = mergeDecks([row("p")], [deck(["a1", "a2", "a3"]), deck([])], key);
  assert.deepEqual(cues(alone), ["p", "a1", "a2", "a3"]);
  assert.deepEqual(cues(paired), cues(alone));
});

test("a word already in the bank is enriched, not added again", () => {
  const seen = [];
  const enrich = (existing, entry) => { seen.push(entry.cue); return { ...existing, data: { ...existing.data, enriched: true } }; };
  const bank = mergeDecks([row("a2"), row("e1")], [deck(["a1", "a2"], { enrich }), deck(["e1", "e2"], { enrich })], key);
  assert.deepEqual(cues(bank), ["a2", "e1", "a1", "e2"]);
  assert.deepEqual(seen.sort(), ["a2", "e1"]);
  assert.equal(bank[0].data.enriched, true);
  assert.equal(bank[1].data.enriched, true);
});

test("a word in two decks appears once, first deck wins", () => {
  const bank = mergeDecks([], [deck(["x", "a2"]), { ...deck(["x", "e2"]), make: entry => ({ id: "e", data: { cue: entry.cue, from: "e" } }) }], key);
  assert.deepEqual(cues(bank), ["x", "a2", "e2"]);
  assert.equal(bank[0].data.from, undefined);
});
