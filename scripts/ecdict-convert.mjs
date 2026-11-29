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

// Spelling variants count as one word: lower case, spaces and hyphens removed, then British endings folded to American
// ones (-our→-or after at least three letters, so four/hour/pour stay put). Both sides of a comparison go through this.
export function canonicalKey(word) {
  return vocabularyKey(word).replace(/[\s-]+/g, "")
    .replace(/(?<=\p{L}{3})our$/u, "or").replace(/ogue$/, "og").replace(/tre$/, "ter")
    .replace(/isation$/, "ization").replace(/ise$/, "ize");
}

export const knownKeys = cues => new Set(cues.map(canonicalKey));

// Capitalised in no way ECDICT's lower-case flag shows: proper nouns and acronyms that slipped through. Keep it small.
export const excludedWords = new Set(["york", "sydney", "wollongong", "forbes", "scotsman", "mackintosh", "ohp"]);

// ECDICT's `exchange` field lists "0:<lemma>" when the word is an inflected form of another word.
function isFormOfAnother(word, exchange) {
  const lemma = String(exchange ?? "").split("/").find(item => item.startsWith("0:"))?.slice(2);
  return Boolean(lemma) && lemma.toLowerCase() !== word.toLowerCase();
}

export function isSupplement(row, known) {
  const word = row.word.trim();
  const frq = Number(row.frq) || 0;
  return row.tag.split(/\s+/).includes("ielts") && Boolean(word) && word[0] === word[0].toLowerCase()
    && !known.has(canonicalKey(word)) && row.oxford !== "1" && (frq === 0 || frq >= 2000)
    && !excludedWords.has(word) && !isFormOfAnother(word, row.exchange);
}

const maxLines = 3, maxSenses = 4;
const separators = new Set([",", "，", ";", "；"]);
const opening = new Set(["(", "（"]), closing = new Set([")", "）"]);
// "( cafe的名詞複數 )", "（bird的複數）": a note about another form, naming it in Latin letters; and inline [經] markers.
const formNote = /[(（][^()（）]*[A-Za-z][^()（）]*的[^()（）]*[)）]/g;
const marker = /\[[^\]]*\]/g;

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

export function ecdictMeaning(translation, convert, cue = "") {
  const lines = translation.split(/\\n|\r?\n/).map(line => line.trim()).filter(line => line && !line.startsWith("["));
  const word = cue.trim().toLowerCase();
  const kept = [];
  for (const line of lines) {
    const [, pos = "", rest] = line.replace(formNote, "").replace(marker, "").match(/^((?:[a-z]+\.)?)\s*([\s\S]*)$/i);
    const picked = senses(rest).filter(sense => !word || !sense.toLowerCase().includes(word)).slice(0, maxSenses);
    if (picked.length) kept.push({ pos, text: picked.map(convert).join("；") });
    if (kept.length === maxLines) break;
  }
  if (kept.every(({ pos }) => pos === "abbr.")) return "";
  return kept.map(({ pos, text }) => (pos ? pos + " " : "") + text).join("；");
}

// Anything in a finished meaning that shows the answer or another form's note; returns what leaked, or null.
export function meaningLeaks(answer, cue) {
  const found = ["的複數", "的過去式", "的過去分詞", "的現在分詞", "的第三人稱", "["].find(text => answer.includes(text));
  if (found) return found;
  return cue && answer.toLowerCase().includes(cue.trim().toLowerCase()) ? cue : null;
}

// opencc's twp applies IT localisation phrases (相簿→貼上簿, 支持→支援, …) that are wrong in a dictionary gloss. Keep the
// twp text unless it holds one of them and the plain tw text does not; judged one sense at a time.
const itPhrases = ["貼上", "支援", "匯出", "計程車", "迴圈", "物件", "程式", "檔案", "重新整理", "連線"];
export function itSafeConverter(twp, tw) {
  return text => {
    const phrased = twp(text);
    if (!itPhrases.some(phrase => phrased.includes(phrase))) return phrased;
    const plain = tw(text);
    return itPhrases.some(phrase => plain.includes(phrase)) ? phrased : plain;
  };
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
