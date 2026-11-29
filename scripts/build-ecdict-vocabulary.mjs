import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { Converter } from "opencc-js/cn2t";
import { vocabularyKey } from "../src/shared/model.mjs";
import { starterWords } from "../src/features/vocabulary/vocabulary-bank.js";
import { wordLevel } from "../src/features/vocabulary/word-level.js";
import { ecdictIpa, ecdictMeaning, isSupplement, itSafeConverter, knownKeys, meaningLeaks, parseCsv } from "./ecdict-convert.mjs";

const origin = new URL("../upstream/ecdict/", import.meta.url);
const output = new URL("../src/generated/", import.meta.url);
const commit = "9c46923fb81a2eb6c264a3a1689562ea7bc56b6a";
const sha256 = "d1ecbdf9ee2b920afb6f430ca6b6bb9f559588cf0dff86e04bd255f9390843cc";
const rawUrl = `https://raw.githubusercontent.com/skywind3000/ECDICT/${commit}`;
const convert = itSafeConverter(Converter({ from: "cn", to: "twp" }), Converter({ from: "cn", to: "tw" }));

function fail(message) {
  console.error(`${message}\n\nDownload ECDICT from the project folder (see README, "Open the desk"):\n`
    + "  New-Item -ItemType Directory -Force upstream/ecdict\n"
    + `  curl.exe -L --fail -o upstream/ecdict/ecdict.csv ${rawUrl}/ecdict.csv\n`
    + `  curl.exe -L --fail -o upstream/ecdict/LICENSE ${rawUrl}/LICENSE\n`
    + `  Get-FileHash upstream/ecdict/ecdict.csv  # expect ${sha256} (the comparison is case-insensitive)`);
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
const atlas = JSON.parse(await readFile(new URL("atlas-vocabulary.json", output), "utf8"));
// Compared as canonical forms, so favour/favor and check-up/checkup count as the same word.
const known = knownKeys([...starterWords, ...atlas].map(word => word.cue));

const parsed = rows.map(values => Object.fromEntries(header.map((name, index) => [name, values[index] ?? ""])));
const selected = parsed.filter(row => isSupplement(row, known));
// Most frequent first; words without a frequency rank (0) go last.
const rank = row => Number(row.frq) || Infinity;
selected.sort((a, b) => rank(a) - rank(b));

console.log(`ECDICT: ${selected.length} rows pass the filter.`);
// Corpus ranks of every ECDICT word, not only the selected ones, so wordLevel's fallbacks (base word, parts of a phrase) work.
const lookup = new Map();
for (const row of parsed) lookup.set(vocabularyKey(row.word), { f: Number(row.frq) || undefined, b: Number(row.bnc) || undefined });

const entries = [];
for (const row of selected) {
  const cue = row.word.trim();
  const answer = ecdictMeaning(row.translation, convert, cue);
  if (!answer) continue;
  const leak = meaningLeaks(answer, cue);
  if (leak) { console.error(`ECDICT: the meaning of "${cue}" still holds ${JSON.stringify(leak)}: ${answer}`); process.exit(1); }
  const ipa = ecdictIpa(row.phonetic);
  entries.push({ cue, answer, ...(ipa && { ipa }) });
}

// vocabulary-levels.json is rewritten by build-atlas-vocabulary.mjs, so this build must run after it.
const levelsUrl = new URL("vocabulary-levels.json", output);
const levels = JSON.parse(await readFile(levelsUrl, "utf8"));
for (const { cue } of entries) levels[vocabularyKey(cue)] = wordLevel(cue, word => lookup.get(vocabularyKey(word)));

const notices = [
  "ECDICT · English-Chinese dictionary (supplementary IELTS word list)",
  `https://github.com/skywind3000/ECDICT/blob/${commit}/ecdict.csv`,
  `${entries.length} entries selected from ${rows.length} source rows. Adapted for private study: only words tagged for IELTS that are not already in the Atlas or starter lists, not capitalised, not in the Oxford 3000 and not among the 2,000 most frequent words are kept.`,
  "Definitions are converted from Simplified to Traditional Chinese with opencc-js; domain-labelled lines are dropped, and at most three part-of-speech lines of four senses each are kept. Phonetic transcription is normalised to IPA stress and length marks.",
  "Word levels (6 / 7 / 8) are estimated by this app from ECDICT corpus frequency ranks (COCA and BNC): ≤3,000 → 6, ≤9,000 → 7, rarer → 8; words without a corpus rank default to 7. They are not an official IELTS list.",
  license.trim(),
].join("\n\n");

await mkdir(output, { recursive: true });
await Promise.all([
  writeFile(new URL("ecdict-vocabulary.json", output), JSON.stringify(entries)),
  writeFile(levelsUrl, JSON.stringify(levels)),
  writeFile(new URL("ecdict-vocabulary-notices.txt", output), notices + "\n"),
]);
console.log(`ECDICT: parsed ${rows.length + 1} CSV rows (including header), wrote ${entries.length} words.`);
