// An estimated IELTS level per word, from corpus frequency rank (ECDICT: COCA `f`, BNC `b`).
// Bands follow the high (1–3k), mid (4–9k) and low (10k+) frequency split used in L2 vocabulary
// research; mapping those bands onto IELTS 6 / 7 / 8 is this app's own convention, not an official list.
export const wordLevels = [6, 7, 8];

const rankOf = entry => {
  const ranks = [entry?.f, entry?.b].filter(rank => Number.isFinite(rank) && rank > 0);
  return ranks.length ? Math.min(...ranks) : undefined;
};
const levelOfRank = rank => rank <= 3000 ? 6 : rank <= 9000 ? 7 : 8;

export function wordLevel(cue, lookup) {
  const word = String(cue).trim().toLowerCase();
  const parts = word.split(/[\s-]+/).filter(Boolean);
  const phrase = parts.length > 1;
  const variants = [word, word.replaceAll("-", " "), word.replaceAll("-", ""), ...(phrase ? [] : [word.replace(/s$/, "")])];
  for (const variant of variants) {
    const rank = rankOf(lookup(variant));
    if (rank) return phrase ? Math.max(7, levelOfRank(rank)) : levelOfRank(rank);
  }
  if (!phrase) return 7;
  const ranks = parts.map(part => rankOf(lookup(part)));
  return ranks.includes(undefined) ? 7 : Math.max(7, levelOfRank(Math.max(...ranks)));
}
