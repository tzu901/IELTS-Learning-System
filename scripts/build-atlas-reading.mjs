import {copyFile, mkdir, readFile, rm, writeFile} from "node:fs/promises";
import {Converter} from "opencc-js/cn2t";
import {convertExam, loadRegistry} from "./atlas-reading-convert.mjs";

const commit = "3510cc61e2a55017bcdab2b42f11bdd6ba1108d4";
const atlas = new URL("../upstream/atlas/", import.meta.url);
const generated = new URL("assets/generated/", atlas);
const output = new URL("../src/generated/atlas-reading/", import.meta.url);
const toTraditional = Converter({from: "cn", to: "twp"});

const exams = loadRegistry(new URL("reading-exams/", generated), "__READING_EXAM_DATA__");
const explanations = loadRegistry(new URL("reading-explanations/", generated), "__READING_EXPLANATION_DATA__");
const passages = [...exams.values()].map(exam => convertExam(exam, explanations.get(exam.examId), toTraditional));

await rm(output, {recursive: true, force: true});
await mkdir(new URL("media/", output), {recursive: true});
const index = passages.map(({id, title, zh, category, frequency, month, sheet, groups}) => ({
  id, title, zh, category, frequency, month,
  count: sheet.reduce((sum, entry) => sum + entry.marks, 0),
  kinds: [...new Set(groups.map(group => group.kind))],
}));
const media = [...new Set(passages.flatMap(passage => passage.media))];
const [atlasLicense, readme] = await Promise.all([readFile(new URL("LICENSE", atlas), "utf8"), readFile(new URL("README.md", atlas), "utf8")]);
const notice = readme.match(/## Important Usage Notice\s+([\s\S]*?)\n## /)?.[1].trim() || "";
const notices = [
  "IELTS Atlas · reading exams and explanations",
  `https://github.com/sallowayma-git/IELTS-practice/tree/${commit}/assets/generated`,
  `${passages.length} passages and ${explanations.size} explanations, converted for private study. Markup was sanitized, answer sheets were derived from the original form fields, and Chinese explanations were converted to Traditional Chinese (Taiwan) with opencc-js.`,
  "Question sources, passages, explanations and images remain the property of their original copyright holders. Atlas permits self-hosted personal use only; do not publish or redistribute these files.",
  notice, atlasLicense.trim(),
].join("\n\n");

await Promise.all([
  writeFile(new URL("index.json", output), JSON.stringify({commit, passages: index})),
  writeFile(new URL("../atlas-reading-notices.txt", output), notices + "\n"),
  ...passages.map(({media: _, ...passage}) => writeFile(new URL(passage.id + ".json", output), JSON.stringify(passage))),
  ...media.map(file => copyFile(new URL("reading-exams/media/" + file, generated), new URL("media/" + file, output))),
]);
console.log(`Atlas reading: ${passages.length} passages, ${media.length} images.`);
