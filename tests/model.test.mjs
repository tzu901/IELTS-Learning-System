import assert from "node:assert/strict";
import test from "node:test";
import {addDays, dayPlan, defaults, estimateBand, freshScore, overall, priorities, profile, weeklyStudy} from "../src/shared/model.mjs";
import {markAnswers, parseTranscript} from "../src/legacy/practice.js";
import {drills} from "../src/legacy/practice-en.js";

test("overall rounds to the nearest half band with quarter ties up", () => {
  assert.equal(overall({Listening:6.5,Reading:6.5,Writing:5,Speaking:7}),6.5);
  assert.equal(overall({Listening:6.5,Reading:6.5,Writing:5.5,Speaking:6}),6);
  assert.equal(overall(profile(7.5)),7.5);
  assert.equal(overall(profile(8)),8);
});

test("only the last unseen mock adjusts the priority", () => {
  const base = {kind:"score",rev:1,data:{taken:"2026-11-28",evidence:"unseen",bands:{Listening:8,Reading:5,Writing:7,Speaking:7}}};
  const newer = {...base,data:{...base.data,taken:"2026-11-29",evidence:"repeat",bands:profile(8)}};
  assert.equal(freshScore([newer,base]),base);
  assert.equal(priorities([newer,base],7.5)[0],"Reading");
});

test("the seven days cover all skills within the exact weekly budget", () => {
  const start="2026-11-30";
  const baseline={kind:"score",data:{taken:start,evidence:"unseen",bands:profile(7.5)}};
  for (const hours of [1,18,60]) {
    const week=Array.from({length:7},(_,i)=>dayPlan([baseline], {...defaults,hours}, addDays(start,i))).flat();
    assert.equal(week.reduce((sum,b)=>sum+b[1],0),hours*60);
    assert.equal(new Set(week.map(b=>b[0])).size,5);
    assert.ok(week.every(b=>b[1]>0));
  }
});

test("the first day has a mock as its sole assignment before any unseen result", () => {
  assert.deepEqual(dayPlan([{kind:"score",data:{taken:"2026-11-28",evidence:"repeat"}}],defaults,"2026-11-28").map(([skill])=>skill),["mock"]);
});

test("original keys and transcript alignment", () => {
  assert.deepEqual(markAnswers(drills.reading.questions,["FALSE","TRUE","NOT GIVEN","rain","Testing another explanation for the gap","soil"]),
    [true,true,true,true,true,false]);
  assert.deepEqual(markAnswers(drills.listening.questions,["bakery","09:30","binoculars","blue"]),
    [true,true,true,false]);
  assert.equal(parseTranscript("00:00 First line\n00:05 Next line",10).length,2);
});

test("published IELTS points apply to full sections with conservative bounds",()=>{
  assert.equal(estimateBand("Reading",15,40),5);
  assert.equal(estimateBand("Listening",15,40),"<5");
  assert.equal(estimateBand("Listening",35,40),8);
  assert.equal(estimateBand("Reading",25,40),6.5);
  assert.equal(estimateBand("Reading",40,40),"≥8");
  assert.equal(estimateBand("Reading",6,6),null);
});

test("weekly practice counts migrated and new drill time once",()=>{
  const date="2026-11-28";
  const rows=[{date,id:"a",kind:"attempt",data:{elapsed:33}},
    {date,id:"b",kind:"attempt",data:{elapsed:67}},
    {date,id:"time-drill-b",kind:"time",data:{seconds:67}}];
  assert.equal(weeklyStudy(rows,date).reduce((sum,item)=>sum+item.seconds,0),100);
});
