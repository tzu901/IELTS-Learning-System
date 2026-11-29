import assert from "node:assert/strict";
import test from "node:test";
import {ecdictIpa, ecdictMeaning, isSupplement, parseCsv} from "../scripts/ecdict-convert.mjs";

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
