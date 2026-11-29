# 舊版模組搬進 src Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `web/` 只留建置產出；13 個舊版模組與範例音檔依功能搬進 `src/`，行為不變。

**Architecture:** 純搬移加改 import 路徑。全部用 `git mv` 保留歷史。不改任何模組內容。

**Tech Stack:** React 19、Vite 8、`node --test`、Python `unittest`。

**Spec:** `.doc/specs/2026-11-29-src-restructure-design.md`

## Global Constraints

- 專案根目錄 `D:\Learning\IELTS\system`，分支 `restructure-src`。只 commit 自己改的檔案；不要 stash、reset、切換分支，也不要改 git config。commit 用 `git -c user.name="user" -c user.email="c2221a5335@gmail.com" commit …`，訊息最後一行 `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`。
- 只改 import／引用路徑，不改模組內容、不重新命名匯出。
- 建置用 `npx vite build`，不要用 `npm run build`。不要啟動或關閉任何伺服器（8765 是使用者正在用的站）。
- `.doc/` 的歷史紀錄不改；只改 README 的「React source layout」表格。

## Review Focus

1. `practice.js` 的 `new URL('./audio/spring-survey.wav', import.meta.url)`：搬移後建置產物仍要帶出音檔（`web/build/assets/spring-survey-*.wav`）。→ Task 1 Step 4。
2. `LegacyPractice.jsx` 的兩個動態 `import()`：建置後仍要產生 practice／studio 兩個 chunk。→ Task 1 Step 4。
3. Node 測試直接 import 搬移後的 `src/legacy/practice.js`、`studio.js`：相對路徑（含 `studio.js` → `../shared/study-store.js`）要在 Node 也能解析。→ Task 1 Step 3。
4. `tests/contrast.test.mjs` 已遞迴掃 `src/**/*.css`：`practice.css` 搬進 `src/legacy/` 後，刪掉額外 push 的那一行，避免同一檔檢查兩次。→ Task 1 Step 2。
5. 沒有任何檔案仍引用 `web/` 下被搬走的模組。→ Task 1 Step 3 的 grep。

---

### Task 1: 搬移模組並更新所有引用

**Files:**
- Move（`git mv`）:
  - `web/model.mjs` → `src/shared/model.mjs`
  - `web/desk-en.js` → `src/shared/desk-en.js`；`web/desk-zh.js` → `src/shared/desk-zh.js`
  - `web/mock.js` → `src/features/scores/mock.js`
  - `web/vocabulary-bank.js` → `src/features/vocabulary/vocabulary-bank.js`
  - `web/practice.js`、`web/practice-en.js`、`web/practice-zh.js`、`web/practice.css`、`web/studio.js`、`web/studio-en.js`、`web/studio-zh.js`、`web/programmes.js` → `src/legacy/`（檔名不變）
  - `web/audio/spring-survey.wav` → `src/legacy/audio/spring-survey.wav`
- Modify（只改路徑）:

| 檔案 | 原路徑 → 新路徑 |
| --- | --- |
| `src/app/App.jsx` | `../../web/model.mjs` → `../shared/model.mjs` |
| `src/features/overview/Dashboard.jsx` | `../../../web/model.mjs` → `../../shared/model.mjs` |
| `src/features/reading-bank/Results.jsx` | model → `../../shared/model.mjs`；`../../../web/practice-en.js` → `../../legacy/practice-en.js`；practice-zh 同理 |
| `src/features/reading-bank/attempt.js` | model → `../../shared/model.mjs` |
| `src/features/review/Review.jsx` | model → `../../shared/model.mjs` |
| `src/features/scores/CambridgeMock.jsx` | model → `../../shared/model.mjs`；practice-en／zh → `../../legacy/…` |
| `src/features/scores/Scores.jsx` | desk-en／zh → `../../shared/desk-en.js`／`desk-zh.js`；model → `../../shared/model.mjs`；`../../../web/mock.js` → `./mock.js` |
| `src/features/vocabulary/Vocabulary.jsx`、`WordDialog.jsx`、`spelling.js`、`vocabulary-data.js` | model → `../../shared/model.mjs`；`vocabulary-data.js` 的 `../../../web/vocabulary-bank.js` → `./vocabulary-bank.js` |
| `src/legacy/LegacyPractice.jsx` | `../../web/practice.css` → `./practice.css`；動態 `../../web/practice.js` → `./practice.js`、`../../web/studio.js` → `./studio.js` |
| `src/shared/components/StudyManagementPage.jsx` | desk-en／zh → `../desk-en.js`／`../desk-zh.js`；model → `../model.mjs` |
| `src/shared/study-store.js` | `../../web/model.mjs` → `./model.mjs` |
| `src/features/scores/mock.js`（搬移後） | `./model.mjs` → `../../shared/model.mjs` |
| `src/legacy/practice.js`（搬移後） | `./model.mjs` → `../shared/model.mjs`（`./practice-en.js`、`./practice-zh.js`、`./audio/…` 不變） |
| `src/legacy/studio.js`（搬移後） | `../src/shared/study-store.js` → `../shared/study-store.js` |
| `scripts/build-atlas-vocabulary.mjs` | `../web/model.mjs` → `../src/shared/model.mjs`；`../web/vocabulary-bank.js` → `../src/features/vocabulary/vocabulary-bank.js` |
| `tests/model.test.mjs` | `../web/model.mjs` → `../src/shared/model.mjs`；`../web/practice.js` → `../src/legacy/practice.js`；`../web/practice-en.js` → `../src/legacy/practice-en.js` |
| `tests/studio.test.mjs` | `../web/studio.js` → `../src/legacy/studio.js` |
| `tests/vocabulary.test.mjs` | `../web/model.mjs` → `../src/shared/model.mjs` |
| `tests/contrast.test.mjs` | 刪掉 `stylesheets.push(… "../web/practice.css" …)` 那一行（遞迴掃描已涵蓋） |
| `.gitignore` | 加一行 `/web/index.html`；執行 `git rm --cached web/index.html`（磁碟上的檔案保留） |
| `README.md` | 「React source layout」表格：`src/shared/` 一列加上學習模型（`model.mjs`）與管理頁文案；`src/legacy/` 一列改成「React adapter plus the legacy listening, materials, writing, speaking and PhD pages it loads, with their copy, styles and sample audio」；表格下方說明 `web/` 只放建置產出（`web/build/` 與複製出的 `web/index.html`），由 Python 伺服器提供 |

- [ ] **Step 1:** 依上表執行所有 `git mv`。
- [ ] **Step 2:** 依上表改所有路徑、`.gitignore`、`git rm --cached web/index.html`、README。
- [ ] **Step 3:** `git grep -nE "web/(desk|mock|model|practice|programmes|studio|vocabulary-bank|audio)|\.\./web/|\.\./src/shared/study-store" -- ':!.doc'` 應該沒有任何程式碼結果（README 若提到 `web/build/` 屬正常）；`ls web` 只剩 `build` 與 `index.html`。`npm test` 與 `python -m unittest discover -s tests` 全部通過（基準：`npm test` 70/70）。
- [ ] **Step 4:** `npx vite build` 成功，且 `web/build/assets/` 裡有 `spring-survey-*.wav`、`practice-*.js`、`studio-*.js`。
- [ ] **Step 5:** Commit（訊息例：`refactor: move legacy web modules into src by feature`）。
