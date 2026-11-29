import { vocabularyKey } from "../../../web/model.mjs";

const normal = text => vocabularyKey(text).replaceAll("’", "'").replace(/[\s-]+/g, " ");
const same = (a, b) => normal(a) === normal(b) || (/[\s-]/.test(a) && /[\s-]/.test(b));

export function spelledRight(typed, expected) {
  return Boolean(normal(typed)) && normal(typed) === normal(expected);
}

// Align the attempt with the answer (edit distance) and mark the letters that differ on each side.
export function spellingMarks(typed, expected) {
  const a = [...String(typed ?? "").trim()];
  const b = [...String(expected ?? "").trim()];
  const cost = Array.from({ length: a.length + 1 }, (_, i) => Array.from({ length: b.length + 1 }, (_, j) => i || j ? (i ? (j ? 0 : i) : j) : 0));
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
    cost[i][j] = Math.min(cost[i - 1][j] + 1, cost[i][j - 1] + 1, cost[i - 1][j - 1] + (same(a[i - 1], b[j - 1]) ? 0 : 1));
  }
  const typedOk = a.map(() => true), expectedOk = b.map(() => true);
  for (let i = a.length, j = b.length; i || j;) {
    const match = i && j && same(a[i - 1], b[j - 1]);
    if (i && j && cost[i][j] === cost[i - 1][j - 1] + (match ? 0 : 1)) {
      if (!match) typedOk[i - 1] = expectedOk[j - 1] = false;
      i--; j--;
    } else if (j && cost[i][j] === cost[i][j - 1] + 1) expectedOk[--j] = false;
    else typedOk[--i] = false;
  }
  return {
    typed: a.map((char, index) => ({ char, ok: typedOk[index] })),
    expected: b.map((char, index) => ({ char, ok: expectedOk[index] })),
  };
}

const isSlot = char => /[\p{L}\p{N}]/u.test(char);

// "take for granted" → one slot per letter; the first slot of each word carries its letter as a hint.
export function letterSlots(answer) {
  return String(answer).trim().replace(/\s+/g, " ").split(" ").flatMap((word, index) => [
    ...index ? [{ letter: false, char: " " }] : [],
    ...[...word].map((char, at) => isSlot(char) ? { letter: true, hint: at ? null : char } : { letter: false, char }),
  ]);
}

export const slotLetters = text => [...String(text)].filter(isSlot).join("");

// The screen-reader description of the slots: first letter, letter count, and word count when there are several.
// `pick` is the app's two-language chooser: pick(english, chinese).
export function slotsDescription(answer, pick) {
  const letters = slotLetters(answer), words = String(answer).trim().split(/\s+/).length;
  return pick(`Starts with ${letters[0]}, ${letters.length} letters${words > 1 ? `, ${words} words` : ""}`,
    `${letters[0]} 開頭，共 ${letters.length} 個字母${words > 1 ? `，${words} 個單字` : ""}`);
}

// Place typed letters into the answer's shape; fixed characters appear once the typing has passed them.
export function fillSlots(answer, letters) {
  const slots = letterSlots(answer), typed = [...slotLetters(letters)];
  const full = typed.length >= slots.filter(slot => slot.letter).length;
  let used = 0, out = "";
  for (const slot of slots) {
    if (slot.letter) {
      if (used >= typed.length) break;
      out += typed[used++];
    } else if (used < typed.length || full) out += slot.char;
  }
  return out;
}
