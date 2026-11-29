import assert from "node:assert/strict";
import test from "node:test";
import {markSheet, normalizeAnswer, setAssignments, totalMarks} from "./marking.js";

const text = (qid, accept) => ({qid, type: "text", marks: 1, accept});
const choice = (qid, key) => ({qid, type: "choice", marks: 1, accept: [key]});

test("text answers ignore case, spacing and end punctuation but not word changes", () => {
  const sheet = [text("q1", ["ring", "gold ring"])];
  assert.deepEqual(markSheet(sheet, {q1: "Gold  Ring."}), {q1: 1});
  assert.deepEqual(markSheet(sheet, {q1: "ring"}), {q1: 1});
  assert.deepEqual(markSheet(sheet, {q1: "rings"}), {q1: 0});
  assert.deepEqual(markSheet(sheet, {}), {q1: 0});
});

test("numbers match with or without thousands separators", () => {
  const sheet = [text("q1", ["20,000"])];
  for (const answer of ["20000", "20 000", "20,000"]) assert.deepEqual(markSheet(sheet, {q1: answer}), {q1: 1}, answer);
  assert.deepEqual(markSheet(sheet, {q1: "2000"}), {q1: 0});
  assert.equal(normalizeAnswer("  “Vigorous” – exercise! "), "\"vigorous\" - exercise");
});

test("choices compare case-insensitively", () => {
  const sheet = [choice("q1", "viii"), choice("q2", "NOT GIVEN")];
  assert.deepEqual(markSheet(sheet, {q1: "VIII", q2: "FALSE"}), {q1: 1, q2: 0});
  assert.deepEqual(markSheet(sheet, {q1: "vii", q2: "NOT GIVEN"}), {q1: 0, q2: 1});
});

test("paired letter questions accept either order and never double-count", () => {
  const pair = [{qid: "q1", type: "set", set: "q1_2", pick: 2, marks: 1, accept: ["A"]},
    {qid: "q2", type: "set", set: "q1_2", pick: 2, marks: 1, accept: ["D"]}];
  assert.deepEqual(markSheet(pair, {q1_2: ["D", "A"]}), {q1: 1, q2: 1});
  assert.deepEqual(markSheet(pair, {q1_2: ["A", "A"]}), {q1: 1, q2: 0});
  assert.deepEqual(markSheet(pair, {q1_2: ["A", "B"]}), {q1: 1, q2: 0});
  assert.deepEqual(markSheet(pair, {q1_2: ["B", "D"]}), {q1: 0, q2: 1}, "each box is marked by the letter shown in it");
  const overPicked = markSheet(pair, {q1_2: ["A", "B", "C", "D", "E"]});
  assert(overPicked.q1 + overPicked.q2 <= 1, "over-selection keeps only the first two letters");
  assert.deepEqual(setAssignments(pair, {q1_2: ["D", "A"]}), {q1: "A", q2: "D"});
});

test("a single question worth several letters scores one mark per correct letter", () => {
  const sheet = [{qid: "q12", type: "set", set: "q12_40", pick: 3, marks: 3, accept: ["A", "D", "E"]}, text("q13", ["x"])];
  assert.deepEqual(markSheet(sheet, {q12_40: ["E", "A", "C"]}), {q12: 2, q13: 0});
  assert.equal(totalMarks(sheet), 4);
  assert.deepEqual(setAssignments(sheet, {q12_40: ["E", "A"]}), {q12: "A, E"});
});

test("a question with two blanks needs both words in any order", () => {
  const sheet = [{qid: "q7", type: "text", blanks: 2, marks: 1, accept: ["breathing", "eating"]}];
  assert.deepEqual(markSheet(sheet, {q7: ["Eating", "breathing"]}), {q7: 1});
  assert.deepEqual(markSheet(sheet, {q7: ["eating", ""]}), {q7: 0});
  assert.deepEqual(markSheet(sheet, {q7: ["eating", "eating"]}), {q7: 0});
});

test("paired letters sit on the row whose key they match", () => {
  const pair = [{qid: "q1", type: "set", set: "s", pick: 2, marks: 1, accept: ["A"]},
    {qid: "q2", type: "set", set: "s", pick: 2, marks: 1, accept: ["C"]}];
  assert.deepEqual(setAssignments(pair, {s: ["D", "C"]}), {q1: "D", q2: "C"});
  assert.deepEqual(markSheet(pair, {s: ["D", "C"]}), {q1: 0, q2: 1});
});
