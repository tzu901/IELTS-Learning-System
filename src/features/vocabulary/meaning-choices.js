const MAX_DISTRACTORS = 3;
// "n. 書", "vt. 拿", "n./v. 計畫": a part-of-speech tag in front. Most Atlas meanings have one; starter and personal ones don't.
const POS_TAG = /^\s*(?:[a-z]+\.\s*\/?\s*)+/i;
// A [ … ] segment holding an IPA character is a pronunciation; grammar notes like [pl.] or [the C-] have none.
const IPA = /\[[^[\]]*[ˈˌːəɪʊʃʒθðŋæɑɒɔʌɜɛ][^[\]]*\]/g;

// A meaning as Today's words shows it: without bracketed IPA, which would match the /ipa/ above it or hint the sound.
export function shownMeaning(meaning) {
  return meaning.replace(IPA, "").replace(/ {2,}/g, " ").trim();
}

// Up to `count` entries of `list`, drawn at random (partial Fisher–Yates on a copy).
function draw(list, count, random) {
  const picked = [...list], picks = Math.min(count, picked.length);
  for (let i = 0; i < picks; i += 1) {
    const j = i + Math.floor(random() * (picked.length - i));
    [picked[i], picked[j]] = [picked[j], picked[i]];
  }
  return picked.slice(0, picks);
}

// The answer and up to three other meanings, in random order, all as shown, so no two look alike. The other meanings
// have the answer's shape (tagged or not) when the pool has enough of them, so the format never gives the answer away.
// When `own` (the meanings of the answer's own word list) holds at least three usable others, they are drawn from it
// alone, so a list's writing style (ECDICT's "；vt. …", Atlas's "，") cannot tell the answer from the rest; otherwise
// from the whole `pool`.
export function meaningChoices(answer, pool, random = Math.random, own = undefined) {
  const correct = shownMeaning(answer);
  const usable = list => [...new Set(list.map(shownMeaning))].filter(meaning => meaning && meaning !== correct);
  const ownCandidates = own ? usable(own) : [];
  const candidates = ownCandidates.length >= MAX_DISTRACTORS ? ownCandidates : usable(pool);
  const tagged = POS_TAG.test(correct);
  const alike = draw(candidates.filter(meaning => POS_TAG.test(meaning) === tagged), MAX_DISTRACTORS, random);
  const rest = candidates.filter(meaning => POS_TAG.test(meaning) !== tagged);
  const choices = [correct, ...alike, ...draw(rest, MAX_DISTRACTORS - alike.length, random)];
  for (let i = choices.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [choices[i], choices[j]] = [choices[j], choices[i]];
  }
  return choices;
}
