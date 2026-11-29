// Chooses Atlas passages for random practice and 40-question sets.
const SET_SHAPE = [["P1", 13], ["P2", 13], ["P3", 14]];

const choose = (rows, random) => rows[Math.floor(random() * rows.length)];
const preferNew = (rows, done) => {
  const fresh = rows.filter(row => !done.has(row.id));
  return fresh.length ? fresh : rows;
};

/** Returns one passage ID from `rows`, preferring passages not in `done`. */
export function pickRandom(rows, done, random = Math.random) {
  return rows.length ? choose(preferNew(rows, done), random).id : undefined;
}

/** Returns P1, P2 and P3 passage IDs whose question counts add up to 40. */
export function pickSet(rows, done, random = Math.random) {
  return SET_SHAPE.map(([category, count]) => {
    const fits = rows.filter(row => row.category === category && row.count === count);
    return pickRandom(fits.length ? fits : rows.filter(row => row.category === category), done, random);
  });
}

/** IDs of Atlas passages that appear in saved attempts. */
export function completedPassages(records) {
  return new Set(records.filter(row => row.kind === "attempt" && row.data.bank === "atlas").flatMap(row => row.data.passages || []));
}

export const setShape = SET_SHAPE;
