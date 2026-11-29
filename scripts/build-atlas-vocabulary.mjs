import { mkdir, readFile, writeFile } from "node:fs/promises";
import { Converter } from "opencc-js/cn2t";
import { vocabularyKey } from "../src/shared/model.mjs";
import { starterWords } from "../src/features/vocabulary/vocabulary-bank.js";
import { wordLevel } from "../src/features/vocabulary/word-level.js";

const origin = new URL("../upstream/atlas/", import.meta.url);
const output = new URL("../src/generated/", import.meta.url);
const sourcePath = "assets/wordlists/ielts_core.json";
const commit = "3510cc61e2a55017bcdab2b42f11bdd6ba1108d4";
const convert = Converter({ from: "cn", to: "twp" });
const readAtlas = path => readFile(new URL(path, origin), "utf8");

const [source, ecdictLicense, atlasLicense, ecdictBundle] = await Promise.all([
  readAtlas(sourcePath), readAtlas("assets/wordlists/ECDICT_LICENSE.txt"), readAtlas("LICENSE"),
  readAtlas("assets/wordlists/ecdict_reading.bundle.js"),
]);

// The ECDICT bundle is a script; read only its `entries` JSON array rather than running it.
function bundleEntries(text) {
  const start = text.indexOf("[", text.indexOf("entries:"));
  let depth = 0, quoted = false, escaped = false;
  for (let index = start; index < text.length; index++) {
    const char = text[index];
    if (quoted) { if (escaped) escaped = false; else if (char === "\\") escaped = true; else if (char === '"') quoted = false; }
    else if (char === '"') quoted = true;
    else if (char === "[") depth++;
    else if (char === "]" && !--depth) return JSON.parse(text.slice(start, index + 1));
  }
  throw new Error("ECDICT bundle has no entries array");
}
const ecdict = new Map(bundleEntries(ecdictBundle).map(entry => [entry.w.toLowerCase(), entry]));
const records = JSON.parse(source);
const entries = records.map(({ word, meaning, example, phonetic }) => {
  // One source cue includes its Chinese gloss after the English term.
  const [cue, gloss] = word.trim().split(/\s+(?=\p{Script=Han})/u, 2);
  const answer = convert(gloss || meaning).trim();
  const sentence = gloss ? example.replace(word, cue) : example;
  const ipa = phonetic?.trim().replaceAll("ә", "ə").replaceAll("є", "ɛ").replaceAll("'", "ˈ").replaceAll(":", "ː");
  return { cue, answer, example: convert(sentence).trim(), ...(ipa && { ipa }) };
});
const notices = [
  "IELTS Atlas · IELTS Core wordlist",
  `https://github.com/sallowayma-git/IELTS-practice/blob/${commit}/${sourcePath}`,
  `${entries.length} source entries. Adapted for private study with Traditional Chinese definitions using opencc-js.`,
  "Atlas examples and phonetic transcription retain the source wording and notation, with some phonetic characters normalized.",
  "Word levels (6 / 7 / 8) are estimated by this app from ECDICT corpus frequency ranks (COCA and BNC): ≤3,000 → 6, ≤9,000 → 7, rarer → 8; phrases count as at least 7. They are not an official IELTS list.",
  `Atlas usage notice: https://github.com/sallowayma-git/IELTS-practice/blob/${commit}/README.md#important-usage-notice`,
  ecdictLicense.trim(), atlasLicense.trim(),
].join("\n\n");

const levels = {};
for (const { cue } of [...entries, ...starterWords]) levels[vocabularyKey(cue)] = wordLevel(cue, word => ecdict.get(word));

await mkdir(output, { recursive: true });
await Promise.all([
  writeFile(new URL("atlas-vocabulary.json", output), JSON.stringify(entries)),
  writeFile(new URL("vocabulary-levels.json", output), JSON.stringify(levels)),
  writeFile(new URL("atlas-vocabulary-notices.txt", output), notices + "\n"),
]);
