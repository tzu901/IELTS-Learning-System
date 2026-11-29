// Answer keys and marking for Cambridge-style mocks taken from the learner's own books.
import {acceptedAnswers, normalizeAnswer} from "../reading-bank/marking.js";

const SHORT = {t: "true", f: "false", ng: "not given", y: "yes", n: "no"};
const WORDS = new Set(["true", "false", "not given", "yes", "no"]);
const formsOf = item => acceptedAnswers(item).map(normalizeAnswer).filter(Boolean);

export const keyId = (book, test, skill) => `cam-${book}-${test}-${String(skill).toLowerCase()}`;
export const cambridgeSource = (book, test, skill) => [`Cambridge IELTS ${book}`, `Test ${test}`, skill].filter(Boolean).join(" · ");

/** Returns 1 or 0 for each key item. T/F/NG and Y/N/NG abbreviations count only where the key is that word.
 * Neighbouring cells with the same "B&D" key are an either-order group: each part is credited once. */
export function markForty(key, answers) {
  const marks = key.map((item, i) => {
    let answer = normalizeAnswer(answers[i]);
    const forms = formsOf(item);
    if (forms.some(form => WORDS.has(form)) && SHORT[answer]) answer = SHORT[answer];
    return answer && forms.includes(answer) ? 1 : 0;
  });
  for (let i = 0; i < key.length;) {
    const group = normalizeAnswer(key[i]);
    let end = i + 1;
    while (end < key.length && normalizeAnswer(key[end]) === group) end++;
    if (group.includes("&")) {
      const parts = String(key[i]).split("&").map(formsOf), used = new Set();
      for (let k = i; k < end; k++) {
        const answer = normalizeAnswer(answers[k]);
        const hit = parts.findIndex((forms, p) => !used.has(p) && forms.includes(answer));
        if (answer && hit >= 0) used.add(hit);
        marks[k] = answer && hit >= 0 ? 1 : 0;
      }
    }
    i = end;
  }
  return marks;
}

/** Splits pasted text into one answer per line. Leading numbers are dropped only when they count up
 * line by line (question numbers), so answers such as "15 minutes" stay whole. */
export function splitPaste(text) {
  const lines = String(text).split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  const numbers = lines.map(line => Number(line.match(/^(\d{1,2})\s*[.)]?\s+\S/)?.[1]));
  const numbered = lines.length > 1 && numbers.every((n, i) => n === numbers[0] + i);
  return numbered ? lines.map(line => line.replace(/^\d{1,2}\s*[.)]?\s+/, "")) : lines;
}

const sameTest = (data, target) => data.book === target.book && data.test === target.test && data.skill === target.skill;

/** True when another saved attempt covers the same book, test and skill. */
export const isRepeat = (attempts, current) => attempts.some(row => row.id !== current.id && sameTest(row.data, current));

/** Attempts on `target` whose marks change under `key`, with their new marks and score. */
export function remarkAttempts(attempts, target, key) {
  return attempts.filter(row => sameTest(row.data, target)).flatMap(row => {
    const marks = markForty(key, row.data.answers);
    const correct = marks.reduce((sum, mark) => sum + mark, 0);
    return correct === row.data.correct && JSON.stringify(marks) === JSON.stringify(row.data.marks) ? [] : [{id: row.id, data: {...row.data, marks, correct}}];
  });
}
