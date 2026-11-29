import assert from "node:assert/strict";
import {existsSync} from "node:fs";
import test from "node:test";
import {acceptedAnswers, cleanHtml, convertExam, loadRegistry} from "../scripts/atlas-reading-convert.mjs";

const atlas = new URL("../upstream/atlas/assets/generated/", import.meta.url);
const hasAtlas = existsSync(atlas);

test("text keys accept every listed form and keep thousands separators", () => {
  assert.deepEqual(acceptedAnswers("ring,gold ring"), ["ring", "gold ring"]);
  assert.deepEqual(acceptedAnswers("20,000"), ["20,000"]);
  assert.deepEqual(acceptedAnswers("60,000,60000,60 000"), ["60,000", "60000", "60 000"]);
  assert.deepEqual(acceptedAnswers("4/four"), ["4", "four"]);
  assert.deepEqual(acceptedAnswers("(vigorous) exercise"), ["vigorous exercise", "exercise"]);
  assert.deepEqual(acceptedAnswers("NOT GIVEN"), ["NOT GIVEN"]);
});

test("cleaned HTML keeps text and drops scripts, handlers, ids, styles and controls", () => {
  const {html, media} = cleanHtml(`<div id="x" class="group" style="color:red" onclick="go()"><script>alert(1)</script>
    <p>Fill <input type="text" name="q3"> here <select name="q4"><option>A</option></select></p>
    <label><input type="radio" name="q1" value="A"> A. First</label><img src="media/a.png" alt="Diagram" style="width:1px">
    <a href="javascript:alert(1)">link</a><button>Check</button></div>`, {q3: 3, q4: 4});
  assert.doesNotMatch(html, /<script|onclick|style=|id=|class=|<input|<select|<button|javascript:|<a\b/i);
  assert.match(html, /Fill <span data-gap="3">3<\/span> here <span data-gap="4">4<\/span>/);
  assert.match(html, /A\. First/);
  assert.match(html, /<img data-media="a.png" alt="Diagram">/);
  assert.deepEqual(media, ["a.png"]);
});

test("question HTML drops Atlas drag-and-drop instructions but keeps passage text about drag", () => {
  const source = "<p><em>Drag a heading from the list and drop it onto the box.</em></p><p>Click and drag the word.</p><p>Fish reduce drag in water.</p>";
  assert.equal(cleanHtml(source, {}, {questions: true}).html, "<p>Fish reduce drag in water.</p>");
  assert.match(cleanHtml(source).html, /Drag a heading/);
  assert.equal(cleanHtml("<p>Drag and drop the correct option into the boxes.<br><strong>NB</strong> You may use any option more than once.</p>", {}, {questions: true}).html,
    "<p><strong>NB</strong> You may use any option more than once.</p>");
  assert.equal(cleanHtml("<p><em>Drag a heading onto the box on the left. (Example for Para A is vii)</em></p>", {}, {questions: true}).html,
    "<p><em>(Example for Para A is vii)</em></p>");
});

test("every Atlas passage converts to a clean, complete answer sheet", {skip: !hasAtlas && "Atlas checkout missing"}, () => {
  const exams = loadRegistry(new URL("reading-exams/", atlas), "__READING_EXAM_DATA__");
  const notes = loadRegistry(new URL("reading-explanations/", atlas), "__READING_EXPLANATION_DATA__");
  const categories = {P1: 0, P2: 0, P3: 0};
  let fallbacks = 0;
  for (const exam of exams.values()) {
    const passage = convertExam(exam, notes.get(exam.examId), text => text);
    categories[passage.category]++;
    assert(passage.groups.every(group => group.kind !== "multiple_choice"), `${exam.examId} keeps the duplicate kind name`);
    const keys = Object.keys(exam.answerKey).sort();
    assert.deepEqual(passage.sheet.map(entry => entry.qid).sort(), keys, exam.examId);
    for (const entry of passage.sheet) {
      assert(entry.accept.length > 0, `${exam.examId} ${entry.qid} has no key`);
      assert(Number.isInteger(entry.n) && entry.n > 0 && entry.marks >= 1, `${exam.examId} ${entry.qid} number`);
      if (entry.type === "choice") assert(entry.options.some(option => option.value.toLowerCase() === entry.accept[0].toLowerCase()), `${exam.examId} ${entry.qid} key ${entry.accept[0]} not among options`);
      if (entry.type === "set") assert(entry.pick >= 1 && entry.accept.every(letter => entry.options.some(option => option.value === letter)), `${exam.examId} ${entry.qid} set`);
      if (entry.fallback) fallbacks++;
    }
    for (const html of [passage.passage, ...passage.groups.map(group => group.html)]) {
      assert.doesNotMatch(html, /<(script|style|iframe|input|select|textarea|button|form)\b|\son[a-z]+=|\s(style|id|class)=|javascript:/i, exam.examId);
    }
  }
  assert.deepEqual(categories, {P1: 74, P2: 78, P3: 87});
  const twoBlanks = convertExam(exams.get("p3-low-187"), undefined, text => text).sheet.find(entry => entry.qid === "q7");
  assert.deepEqual([twoBlanks.type, twoBlanks.blanks, twoBlanks.accept], ["text", 2, ["breathing", "eating"]]);
  const p3 = convertExam(exams.get("p3-low-219"), undefined, text => text).sheet.find(entry => entry.qid === "q12");
  assert.deepEqual([p3.type, p3.label, p3.marks, p3.pick, p3.accept], ["set", "38–40", 3, 3, ["A", "D", "E"]]);
  assert(fallbacks <= 5, `${fallbacks} questions fell back to key-derived options`);
});

test("explanations are converted and attached per question", {skip: !hasAtlas && "Atlas checkout missing"}, () => {
  const exams = loadRegistry(new URL("reading-exams/", atlas), "__READING_EXAM_DATA__");
  const notes = loadRegistry(new URL("reading-explanations/", atlas), "__READING_EXPLANATION_DATA__");
  const passage = convertExam(exams.get("p1-high-01"), notes.get("p1-high-01"), text => text.replaceAll("题", "題"));
  assert.equal(passage.title, "A Brief History of Tea");
  assert.equal(passage.zh, "茶叶简史");
  assert.match(passage.explain.q1, /^（1）題目 1/);
  assert(passage.notes.length > 0 && passage.notes[0].label === "Paragraph A");
  const heading = passage.sheet.find(entry => entry.qid === "q1");
  assert.equal(heading.type, "choice");
  assert.equal(heading.options.find(option => option.value === "viii").label, "A chance discovery");
});
