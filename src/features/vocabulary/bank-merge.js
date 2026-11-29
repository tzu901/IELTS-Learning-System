// Adds each deck's new words after the bank, taking one word from each deck in turn.
// A word already in the bank is only enriched, never added twice.
export function mergeDecks(bank, decks, key) {
  const merged = [...bank];
  const indexes = new Map(merged.map(({ data }, index) => [key(data.cue), index]));
  const length = Math.max(0, ...decks.map(({ rows }) => rows.length));
  for (let position = 0; position < length; position++) {
    for (const { rows, make, enrich } of decks) {
      const entry = rows[position];
      if (!entry) continue;
      const word = key(entry.cue);
      const index = indexes.get(word);
      if (index === undefined) {
        indexes.set(word, merged.length);
        merged.push(make(entry));
      } else if (enrich) {
        merged[index] = enrich(merged[index], entry);
      }
    }
  }
  return merged;
}
