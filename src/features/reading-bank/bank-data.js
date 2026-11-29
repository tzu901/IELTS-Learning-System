// Vite-only access to the generated Atlas reading bank (see scripts/build-atlas-reading.mjs).
import index from "../../generated/atlas-reading/index.json";

const loaders = import.meta.glob("../../generated/atlas-reading/p*.json", {import: "default"});
const media = import.meta.glob("../../generated/atlas-reading/media/*", {query: "?url", import: "default", eager: true});

export const passages = index.passages;
export const byId = new Map(passages.map(row => [row.id, row]));

export function loadPassage(id) {
  const load = loaders[`../../generated/atlas-reading/${id}.json`];
  return load ? load() : Promise.reject(new Error("Unknown Atlas passage: " + id));
}

/** Points generated `<img data-media>` tags at the bundled image files. */
export const withMedia = html => html.replace(/<img data-media="([\w.-]+)"/g, (tag, file) => {
  const url = media[`../../generated/atlas-reading/media/${file}`];
  return url ? `<img src="${url}"` : tag;
});

export const kindLabels = {
  matching: ["Matching", "配對"],
  true_false_not_given: ["True / False / Not Given", "是非判斷（T/F/NG）"],
  yes_no_not_given: ["Yes / No / Not Given", "是非判斷（Y/N/NG）"],
  summary_completion: ["Summary completion", "摘要填空"],
  sentence_completion: ["Sentence completion", "句子填空"],
  table_completion: ["Table completion", "表格填空"],
  notes_completion: ["Note completion", "筆記填空"],
  flow_chart_completion: ["Flow-chart completion", "流程圖填空"],
  diagram_completion: ["Diagram labelling", "圖表標示"],
  short_answer: ["Short answer", "簡答"],
  single_choice: ["Multiple choice", "單選"],
  multi_choice: ["Multiple answers", "複選"],
  classification: ["Classification", "分類"],
};
export const frequencyLabels = {high: ["High frequency", "高頻"], medium: ["Medium frequency", "中頻"], low: ["Low frequency", "低頻"]};
