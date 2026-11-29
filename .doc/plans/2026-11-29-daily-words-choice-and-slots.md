# 今天的單字：選中文＋字母格拼字 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 今天的單字每個字先看英文選中文、再看中文在字母格裡拼英文；單字頁「看中文拼單字」也用字母格。

**Architecture:** 純函式（字母格形狀、填字、選項抽樣）放在 `spelling.js` 與新的 `meaning-choices.js`，用 Node 測試。`SpellingForm` 收到 `answer` 時改畫字母格：一個透明的原生 `<input>` 疊在格子上，格子只負責顯示；它回傳的值已依答案形狀補回空白與連字號，所以呼叫端仍用 `spelledRight(typed, cue)` 比對。

**Tech Stack:** React 19、Vite 8、`node --test`。

**Spec:** `.doc/specs/2026-11-29-daily-words-choice-and-slots-design.md`

## Global Constraints

- 新字和複習字都走「選中文 → 拼字 → 對答案」。
- 意思選對且拼對 → `good`；任一錯 → `again`，這個字在最後再出現一次（每個字最多一次）。每個字每次只存一筆複習。
- 「聽發音拼字」與「例句填空」維持原本的單一輸入框。
- 顏色只用 `tokens.css` 的 token；文案放在 `vocabulary-copy.js` 的 `words`。
- 這個資料夾不是 git repo：沒有 commit 步驟。

## Review Focus

1. 片語與連字號（`take for granted`、`check-up`）：只打字母，空白和連字號自動帶入，比對結果正確。→ Task 1 測試。
2. 打字超過格數、Backspace、Enter 送出：超過的字母不收，Enter 會送出。→ Task 4 瀏覽器檢查。
3. 單字庫太小（少於 4 個不同中文）：有幾個選項就出幾個，不重複、不出現空字串。→ Task 2 測試。
4. 中文意思前後多了空白、或兩個字的意思相同：不能出現兩個看起來一樣的選項。→ Task 2 測試。
5. 選錯意思但拼對：仍記為 `again`，並在對答案畫面說明原因。→ Task 3 瀏覽器檢查。

---

### Task 1: 字母格的純函式

**Files:**
- Modify: `src/features/vocabulary/spelling.js`（新增三個函式；移除 `letterHint`，它的形狀規則併入 `letterSlots`）
- Test: `src/features/vocabulary/spelling.test.mjs`（把 `letterHint` 測試換成下面兩個）

**Interfaces:**
- Produces:
  - `letterSlots(answer: string) => Array<{letter: true, hint: string|null} | {letter: false, char: string}>`：去頭尾空白，連續空白視為一個 `" "`；字母與數字（`\p{L}\p{N}`）是格子，以空白分開的每個字的第一格 `hint` 是該字母，其餘 `null`；其他字元（空白、`-`、`'`、`.`）是固定字元。
  - `slotLetters(text: string) => string`：只留下 `\p{L}\p{N}`。
  - `fillSlots(answer: string, letters: string) => string`：把字母依序放進格子；固定字元只在後面還有已打的字母、或所有格子都填滿時才輸出。

- [ ] **Step 1: Write the failing tests**

```js
const shape = slots => slots.map(s => s.letter ? (s.hint ?? "_") : s.char).join("");
test("letter slots keep symbols fixed and hint each word's first letter", () => {
  assert.equal(shape(letterSlots("mitigate")), "m_______");
  assert.equal(shape(letterSlots(" take  for granted ")), "t___ f__ g______");
  assert.equal(shape(letterSlots("check-up")), "c____-__");
  assert.equal(letterSlots("check-up").filter(s => s.letter).length, 7);
});
test("typed letters are placed into the answer's shape", () => {
  assert.equal(slotLetters("Take-for 2"), "Takefor2");
  assert.equal(fillSlots("take for granted", "takeforgranted"), "take for granted");
  assert.equal(fillSlots("take for granted", "takef"), "take f");
  assert.equal(fillSlots("check-up", "check"), "check");
  assert.equal(fillSlots("etc.", "etc"), "etc.");
  assert.equal(spelledRight(fillSlots("check-up", "checkup"), "check-up"), true);
});
```

- [ ] **Step 2:** `node --test src/features/vocabulary/spelling.test.mjs` → FAIL（`letterSlots` 不存在）。
- [ ] **Step 3:** 實作三個函式，刪除 `letterHint`。
- [ ] **Step 4:** 同一指令 → PASS。

### Task 2: 選項抽樣

**Files:**
- Create: `src/features/vocabulary/meaning-choices.js`
- Test: `src/features/vocabulary/meaning-choices.test.mjs`

**Interfaces:**
- Produces: `meaningChoices(answer: string, pool: string[], random: () => number = Math.random) => string[]`：正解（去空白）加上 `pool` 中最多 3 個去空白後不同、非空、不等於正解的意思，以 Fisher–Yates 洗牌。

- [ ] **Step 1: Write the failing tests**

```js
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
```

- [ ] **Step 2:** `node --test src/features/vocabulary/meaning-choices.test.mjs` → FAIL。
- [ ] **Step 3:** 實作。
- [ ] **Step 4:** → PASS。

### Task 3: 今天的單字改成三步

**Files:**
- Modify: `src/features/vocabulary/Spelling.jsx`（`SpellingForm` 新增 `answer`、`hint` props）
- Modify: `src/features/vocabulary/DailyWords.jsx`
- Modify: `src/features/overview/Dashboard.jsx`（把 `buildStudyBank(...)` 存成 `bank`，傳 `meanings={bank.map(({data}) => data.answer)}`）
- Modify: `src/features/vocabulary/vocabulary-copy.js`、`src/features/vocabulary/vocabulary.css`

**Interfaces:**
- Consumes: Task 1 的 `letterSlots`、`slotLetters`、`fillSlots`；Task 2 的 `meaningChoices`。
- Produces:
  - `SpellingForm({ t, value, onChange, onCheck, label, answer?, hint? })`：有 `answer` 時畫字母格；`value` 與 `onChange` 的值是 `fillSlots(answer, letters)` 的結果；輸入框保留 `data-spelling`，最多收 `letterSlots(answer)` 的格數；`hint` 是給螢幕報讀器的說明（`aria-describedby`）。
  - `DailyWords({ ui, cards, meanings, open, onClose })`：`run.step` 為 `"choose" | "spell" | "checked" | "done"`；進入每個字時用 `meaningChoices(data.answer, meanings)` 算一次 `run.options`，`run.picked` 存選到的字串。
  - 新的 DOM 標記：`[data-daily-choice]`（選項按鈕，選完後正解加 `data-correct="true"`、選錯的加 `data-correct="false"`）、沿用 `[data-daily-spell]`、`[data-daily-next]`。
- 新文案（`words`）：`chooseMeaning: ["Choose the meaning", "選出中文意思"]`、`choiceRight: ["Right meaning", "意思選對了"]`、`choiceWrong: ["Not this one. The meaning is", "選錯了，正確意思是"]`、`choiceMissed: ["The meaning was wrong, so this word comes back once more", "意思選錯了，這個字等一下會再出現"]`。結束畫面：`${unique} words, ${firstTry} right first time.`／`${unique} 個單字，第一次就全對 ${firstTry} 個。`

- [ ] **Step 1:** 實作 `SpellingForm` 的字母格：格子依空白分組（每組 `inline-flex`，整組換行），正在輸入的格子用 `--focus` 底線，空白且有 `hint` 的格子用 `--ink-muted` 顯示首字母；透明輸入框 `position:absolute; inset:0; opacity:0; font-size:16px`；游標位置由 `onSelect` 取得 `selectionStart`。
- [ ] **Step 2:** 改 `DailyWords`：`choose` 步驟顯示英文、音標、例句、聽發音與選項，中文不顯示；選完顯示對錯與正解，焦點移到「開始拼字」。`spell` 步驟移除舊的提示行，改用 `SpellingForm answer={data.cue}`。`check()` 依 Global Constraints 評分。`checked` 步驟在意思選錯時顯示 `choiceMissed`。
- [ ] **Step 3:** `npx vite build` → 成功，沒有錯誤。
- [ ] **Step 4:** 在 8801 測試站用內建瀏覽器走一次：開「今天的單字」→ 看到 4 個選項而看不到中文 → 選一個 → 出現對錯與「開始拼字」→ 拼字步驟看不到英文 → 直接打字填進格子，Backspace 可刪，超過格數不收 → Enter 送出 → 對答案；故意選錯意思但拼對，確認看到 `choiceMissed`，且這筆複習存成 `again`。主控台沒有錯誤。

### Task 4: 單字頁「看中文拼單字」改用字母格

**Files:**
- Modify: `src/features/vocabulary/ReviewCard.jsx`（`prompt()` 的 `hint: letterHint(...)` 改成 `slots: true`；不再畫 `.vocab-hint`；`SpellingForm` 傳 `answer={slots ? expected : undefined}` 和 `hint`）
- Modify: `tests/vocabulary-browser.js`（新增今天的單字檢查：選項數、選完出現 `[data-daily-spell]`、拼字送出後出現 `.vocab-spell-result`）

- [ ] **Step 1:** 實作。
- [ ] **Step 2:** `npm test` → 除了已知的 `stylesheets reference the shared palette`（`shell.css` 的 `#000` 遮罩，另一個對話加的）之外全部通過。
- [ ] **Step 3:** `npx vite build`，在 8801 用內建瀏覽器確認：「看中文拼單字」出現字母格；「聽發音拼字」與「例句填空」仍是單一輸入框；375px 寬度下格子會換行、不造成橫向捲動。
