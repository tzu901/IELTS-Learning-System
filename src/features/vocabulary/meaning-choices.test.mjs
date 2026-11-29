import assert from "node:assert/strict";
import test from "node:test";
import { meaningChoices, shownMeaning } from "./meaning-choices.js";

test("choices hold the answer and three other distinct meanings", () => {
  const pool = ["使惡化；加劇", "減輕", " 減輕 ", "證實", "預測", "  使惡化；加劇 ", "", "改善"];
  const choices = meaningChoices("使惡化；加劇", pool, () => 0.5);
  assert.equal(choices.length, 4);
  assert.equal(choices.filter(c => c === "使惡化；加劇").length, 1);
  assert.equal(new Set(choices).size, 4);
  assert.ok(!choices.includes(""));
});

test("a small bank gives fewer choices", () => {
  assert.deepEqual(meaningChoices("A", ["A", "B"], () => 0).sort(), ["A", "B"]);
});

test("the answer is not always in the same place", () => {
  const places = new Set([0, 0.3, 0.6, 0.99].map(r => meaningChoices("A", ["B", "C", "D", "E"], () => r).indexOf("A")));
  assert.ok(places.size > 1);
});

test("the other meanings are drawn from the whole pool, not its first entries", () => {
  const pool = ["B", "C", "D", "E", "F", "G", "H", "I"];
  const others = r => meaningChoices("A", pool, () => r).filter(c => c !== "A").sort().join();
  assert.notEqual(others(0), others(0.99));
});

const tagged = ["n. 書", "v. 跑", "a. 快的", "vt. 拿", "n./v. 計畫"];
const plain = ["減輕", "證實", "預測"];
const others = (answer, pool, r, own) => meaningChoices(answer, pool, () => r, own).filter(c => c !== answer);

test("the wrong options have the answer's shape: no part-of-speech tag when the answer has none", () => {
  for (const r of [0, 0.3, 0.6, 0.99]) {
    assert.deepEqual(others("使惡化；加劇", [...tagged, ...plain], r).sort(), [...plain].sort());
  }
});

test("the wrong options have the answer's shape: tagged when the answer is tagged", () => {
  for (const r of [0, 0.3, 0.6, 0.99]) {
    const wrong = others("vi. 流行", [...plain, ...tagged], r);
    assert.equal(wrong.length, 3);
    assert.ok(wrong.every(c => tagged.includes(c)), wrong.join());
  }
});

test("too few options of the answer's shape: the rest come from the other shape", () => {
  for (const r of [0, 0.5, 0.99]) {
    const wrong = others("使惡化；加劇", [...tagged, "減輕"], r);
    assert.equal(wrong.length, 3);
    assert.ok(wrong.includes("減輕"));
    assert.equal(wrong.filter(c => tagged.includes(c)).length, 2);
  }
});

test("bracketed IPA is taken out of a meaning as shown; grammar notes stay", () => {
  assert.equal(shownMeaning("[dɪˈstrækʃn] n. 分散注意力的事"), "n. 分散注意力的事");
  assert.equal(shownMeaning("vt. 拒絕 [ˈriːdʒekt] n. 被拒貨品"), "vt. 拒絕 n. 被拒貨品");
  assert.equal(shownMeaning("layer [ˈəuzəun ˈleiə] n.臭氧層"), "layer n.臭氧層");
  assert.equal(shownMeaning(" n. [常 pl.] 財產 [the C-] 議會 [pl.] "), "n. [常 pl.] 財產 [the C-] 議會 [pl.]");
  assert.equal(shownMeaning("減輕；緩和"), "減輕；緩和");
});

test("options are the meanings as shown: no IPA, judged by the shown shape, and never two alike", () => {
  const choices = meaningChoices("[ˈtendə(r)] a. 嫩的", ["a. 嫩的", "[ˈtendə] a. 嫩的", ...plain, "n. 書", "v. 跑", "vt. 拿"], () => 0.5);
  assert.deepEqual([...choices].sort(), ["a. 嫩的", "n. 書", "v. 跑", "vt. 拿"].sort());
});

test("distractors come from the answer's own list when it has at least three other usable meanings", () => {
  const own = ["A", "x1", "x2", "x3"], bank = [...own, "y1", "y2", "y3", "y4"];
  for (const r of [0, 0.3, 0.6, 0.99]) {
    assert.deepEqual(others("A", bank, r, own).sort(), ["x1", "x2", "x3"]);
  }
});

test("fewer than three usable meanings in the answer's own list: the whole bank is used", () => {
  const own = ["A", "x1", "x1", " A "], bank = [...own, "y1", "y2", "y3"];
  const seen = new Set();
  for (const r of [0, 0.3, 0.6, 0.99]) others("A", bank, r, own).forEach(c => seen.add(c));
  assert.ok([...seen].some(c => c.startsWith("y")));
  assert.equal(meaningChoices("A", bank, () => 0.5, own).length, 4);
  assert.equal(meaningChoices("A", bank, () => 0.5, undefined).length, 4);
});
