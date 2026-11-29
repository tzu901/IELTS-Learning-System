import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { Converter } from "opencc-js/cn2t";
import { vocabularyKey } from "../src/shared/model.mjs";
import { starterWords } from "../src/features/vocabulary/vocabulary-bank.js";
import { wordLevel } from "../src/features/vocabulary/word-level.js";
import { ecdictIpa, ecdictMeaning, isSupplement, parseCsv } from "./ecdict-convert.mjs";

const origin = new URL("../upstream/ecdict/", import.meta.url);
const output = new URL("../src/generated/", import.meta.url);
const commit = "9c46923fb81a2eb6c264a3a1689562ea7bc56b6a";
const sha256 = "d1ecbdf9ee2b920afb6f430ca6b6bb9f559588cf0dff86e04bd255f9390843cc";
const rawUrl = `https://raw.githubusercontent.com/skywind3000/ECDICT/${commit}`;
const convert = Converter({ from: "cn", to: "twp" });

function fail(message) {
  console.error(`${message}\n\nDownload ECDICT from the project folder (see README, "Open the desk"):\n`
    + "  New-Item -ItemType Directory -Force upstream/ecdict\n"
    + `  curl.exe -L -o upstream/ecdict/ecdict.csv ${rawUrl}/ecdict.csv\n`
    + `  curl.exe -L -o upstream/ecdict/LICENSE ${rawUrl}/LICENSE\n`
    + `  Get-FileHash upstream/ecdict/ecdict.csv  # expect ${sha256}`);
  process.exit(1);
}

let csv, license;
try {
  [csv, license] = await Promise.all([readFile(new URL("ecdict.csv", origin)), readFile(new URL("LICENSE", origin), "utf8")]);
} catch (error) {
  fail(`Cannot read upstream/ecdict (${error.code ?? error.message}).`);
}
const digest = createHash("sha256").update(csv).digest("hex");
if (digest !== sha256) fail(`upstream/ecdict/ecdict.csv has SHA-256 ${digest}, expected ${sha256}.`);

const [header, ...rows] = parseCsv(csv.toString("utf8"));
const known = new Set(starterWords.map(word => vocabularyKey(word.cue)));
for (const { cue } of JSON.parse(await readFile(new URL("atlas-vocabulary.json", output), "utf8"))) known.add(vocabularyKey(cue));

const selected = rows
  .map(values => Object.fromEntries(header.map((name, index) => [name, values[index] ?? ""])))
  .filter(row => isSupplement(row, known));
// Most frequent first; words without a frequency rank (0) go last.
const rank = row => Number(row.frq) || Infinity;
selected.sort((a, b) => rank(a) - rank(b));

console.log(`ECDICT: ${selected.length} rows pass the filter.`);
const entries = [], lookup = new Map();
for (const row of selected) {
  const answer = ecdictMeaning(row.translation, convert);
  if (!answer) continue;
  const ipa = ecdictIpa(row.phonetic);
  entries.push({ cue: row.word.trim(), answer, ...(ipa && { ipa }) });
  lookup.set(vocabularyKey(row.word), { f: Number(row.frq) || undefined, b: Number(row.bnc) || undefined });
}

const levelsUrl = new URL("vocabulary-levels.json", output);
const levels = JSON.parse(await readFile(levelsUrl, "utf8"));
for (const { cue } of entries) levels[vocabularyKey(cue)] = wordLevel(cue, word => lookup.get(vocabularyKey(word)));

const notices = [
  "ECDICT · English-Chinese dictionary (supplementary IELTS word list)",
  `https://github.com/skywind3000/ECDICT/blob/${commit}/ecdict.csv`,
  `${entries.length} entries selected from ${rows.length} source rows. Adapted for private study: only words tagged for IELTS that are not already in the Atlas or starter lists, not capitalised, not in the Oxford 3000 and not among the 2,000 most frequent words are kept.`,
  "Definitions are converted from Simplified to Traditional Chinese with opencc-js; domain-labelled lines are dropped, and at most three part-of-speech lines of four senses each are kept. Phonetic transcription is normalised to IPA stress and length marks.",
  "Word levels (6 / 7 / 8) are estimated by this app from ECDICT corpus frequency ranks (COCA and BNC): ≤3,000 → 6, ≤9,000 → 7, rarer → 8. They are not an official IELTS list.",
  license.trim(),
].join("\n\n");

await mkdir(output, { recursive: true });
await Promise.all([
  writeFile(new URL("ecdict-vocabulary.json", output), JSON.stringify(entries)),
  writeFile(levelsUrl, JSON.stringify(levels)),
  writeFile(new URL("ecdict-vocabulary-notices.txt", output), notices + "\n"),
]);
console.log(`ECDICT: parsed ${rows.length + 1} CSV rows (including header), wrote ${entries.length} words.`);
