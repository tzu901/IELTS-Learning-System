// Marks answer sheets produced by scripts/atlas-reading-convert.mjs.

/** Splits an answer key into accepted forms: "/" and "," separate alternatives, except thousands separators. */
export function acceptedAnswers(key) {
  const forms = String(key).split(/\/|,(?!\d{3}(?!\d))/).map(form => form.replace(/\s+/g, " ").trim()).filter(Boolean);
  return [...new Set(forms.flatMap(form => /\(.+?\)/.test(form)
    ? [form.replace(/[()]/g, ""), form.replace(/\s*\(.+?\)\s*/g, " ")].map(text => text.replace(/\s+/g, " ").trim())
    : [form]))];
}

/** Lower-cases and tidies an answer; digits lose thousands separators. */
export function normalizeAnswer(text) {
  return String(text ?? "").normalize("NFKC").toLowerCase()
    .replace(/[“”]/g, "\"").replace(/[‘’]/g, "'").replace(/[‐‑‒–—]/g, "-")
    .replace(/(\d)[,\s](?=\d{3}(?!\d))/g, "$1")
    .replace(/\s+/g, " ").trim()
    .replace(/^[\s.,;:!?]+|[\s.,;:!?]+$/g, "");
}

const letters = value => [...new Set((Array.isArray(value) ? value : []).map(String))];
const groupsOf = sheet => {
  const groups = new Map();
  for (const entry of sheet) if (entry.type === "set") groups.set(entry.set, [...groups.get(entry.set) || [], entry]);
  return groups;
};

/** Places paired picks on rows: a letter that matches a row's key goes to that row, the other picks fill the rest. */
function placeLetters(entries, picked) {
  const placed = {};
  const spare = picked.filter(letter => !entries.some(entry => entry.accept.includes(letter))).sort();
  for (const entry of entries) if (picked.includes(entry.accept[0])) placed[entry.qid] = entry.accept[0];
  for (const entry of entries) if (!(entry.qid in placed)) placed[entry.qid] = spare.shift() || "";
  return placed;
}

/** Returns the letters shown against each set question: one per box for paired questions, all for a single one. */
export function setAssignments(sheet, answers) {
  const shown = {};
  for (const [name, entries] of groupsOf(sheet)) {
    const picked = letters(answers[name]).slice(0, entries[0].pick);
    if (entries.length === 1) shown[entries[0].qid] = [...picked].sort().join(", ");
    else Object.assign(shown, placeLetters(entries, picked));
  }
  return shown;
}

/** Returns marks earned per question ID. Letter sets are order-insensitive and capped at their pick count. */
export function markSheet(sheet, answers) {
  const marks = {};
  for (const entry of sheet) {
    if (entry.type === "set") continue;
    if (entry.blanks) {
      // Every required word must fill its own box; order does not matter.
      const boxes = (Array.isArray(answers[entry.qid]) ? answers[entry.qid] : []).map(normalizeAnswer);
      const used = new Set();
      marks[entry.qid] = entry.accept.every(word => {
        const forms = acceptedAnswers(word).map(normalizeAnswer);
        const box = boxes.findIndex((value, i) => value && !used.has(i) && forms.includes(value));
        return box >= 0 && used.add(box);
      }) ? 1 : 0;
      continue;
    }
    const answer = normalizeAnswer(answers[entry.qid]);
    marks[entry.qid] = answer && entry.accept.some(key => normalizeAnswer(key) === answer) ? 1 : 0;
  }
  for (const [name, entries] of groupsOf(sheet)) {
    const keys = new Set(entries.flatMap(entry => entry.accept));
    const picked = letters(answers[name]).slice(0, entries[0].pick);
    if (entries.length === 1) marks[entries[0].qid] = Math.min(entries[0].marks, picked.filter(letter => keys.has(letter)).length);
    else {
      const placed = placeLetters(entries, picked);
      for (const entry of entries) marks[entry.qid] = placed[entry.qid] === entry.accept[0] ? 1 : 0;
    }
  }
  return marks;
}

export const totalMarks = sheet => sheet.reduce((sum, entry) => sum + (entry.marks || 1), 0);
