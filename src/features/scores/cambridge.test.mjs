import assert from "node:assert/strict";
import test from "node:test";
import {cambridgeSource, isRepeat, keyId, markForty, remarkAttempts, splitPaste} from "./cambridge.js";

test("answer keys are stored per book, test and skill", () => {
  assert.equal(keyId(16, 2, "Listening"), "cam-16-2-listening");
  assert.equal(cambridgeSource(16, 2), "Cambridge IELTS 16 · Test 2");
  assert.equal(cambridgeSource(16, 2, "Reading"), "Cambridge IELTS 16 · Test 2 · Reading");
});

test("marking accepts alternatives, optional words and T/F/NG abbreviations", () => {
  const key = ["4/four", "(vigorous) exercise", "TRUE", "NOT GIVEN", "F", "20,000", "YES", ""];
  const answers = ["four", "Exercise", "T", "ng", "false", "20000", "y", "anything"];
  assert.deepEqual(markForty(key, answers), [1, 1, 1, 1, 0, 1, 1, 0]);
  assert.deepEqual(markForty(["B"], [" b "]), [1]);
});

test("pasted keys split into numbered lines", () => {
  assert.deepEqual(splitPaste("1 C\n2. TRUE\n3) four/4\n\n4 (the) coast"), ["C", "TRUE", "four/4", "(the) coast"]);
  assert.deepEqual(splitPaste("A\nB"), ["A", "B"]);
});

test("either-order cells written as B&D accept both orders, each letter once", () => {
  assert.deepEqual(markForty(["B&D", "B&D", "C"], ["D", "B", "C"]), [1, 1, 1]);
  assert.deepEqual(markForty(["B&D", "B&D"], ["B", "B"]), [1, 0]);
  assert.deepEqual(markForty(["B&D", "B&D"], ["b", "x"]), [1, 0]);
});

test("pasted answers keep numbers that belong to the answer", () => {
  assert.deepEqual(splitPaste("15 minutes\n2 hours"), ["15 minutes", "2 hours"]);
  assert.deepEqual(splitPaste("21 C\n22 15 minutes"), ["C", "15 minutes"]);
});

test("an attempt is a repeat only when another attempt on the same test exists", () => {
  const rows = [{id: "a", data: {book: 16, test: 2, skill: "Reading"}}, {id: "b", data: {book: 16, test: 3, skill: "Reading"}}];
  assert.equal(isRepeat(rows, {id: "a", book: 16, test: 2, skill: "Reading"}), false);
  assert.equal(isRepeat(rows, {id: "c", book: 16, test: 2, skill: "Reading"}), true);
  assert.equal(isRepeat(rows, {id: "c", book: 16, test: 2, skill: "Listening"}), false);
});

test("a changed key re-marks every attempt on that test and skill", () => {
  const rows = [
    {id: "a", data: {book: 16, test: 2, skill: "Reading", answers: ["A", "B"], correct: 0, marks: [0, 0]}},
    {id: "b", data: {book: 16, test: 2, skill: "Listening", answers: ["A", "B"], correct: 0, marks: [0, 0]}},
    {id: "c", data: {book: 16, test: 2, skill: "Reading", answers: ["A", "x"], correct: 1, marks: [1, 0]}},
  ];
  const updates = remarkAttempts(rows, {book: 16, test: 2, skill: "Reading"}, ["A", "B"]);
  assert.deepEqual(updates.map(row => [row.id, row.data.correct, row.data.marks]), [["a", 2, [1, 1]]]);
});
