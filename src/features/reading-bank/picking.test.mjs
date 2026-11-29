import assert from "node:assert/strict";
import test from "node:test";
import {completedPassages, pickRandom, pickSet} from "./picking.js";

const bank = [
  {id: "a1", category: "P1", count: 13}, {id: "a2", category: "P1", count: 13}, {id: "a3", category: "P1", count: 11},
  {id: "b1", category: "P2", count: 13}, {id: "b2", category: "P2", count: 16},
  {id: "c1", category: "P3", count: 14}, {id: "c2", category: "P3", count: 14}, {id: "c3", category: "P3", count: 13},
];
const first = () => 0;

test("a random set takes 13 + 13 + 14 questions and prefers passages not yet done", () => {
  assert.deepEqual(pickSet(bank, new Set(["a1", "c1"]), first), ["a2", "b1", "c2"]);
  const ids = pickSet(bank, new Set(["a1", "a2", "b1", "c1", "c2"]), first);
  assert.deepEqual(ids, ["a1", "b1", "c1"], "falls back to done passages when every standard one is done");
  assert.equal(ids.map(id => bank.find(row => row.id === id).count).reduce((a, b) => a + b), 40);
});

test("a random passage prefers ones not yet done", () => {
  assert.equal(pickRandom(bank, new Set(["a1", "a2"]), first), "a3");
  assert.equal(pickRandom(bank.slice(0, 1), new Set(["a1"]), first), "a1");
  assert.equal(pickRandom([], new Set(), first), undefined);
});

test("completed passages come from Atlas attempts only", () => {
  const records = [
    {kind: "attempt", data: {bank: "atlas", passages: ["a1", "b1"]}},
    {kind: "attempt", data: {source: "Original drill"}},
    {kind: "error", data: {bank: "atlas", passages: ["c1"]}},
  ];
  assert.deepEqual([...completedPassages(records)].sort(), ["a1", "b1"]);
});
