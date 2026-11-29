import { useEffect, useState } from "react";
import { vocabularyCards, vocabularyKey } from "../../../web/model.mjs";
import { starterWords } from "../../../web/vocabulary-bank.js";
import atlasUrl from "../../generated/atlas-vocabulary.json?url";
import levels from "../../generated/vocabulary-levels.json";
import { wordLevels } from "./word-level.js";
export { default as atlasNoticesUrl } from "../../generated/atlas-vocabulary-notices.txt?url";

export { wordLevels };
// Words the user added themselves have no level unless they are also in the Atlas or starter lists.
export const levelOf = data => levels[vocabularyKey(data.cue)];
export const vocabularyLevel = value => wordLevels.includes(value) ? value : 0;
const isNew = data => data.vocabNew || !data.due;
// A level choice narrows which new words come up; due reviews and unlevelled words always stay.
export function atLevel(bank, level) {
  return level ? bank.filter(({ data }) => !isNew(data) || (levelOf(data) ?? level) === level) : bank;
}

const noAtlas = [];
let catalog;

export function useAtlasVocabulary(enabled) {
  const [rows, setRows] = useState(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    if (!enabled || rows) return;
    let current = true;
    setError(false);
    catalog ??= fetch(atlasUrl).then(response => {
      if (!response.ok) throw new Error("Atlas vocabulary unavailable");
      return response.json();
    }).catch(error => {
      catalog = null;
      throw error;
    });
    catalog.then(terms => { if (current) setRows(terms); }, () => { if (current) setError(true); });
    return () => { current = false; };
  }, [enabled, rows]);

  return { rows: enabled && rows ? rows : noAtlas, loading: enabled && !rows && !error, error: enabled && error };
}

export const maxNewVocabulary = 30;
export function newVocabularyLimit(value) {
  return Number.isInteger(value) ? Math.min(maxNewVocabulary, Math.max(0, value)) : 6;
}

export function buildStudyBank(records, atlasRows = noAtlas) {
  const bank = vocabularyCards(records, starterWords);
  if (!atlasRows.length) return bank;

  const indexes = new Map(bank.map(({ data }, index) => [vocabularyKey(data.cue), index]));
  for (const atlas of atlasRows) {
    const key = vocabularyKey(atlas.cue);
    const index = indexes.get(key);
    if (index === undefined) {
      indexes.set(key, bank.length);
      const id = "vocab-atlas-" + key.replace(/[^a-z0-9]+/g, "-");
      bank.push({ id, kind: "error", data: {
        ...atlas, skill: "Vocabulary", source: "IELTS Atlas", deck: "atlas", atlas: true, starter: true, vocabNew: true,
      } });
    } else {
      const row = bank[index];
      bank[index] = { ...row, data: { ...row.data, atlas: true, ...(atlas.ipa && !row.data.ipa && { ipa: atlas.ipa }) } };
    }
  }
  return bank;
}

export function vocabularyInTopic(data, deck) {
  if (deck === "atlas") return data.atlas || data.deck === "atlas";
  return !deck || (data.deck || "personal") === deck;
}

const tokens = value => vocabularyKey(value).replaceAll("’", "'").match(/[\p{L}\p{N}]+(?:['-][\p{L}\p{N}]+)*/gu) ?? [];

export function activeVocabularyUsage(records, bank) {
  const latest = new Map();
  for (const row of records) {
    const { kind, data, date, id } = row;
    if (kind !== "writing" && kind !== "speaking") continue;
    const key = data.promptId ? `${kind}/${data.promptId}/${data.turn || 0}` : id;
    const timestamp = data.savedAt || date || "";
    const previous = latest.get(key);
    if (previous && previous.timestamp > timestamp) continue;
    latest.set(key, { kind, timestamp, text: kind === "speaking" ? data.transcript ?? data.text : data.text });
  }
  const terms = new Map();
  for (const { data } of bank) {
    const cue = vocabularyKey(data.cue);
    const [first, ...rest] = tokens(cue);
    if (!first) continue;
    if (!terms.has(first)) terms.set(first, new Map());
    terms.get(first).set(cue, rest);
  }
  const counts = new Map();
  for (const { kind, text } of latest.values()) {
    const words = tokens(text);
    const used = new Set();
    words.forEach((word, index) => {
      terms.get(word)?.forEach((rest, cue) => {
        if (rest.every((token, offset) => words[index + offset + 1] === token)) used.add(cue);
      });
    });
    for (const cue of used) {
      const count = counts.get(cue) ?? { writing: 0, speaking: 0 };
      count[kind]++;
      counts.set(cue, count);
    }
  }
  return counts;
}
