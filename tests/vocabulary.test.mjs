import assert from "node:assert/strict";
import test from "node:test";
import * as model from "../src/shared/model.mjs";

const today = "2026-11-28";
const seed = {cue:"robust", answer:"穩健的", deck:"research"};

test("existing notebook words and starter words share the same review queue without duplicates", () => {
  assert.equal(typeof model.vocabularyCards, "function", "Vocabulary model exists");
  const original = {id:"written-previously", kind:"error", data:{skill:"Vocabulary", cue:" ROBUST ", answer:"可靠的", interval:4, due:today}};
  const bank = model.vocabularyCards([original], [seed]);
  assert.deepEqual(bank.map(card=>card.id), [original.id]);
  assert.equal(model.vocabularyQueue(bank, today).cards[0].data.answer, "可靠的");
});

test("reviews take priority, new cards have a daily budget and future cards stay in the bank", () => {
  assert.equal(typeof model.vocabularyQueue, "function", "Vocabulary queue exists");
  const starter = Array.from({length:8},(_,i)=>({cue:"word "+i,answer:"meaning "+i,deck:"research"}));
  const bank = model.vocabularyCards([
    {id:"due",kind:"error",data:{skill:"Vocabulary",cue:"due",answer:"due",interval:3,due:today}},
    {id:"later",kind:"error",data:{skill:"Vocabulary",cue:"later",answer:"later",due:"2026-12-01",firstReviewed:today,lastReviewed:today}}
  ],starter);
  const queue = model.vocabularyQueue(bank,today);
  assert.equal(queue.due,1);
  assert.equal(queue.newCount,5);
  assert.equal(queue.cards.length,6);
  assert.equal(queue.cards[0].id,"due");
  assert.ok(!queue.cards.some(card=>card.id==="later"));
});

test("ratings persist both the next due date and the first study date", () => {
  assert.equal(typeof model.rateVocabulary, "function", "Vocabulary scheduling exists");
  const first=model.rateVocabulary(seed,"good",today);
  assert.equal(first.due,"2026-12-01");
  const failed=model.rateVocabulary(first,"again","2026-12-01");
  assert.equal(failed.interval,1);
  assert.equal(failed.due,"2026-12-02");
  assert.equal(failed.firstReviewed,today);
  assert.equal(failed.lastReviewed,"2026-12-01");
  assert.ok(model.rateVocabulary(first,"easy","2027-04-01").interval<=60);
});

test("the queue reports zero new cards when due reviews fill the session", () => {
  const due=Array.from({length:15},(_,i)=>({id:"due-"+i,data:{due:today}}));
  const queue=model.vocabularyQueue([...due,{id:"new",data:seed}],today);
  assert.equal(queue.newCount,0);
  assert.equal(queue.cards.length,12);
});

test("wrong-answer and vocabulary cards with the same history receive the same FSRS due date", () => {
  const known={cue:"test",answer:"example",lastReviewed:"2026-11-23",interval:5,due:today};
  const word=model.rateVocabulary({...known,skill:"Vocabulary"},"good",today);
  const mistake=model.rateVocabulary({...known,skill:"Reading"},"good",today);
  assert.deepEqual(word.fsrs,mistake.fsrs);
  assert.equal(word.due,mistake.due);
  assert.equal(mistake.skill,"Reading");
});
