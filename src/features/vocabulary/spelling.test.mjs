import assert from "node:assert/strict";
import test from "node:test";
import { fillSlots, letterSlots, slotLetters, slotsDescription, spelledRight, spellingMarks } from "./spelling.js";

const wrong = marks => marks.filter(({ ok }) => !ok).map(({ char }) => char).join("");

test("spelling ignores case, outer spaces and hyphen-or-space differences", () => {
  assert.equal(spelledRight("  Mitigate ", "mitigate"), true);
  assert.equal(spelledRight("check up", "check-up"), true);
  assert.equal(spelledRight("well-being", "well being"), true);
  assert.equal(spelledRight("mitigat", "mitigate"), false);
  assert.equal(spelledRight("", "mitigate"), false);
});

test("a missing letter is marked in the correct spelling", () => {
  const { expected, typed } = spellingMarks("acomodate", "accommodate");
  assert.equal(expected.map(({ char }) => char).join(""), "accommodate");
  assert.equal(wrong(expected), "cm");
  assert.equal(wrong(typed), "");
});

test("an extra or swapped letter is marked in the typed attempt", () => {
  assert.equal(wrong(spellingMarks("untill", "until").typed), "l");
  const swapped = spellingMarks("recieve", "receive");
  assert.equal(wrong(swapped.expected).length, 2);
  assert.equal(wrong(swapped.typed).length, 2);
});

test("a correct answer has no marks, whatever its case", () => {
  const { expected, typed } = spellingMarks("Robust", "robust");
  assert.equal(wrong(expected) + wrong(typed), "");
});

test("the slots description gives the first letter, letter count and word count", () => {
  const pick = (en, zh) => [en, zh];
  assert.deepEqual(slotsDescription("mitigate", pick), ["Starts with m, 8 letters", "m 開頭，共 8 個字母"]);
  assert.deepEqual(slotsDescription("take for granted", pick), ["Starts with t, 14 letters, 3 words", "t 開頭，共 14 個字母，3 個單字"]);
  assert.deepEqual(slotsDescription("check-up", pick)[0], "Starts with c, 7 letters");
});

const shape = slots => slots.map(s => s.letter ? (s.hint ?? "_") : s.char).join("");
test("letter slots keep symbols fixed and hint each word's first letter", () => {
  assert.equal(shape(letterSlots("mitigate")), "m_______");
  assert.equal(shape(letterSlots(" take  for granted ")), "t___ f__ g______");
  assert.equal(shape(letterSlots("check-up")), "c____-__");
  assert.equal(letterSlots("check-up").filter(s => s.letter).length, 7);
});

test("typed letters are placed into the answer's shape", () => {
  assert.equal(slotLetters("Take-for 2"), "Takefor2");
  assert.equal(fillSlots("take for granted", "takeforgranted"), "take for granted");
  assert.equal(fillSlots("take for granted", "takef"), "take f");
  assert.equal(fillSlots("check-up", "check"), "check");
  assert.equal(fillSlots("etc.", "etc"), "etc.");
  assert.equal(spelledRight(fillSlots("check-up", "checkup"), "check-up"), true);
});
