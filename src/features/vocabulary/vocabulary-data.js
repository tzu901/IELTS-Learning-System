import { useEffect, useState } from "react";
import { vocabularyCards, vocabularyKey } from "../../shared/model.mjs";
import { starterWords } from "./vocabulary-bank.js";
import atlasUrl from "../../generated/atlas-vocabulary.json?url";
import levels from "../../generated/vocabulary-levels.json";
import { wordLevels } from "./word-level.js";
import { mergeDecks } from "./bank-merge.js";
import ecdictUrl from "../../generated/ecdict-vocabulary.json?url";
export { default as atlasNoticesUrl } from "../../generated/atlas-vocabulary-notices.txt?url";
export { default as ecdictNoticesUrl } from "../../generated/ecdict-vocabulary-notices.txt?url&no-inline";

export { wordLevels };
// Words the user added themselves have no level unless they are also in the Atlas or starter lists.
export const levelOf = data => levels[vocabularyKey(data.cue)];
export const vocabularyLevel = value => wordLevels.includes(value) ? value : 0;
const isNew = data => data.vocabNew || !data.due;
// A level choice narrows which new words come up; due reviews and unlevelled words always stay.
export function atLevel(bank, level) {
  return level ? bank.filter(({ data }) => !isNew(data) || (levelOf(data) ?? level) === level) : bank;
}

const noRows = [];
const catalogs = new Map();

function useWordList(url, label, enabled) {
  const [rows, setRows] = useState(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    if (!enabled || rows) return;
    let current = true;
    setError(false);
    if (!catalogs.has(url)) catalogs.set(url, fetch(url).then(response => {
      if (!response.ok) throw new Error(label + " vocabulary unavailable");
      return response.json();
    }).catch(error => {
      catalogs.delete(url);
      throw error;
    }));
    catalogs.get(url).then(terms => { if (current) setRows(terms); }, () => { if (current) setError(true); });
    return () => { current = false; };
  }, [enabled, rows]);

  return { rows: enabled && rows ? rows : noRows, loading: enabled && !rows && !error, error: enabled && error };
}

export const useAtlasVocabulary = enabled => useWordList(atlasUrl, "Atlas", enabled);
export const useEcdictVocabulary = enabled => useWordList(ecdictUrl, "ECDICT", enabled);

export const maxNewVocabulary = 30;
export function newVocabularyLimit(value) {
  return Number.isInteger(value) ? Math.min(maxNewVocabulary, Math.max(0, value)) : 6;
}

const slug = key => key.replace(/[^a-z0-9]+/g, "-");

export function buildStudyBank(records, atlasRows = noRows, ecdictRows = noRows) {
  const bank = vocabularyCards(records, starterWords);
  if (!atlasRows.length && !ecdictRows.length) return bank;

  return mergeDecks(bank, [
    {
      rows: atlasRows,
      make: atlas => ({ id: "vocab-atlas-" + slug(vocabularyKey(atlas.cue)), kind: "error", data: {
        ...atlas, skill: "Vocabulary", source: "IELTS Atlas", deck: "atlas", atlas: true, starter: true, vocabNew: true,
      } }),
      enrich: (row, atlas) => ({ ...row, data: { ...row.data, atlas: true, ...(atlas.ipa && !row.data.ipa && { ipa: atlas.ipa }) } }),
    },
    {
      rows: ecdictRows,
      make: entry => ({ id: "vocab-ecdict-" + slug(vocabularyKey(entry.cue)), kind: "error", data: {
        ...entry, skill: "Vocabulary", source: "ECDICT", deck: "ecdict", starter: true, vocabNew: true,
      } }),
    },
  ], vocabularyKey);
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
