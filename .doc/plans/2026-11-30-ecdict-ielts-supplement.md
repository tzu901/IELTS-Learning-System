# ECDICT 雅思補充字 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 新增「ECDICT 雅思補充」詞表（約 2,034 字，繁中意思、音標、估計等級），有自己的開關與主題，新字與 Atlas 交錯出題。

**Architecture:** 建置時轉換，沿用 Atlas 詞表的做法。純函式（CSV 解析、篩選、意思與音標整理）放在 `scripts/ecdict-convert.mjs`，用 Node 測試；`scripts/build-ecdict-vocabulary.mjs` 讀 `upstream/ecdict/ecdict.csv`、驗證 SHA-256，寫出 `src/generated/ecdict-vocabulary.json`、授權說明，並把新字的等級加進 `vocabulary-levels.json`。前端以延遲載入的方式讀這份 JSON，`buildStudyBank` 把 Atlas 與 ECDICT 的新字交錯接上。

**Tech Stack:** Node ES modules、opencc-js（`cn → twp`）、React 19、`node --test`。

**Spec:** `.doc/specs/2026-11-30-ecdict-ielts-supplement-design.md`

## Global Constraints

- 來源：skywind3000/ECDICT，commit `9c46923fb81a2eb6c264a3a1689562ea7bc56b6a`，`ecdict.csv` SHA-256 `d1ecbdf9ee2b920afb6f430ca6b6bb9f559588cf0dff86e04bd255f9390843cc`，MIT。原始檔只放在 `upstream/ecdict/`（已被 `.gitignore` 忽略），絕不 commit。
- 篩選：`tag` 含 `ielts`；不在 Atlas 與入門字（`vocabularyKey` 比對）；首字母不是大寫；`oxford` 不是 `"1"`；`frq` 為 0 或 ≥ 2000。預期約 2,034 字。
- 意思：opencc-js `Converter({ from: "cn", to: "twp" })`；去掉以 `[` 開頭的行；最多 3 個詞性行、每行最多 4 個意思；行內與行間都用「；」。
- 音標：`ә→ə`、`'→ˈ`、`:→ː`、`є→ɛ`，`.`／`,` 當重音記號時換成 `ˌ`；沒有音標就不輸出 `ipa`。
- 新 deck 名稱 `ecdict`；偏好 `vocabEcdict`（布林）。文案放 `src/features/vocabulary/vocabulary-copy.js`；顏色只用 `tokens.css`。
- 驗證：`npm test`、`npx vite build`、`python -m unittest discover -s tests`。本計畫允許執行 `node scripts/build-atlas-vocabulary.mjs` 與 `node scripts/build-ecdict-vocabulary.mjs`。
- Commit：分支 `ecdict-supplement`（從 main 開），以 `git -c user.name="user" -c user.email=<controller 提供> commit` 提交，不改 git 設定；訊息結尾 `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`。

## Review Focus

1. 意思裡括號內有逗號（`使(马,鹰等)戴头罩`）不能被拆開。→ Task 1 測試。
2. CSV 欄位含引號、逗號、`""` 跳脫、字面上的 `\n`：解析出的列數與 Python `csv` 模組的列數相同（實作者兩者都回報）。→ Task 1 測試＋建置時檢查。
3. ECDICT 關閉或沒有載入時，單字庫與新字順序和現在完全一樣。→ Task 2 測試。
4. 個人單字或 Atlas 已有的字不會重複出現；已複習過的 ECDICT 字在關閉開關後仍保留在單字庫（它們已存成紀錄）。→ Task 2 測試。
5. 意思太長或只有 `[` 開頭的行：輸出不為空，否則跳過該字。→ Task 1 測試。

---

### Task 1: ECDICT 轉換與建置腳本

**Files:**
- Create: `scripts/ecdict-convert.mjs`、`scripts/build-ecdict-vocabulary.mjs`、`tests/ecdict-convert.test.mjs`
- Modify: `package.json`（`build`、`dev` 在 `build-atlas-vocabulary.mjs` 之後加上 `node scripts/build-ecdict-vocabulary.mjs`）、`README.md`（新工作區的下載步驟：`curl` 固定 commit 的 `ecdict.csv` 到 `upstream/ecdict/` 並核對 SHA-256）

**Interfaces:**
- Produces（`scripts/ecdict-convert.mjs`）：
  - `parseCsv(text: string) => string[][]`：RFC 4180（引號欄位、`""`、欄位內換行）。
  - `isSupplement(row: Record<string,string>, known: Set<string>) => boolean`：Global Constraints 的篩選。
  - `ecdictMeaning(translation: string, convert: (s: string) => string) => string`：以字面 `\n`（兩個字元）與真正換行分行；去掉 `[` 開頭的行；保留詞性前綴；只在括號外的 `,`／`，`／`;`／`；` 切意思；回傳轉繁後的字串，沒有可用意思時回傳 `""`。
  - `ecdictIpa(phonetic: string) => string`：正規化，空字串表示沒有。
- Produces（建置輸出）：
  - `src/generated/ecdict-vocabulary.json`：`[{ cue, answer, ipa? }]`，依 `frq` 由小到大，`frq` 為 0 的排最後。
  - `src/generated/ecdict-vocabulary-notices.txt`：來源網址（含 commit）、改寫說明（篩選、opencc 轉繁、格式整理、等級為本 app 估計）、MIT 全文。
  - `src/generated/vocabulary-levels.json`：讀入現有內容，以 `wordLevel(cue, w => ({ f: frq, b: bnc }))` 為新字補上等級後寫回。

- [ ] **Step 1: Write the failing tests** (`tests/ecdict-convert.test.mjs`)

```js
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
```

- [ ] **Step 2:** `node --test tests/ecdict-convert.test.mjs` → FAIL（模組不存在）。
- [ ] **Step 3:** 實作 `scripts/ecdict-convert.mjs`。
- [ ] **Step 4:** 同一指令 → PASS。
- [ ] **Step 5:** 實作 `scripts/build-ecdict-vocabulary.mjs`：檔案不存在或 SHA-256 不符時以非零碼結束並印出 README 的下載指令；`known` 來自 `src/generated/atlas-vocabulary.json` 與 `starterWords`；跳過 `ecdictMeaning` 為空的字；印出解析列數與輸出字數。更新 `package.json` 與 README。
- [ ] **Step 6:** `node scripts/build-atlas-vocabulary.mjs && node scripts/build-ecdict-vocabulary.mjs` → 輸出約 2,034 字（回報實數）；`npm test` 全過。
- [ ] **Step 7:** Commit（不含 `upstream/`、`src/generated/`）。

### Task 2: 單字庫、開關與交錯出題

**Files:**
- Create: `src/features/vocabulary/bank-merge.js`、`src/features/vocabulary/bank-merge.test.mjs`
- Modify: `src/features/vocabulary/vocabulary-data.js`、`src/features/vocabulary/Vocabulary.jsx`、`src/features/overview/Dashboard.jsx`、`src/features/vocabulary/WordDetails.jsx`、`src/features/vocabulary/vocabulary-copy.js`

**Interfaces:**
- Consumes: Task 1 的 `src/generated/ecdict-vocabulary.json`、`ecdict-vocabulary-notices.txt`。
- Produces:
  - `mergeDecks(bank: Row[], decks: Array<{ rows: Entry[], make: (entry) => Row, enrich?: (row, entry) => Row }>, key: (cue) => string) => Row[]`（`bank-merge.js`，純函式）：已在 `bank` 的字只用 `enrich` 更新、不重複加入；其餘新字依各 deck 輪流（第 1 個 Atlas、第 1 個 ECDICT、第 2 個 Atlas……）接在 `bank` 之後；某個 deck 用完後，另一個接著排完。
  - `useEcdictVocabulary(enabled)`（`vocabulary-data.js`）：與 `useAtlasVocabulary` 同樣的延遲載入與錯誤處理。
  - `buildStudyBank(records, atlasRows = [], ecdictRows = [])`：ECDICT 列為 `{ id: "vocab-ecdict-" + slug, kind: "error", data: { ...entry, skill: "Vocabulary", source: "ECDICT", deck: "ecdict", vocabNew: true } }`。
  - `vocabularyInTopic(data, "ecdict")` 只選 `deck === "ecdict"`。
  - `ecdictNoticesUrl` 匯出。
  - 文案：`ecdict: ["ECDICT IELTS supplement", "ECDICT 雅思補充"]`、`enableEcdict: ["Include ECDICT IELTS words", "加入 ECDICT 雅思補充字"]`、`ecdictLoading`、`ecdictError`（比照 Atlas 的兩句）、`ecdictSource: ["ECDICT source and notices", "ECDICT 來源及授權"]`；`decks` 加入 `"ecdict"`。

- [ ] **Step 1: Write the failing tests** (`bank-merge.test.mjs`)：
  - 兩個 deck 交錯：`bank=[P]`，Atlas `[a1,a2,a3]`、ECDICT `[e1]` → `[P, a1, e1, a2, a3]`。
  - 只有 Atlas（ECDICT 空陣列）→ 順序與只合併 Atlas 相同。
  - `bank` 已有 `a2` 或 `e1` 的字 → 不重複，`enrich` 有被呼叫。
  - 兩個 deck 有同一個字 → 只出現一次（先到者為準）。
- [ ] **Step 2:** `node --test src/features/vocabulary/bank-merge.test.mjs` → FAIL。
- [ ] **Step 3:** 實作 `bank-merge.js`，`buildStudyBank` 改用它（Atlas 原有的合併行為保留：已存在的字加上 `atlas: true`，缺 `ipa` 時補上）。
- [ ] **Step 4:** → PASS；`npm test` 全過。
- [ ] **Step 5:** 前端接線：Dashboard 與 Vocabulary 依 `prefs.vocabEcdict` 載入 ECDICT 列；單字設定加核取方塊（與 Atlas 同一個「儲存設定」表單，存成 `vocabEcdict`）與「ECDICT 來源及授權」連結；主題選單在開啟時列出 `ecdict`；WordDetails 對 `deck === "ecdict"` 顯示 ECDICT 來源連結；載入中與錯誤訊息比照 Atlas。
- [ ] **Step 6:** `npx vite build` 成功；`npm test`、`python -m unittest discover -s tests` 全過。
- [ ] **Step 7:** Commit。
