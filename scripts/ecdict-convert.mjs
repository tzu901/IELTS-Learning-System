import { vocabularyKey } from "../src/shared/model.mjs";

// RFC 4180: quoted fields, doubled quotes and line breaks inside quotes.
export function parseCsv(text) {
  const rows = [];
  let row = [], start = 0, index = 0;
  const length = text.length;
  while (index < length) {
    let value;
    if (text[index] === '"') {
      let end = index + 1;
      value = "";
      for (;;) {
        const quote = text.indexOf('"', end);
        if (quote < 0) { value += text.slice(end); index = length; break; }
        value += text.slice(end, quote);
        if (text[quote + 1] === '"') { value += '"'; end = quote + 2; } else { index = quote + 1; break; }
      }
    } else {
      let end = index;
      while (end < length && text[end] !== "," && text[end] !== "\n" && text[end] !== "\r") end++;
      value = text.slice(index, end);
      index = end;
    }
    row.push(value);
    if (text[index] === ",") { index++; if (index >= length) row.push(""); continue; }
    if (text[index] === "\r") index++;
    if (text[index] === "\n") index++;
    rows.push(row);
    row = [];
  }
  if (row.length) rows.push(row);
  return rows;
}

export function isSupplement(row, known) {
  const word = row.word.trim();
  const frq = Number(row.frq) || 0;
  return row.tag.split(/\s+/).includes("ielts") && Boolean(word) && word[0] === word[0].toLowerCase()
    && !known.has(vocabularyKey(word)) && row.oxford !== "1" && (frq === 0 || frq >= 2000);
}

const maxLines = 3, maxSenses = 4;
const separators = new Set([",", "，", ";", "；"]);
const opening = new Set(["(", "（"]), closing = new Set([")", "）"]);

// Split on separators that are outside parentheses, so "使(马,鹰等)戴头罩" stays whole.
function senses(text) {
  const parts = [];
  let depth = 0, current = "";
  for (const char of text) {
    if (opening.has(char)) depth++;
    else if (closing.has(char)) depth = Math.max(0, depth - 1);
    if (!depth && separators.has(char)) { parts.push(current); current = ""; } else current += char;
  }
  parts.push(current);
  return parts.map(part => part.trim()).filter(Boolean);
}

export function ecdictMeaning(translation, convert) {
  const lines = translation.split(/\\n|\r?\n/).map(line => line.trim()).filter(line => line && !line.startsWith("["));
  const kept = [];
  for (const line of lines) {
    const [, pos = "", rest] = line.match(/^((?:[a-z]+\.)?)\s*([\s\S]*)$/i);
    const picked = senses(rest).slice(0, maxSenses);
    if (picked.length) kept.push((pos ? pos + " " : "") + picked.join("；"));
    if (kept.length === maxLines) break;
  }
  return kept.length ? convert(kept.join("；")) : "";
}

const ipaAllowed = /^(?:[a-zɑæɒɔəɛɜɪʊʌθðŋʃʒɡˈˌː]|\(r\))*$/;

// Keep the first of several pronunciations, normalise to IPA marks, and drop anything unrecognised.
export function ecdictIpa(phonetic) {
  const first = phonetic.split(/,\s|;/)[0].trim()
    .replaceAll("ә", "ə").replaceAll("є", "ɛ").replaceAll("ε", "ɛ").replaceAll("^", "ɡ")
    .replaceAll("'", "ˈ").replaceAll(":", "ː")
    .replace(/[.,](?=\p{L})/gu, "ˌ");
  return ipaAllowed.test(first) ? first : "";
}
