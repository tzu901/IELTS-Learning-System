import assert from "node:assert/strict";
import test from "node:test";
import {canonicalKey, ecdictIpa, ecdictMeaning, excludedWords, isSupplement, itSafeConverter, knownKeys, meaningLeaks, parseCsv} from "../scripts/ecdict-convert.mjs";

test("csv fields keep quoted commas, doubled quotes and line breaks", () => {
  assert.deepEqual(parseCsv('a,"b, c","say ""hi""","x\ny"\n1,2,3,4\n'), [["a", "b, c", 'say "hi"', "x\ny"], ["1", "2", "3", "4"]]);
});
test("meanings drop domain lines, keep parentheses whole and cap senses", () => {
  const same = s => s;
  assert.equal(ecdictMeaning("n. 文件夹, 折纸机, 折叠式书本, 卷宗\\n[计] 文件夹", same), "n. 文件夹；折纸机；折叠式书本；卷宗");
  assert.equal(ecdictMeaning("v. 覆盖；使(马,鹰等)戴头罩", same), "v. 覆盖；使(马,鹰等)戴头罩");
  assert.equal(ecdictMeaning("n. a, b, c, d, e\\nvt. f\\nvi. g\\nadj. h", same), "n. a；b；c；d；vt. f；vi. g");
  assert.equal(ecdictMeaning("[网络] 只有网络", same), "");
});
test("phonetics use IPA stress and length marks", () => {
  assert.equal(ecdictIpa("'fәuldә"), "ˈfəuldə");
  assert.equal(ecdictIpa(".aut'deitid"), "ˌautˈdeitid");
  assert.equal(ecdictIpa("bli:d"), "bliːd");
  assert.equal(ecdictIpa(""), "");
  assert.equal(ecdictIpa("i^'zistiŋ"), "iɡˈzistiŋ");
  assert.equal(ecdictIpa("'helθkεә"), "ˈhelθkɛə");
  assert.equal(ecdictIpa("'egәu, 'i:gәu"), "ˈegəu");
  assert.equal(ecdictIpa("tʃænt, tʃɑ:nt"), "tʃænt");
  assert.equal(ecdictIpa("ik,speri'mentәl"), "ikˌsperiˈmentəl");
  assert.equal(ecdictIpa("f" + String.fromCharCode(92) + ":st"), "");
  assert.equal(ecdictIpa("kεә(r)"), "kɛə(r)");
});
test("the supplement keeps unknown, lower-case, less common IELTS words", () => {
  const row = over => ({ word: "placid", tag: "gre ielts", oxford: "", frq: "12548", ...over });
  const known = new Set(["mitigate"]);
  assert.equal(isSupplement(row(), known), true);
  assert.equal(isSupplement(row({ tag: "toefl" }), known), false);
  assert.equal(isSupplement(row({ word: "Mitigate" }), known), false);
  assert.equal(isSupplement(row({ word: "Africa" }), known), false);
  assert.equal(isSupplement(row({ oxford: "1" }), known), false);
  assert.equal(isSupplement(row({ frq: "1999" }), known), false);
  assert.equal(isSupplement(row({ frq: "0" }), known), true);
});

const same = s => s;
test("a form of another word (exchange 0:lemma) is not a supplement word; the lemma itself and unrelated exchanges are", () => {
  const row = over => ({ word: "placid", tag: "ielts", oxford: "", frq: "12548", exchange: "", ...over });
  assert.equal(isSupplement(row({ word: "birds", exchange: "0:bird/1:p" }), new Set()), false);
  assert.equal(isSupplement(row({ word: "Placidly", exchange: "0:PLACIDLY" }), new Set()), false);
  assert.equal(isSupplement(row({ exchange: "0:placid" }), new Set()), true);
  assert.equal(isSupplement(row({ exchange: "p:placided/d:placided" }), new Set()), true);
});
test("an explicit list of proper nouns and acronyms is excluded", () => {
  const row = word => ({ word, tag: "ielts", oxford: "", frq: "0", exchange: "" });
  for (const word of ["york", "sydney", "wollongong", "forbes", "scotsman", "mackintosh", "ohp"]) {
    assert.ok(excludedWords.has(word));
    assert.equal(isSupplement(row(word), new Set()), false);
  }
  assert.equal(isSupplement(row("placid"), new Set()), true);
});
test("spelling variants of a known word are known", () => {
  const known = knownKeys(["favor", "catalog", "co-operation", "check-up", "colour", "theatre", "realize"]);
  const row = word => ({ word, tag: "ielts", oxford: "", frq: "0", exchange: "" });
  for (const word of ["favour", "catalogue", "cooperation", "checkup", "color", "theater", "realise", "Colour"]) {
    assert.equal(isSupplement(row(word), known), false, word);
  }
  assert.equal(isSupplement(row("four"), knownKeys(["for"])), true);
  assert.equal(canonicalKey("organisation"), canonicalKey("organization"));
  assert.equal(canonicalKey("Co-operate"), "cooperate");
});
test("meanings: a line that is only an abbreviation is rejected", () => {
  assert.equal(ecdictMeaning("abbr. 总联机程式", same, "topics"), "");
  assert.equal(ecdictMeaning("abbr. 总联机程式\nn. 话题", same, "topics"), "abbr. 总联机程式；n. 话题");
});
test("meanings: notes with a Latin word before 的, inline domain markers and senses with the cue are removed", () => {
  assert.equal(ecdictMeaning("n. 咖啡馆( cafe的名词复数 )", same, "caves"), "n. 咖啡馆");
  assert.equal(ecdictMeaning("n. 鸟（bird的复数）", same, "birds"), "n. 鸟");
  assert.equal(ecdictMeaning("vt. 使(马,鹰等)戴头罩", same, "x"), "vt. 使(马,鹰等)戴头罩");
  assert.equal(ecdictMeaning("n. [经] 利润；[医] 病, 收益", same, "x"), "n. 利润；病；收益");
  assert.equal(ecdictMeaning("v. recycled的过去式；回收, 再利用", same, "recycled"), "v. 回收；再利用");
  assert.equal(ecdictMeaning("v. RECYCLED 的过去式", same, "recycled"), "");
  assert.equal(ecdictMeaning("n. （bird的复数）", same, "birds"), "");
});
test("meaning leak check", () => {
  assert.equal(meaningLeaks("n. 鸟", "bird"), null);
  for (const bad of ["n. 鳥（bird的複數）", "x 的過去式", "x的過去分詞", "x的現在分詞", "x的第三人稱", "n. [經] 利潤", "n. a Bird b"]) {
    assert.ok(meaningLeaks(bad, "bird"), bad);
  }
});
test("opencc twp's IT phrases are replaced by the plain tw text, per sense", () => {
  const twp = s => s.replace("相册", "貼上簿").replace("支持", "支援").replace("好", "好");
  const tw = s => s.replace("相册", "相簿").replace("支持", "支持");
  const convert = itSafeConverter(twp, tw);
  assert.equal(convert("相册"), "相簿");
  assert.equal(convert("支持"), "支持");
  assert.equal(convert("好"), "好");
  assert.equal(ecdictMeaning("n. 相册；好", convert, "album"), "n. 相簿；好");
  assert.equal(itSafeConverter(s => "程式碼貼上", s => "程式碼貼上")("x"), "程式碼貼上");
});
