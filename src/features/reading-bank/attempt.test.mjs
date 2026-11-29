import assert from "node:assert/strict";
import test from "node:test";
import {buildAttempt, studySeconds} from "./attempt.js";

const passage = (id, keys, extra = {}) => ({id, title: "T " + id, category: "P1", ...extra,
  sheet: keys.map((key, i) => ({qid: "q" + (i + 1), type: "choice", marks: 1, accept: [key]}))});

test("a single passage records marks, answers and first or repeat", () => {
  const draft = {id: "s1", passages: ["a"], set: false, start: 0, limit: 1200, answers: {a: {q1: "A", q2: "C"}}};
  const loaded = [passage("a", ["A", "B"])];
  const first = buildAttempt(draft, loaded, [], 1500_000);
  assert.equal(first.correct, 1);
  assert.equal(first.total, 2);
  assert.equal(first.mode, "first");
  assert.equal(first.source, "Atlas · T a");
  assert.equal(first.elapsed, 1500);
  assert.equal(first.expired, false);
  assert.equal(first.overtime, true);
  assert.deepEqual(first.marks, {a: {q1: 1, q2: 0}});
  assert.equal(first.band, undefined);
  const earlier = [{id: "old", kind: "attempt", data: {bank: "atlas", passages: ["a"]}}];
  assert.equal(buildAttempt(draft, loaded, earlier, 1000).mode, "repeat");
});

test("a set stops the clock at 60 minutes and estimates a band only for 40 marks", () => {
  const keys = n => Array.from({length: n}, () => "A");
  const loaded = [passage("a", keys(13)), passage("b", keys(13)), passage("c", keys(14))];
  const answers = {a: Object.fromEntries(keys(13).map((_, i) => ["q" + (i + 1), "A"])), b: {}, c: {}};
  const draft = {id: "s2", passages: ["a", "b", "c"], set: true, start: 0, limit: 3600, answers};
  const data = buildAttempt(draft, loaded, [], 5000_000);
  assert.equal(data.elapsed, 3600);
  assert.equal(data.expired, true);
  assert.equal(data.total, 40);
  assert.equal(data.correct, 13);
  assert.equal(data.band, "<5");
  assert.match(data.source, /^Atlas set · T a \/ T b \/ T c$/);
  const short = buildAttempt({...draft, passages: ["a", "b"]}, loaded.slice(0, 2), [], 100_000);
  assert.equal(short.band, undefined);
});

test("logged study time is capped at twice the limit and captured words are kept", () => {
  assert.equal(studySeconds(50000, 1200), 2400);
  assert.equal(studySeconds(900, 1200), 900);
  const draft = {id: "s3", passages: ["a"], set: false, start: 0, limit: 1200, answers: {}, words: [{cue: "infuse", example: "Leaves infuse.", source: "Atlas · T a"}]};
  assert.deepEqual(buildAttempt(draft, [passage("a", ["A"])], [], 1000).words, draft.words);
  assert.deepEqual(buildAttempt({...draft, words: undefined}, [passage("a", ["A"])], [], 1000).words, []);
});
