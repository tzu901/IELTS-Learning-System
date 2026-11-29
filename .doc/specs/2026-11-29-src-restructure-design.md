# 整理 system：舊版模組搬進 src（2026-11-29）

## 為什麼

使用者要求依 React 官方〈File Structure〉（https://zh-hant.legacy.reactjs.org/docs/faq-structure.html）整理專案。那一頁的重點：依功能（或路由）分資料夾，巢狀不超過三、四層，常一起改的檔案放在一起（colocation）。

`src/` 已經依功能分好。唯一不符合的是 `web/`：13 個舊版 JS／CSS 模組和一個音檔放在 `src/` 外面，卻被 `src/`、`tests/`、`scripts/` 從外部 import。`web/` 同時也是 Python 伺服器的靜態根目錄與建置輸出位置，原始碼和產出混在一起。

## 目標

- `web/` 只留建置產出：`web/build/` 與 vite 外掛複製出來的 `web/index.html`。
- 每個模組放到使用它的功能旁邊；全部用 `git mv`，保留歷史。
- 行為完全不變：所有測試、建置、每個頁面都和搬移前一樣。

## 非目標與反目標

- 不改任何模組的內容（只改 import 路徑），不重新命名匯出、不重寫舊版頁面。
- 不改 `study_server.py` 的靜態根目錄（仍是 `web/`）。
- 不改 `.doc/` 裡的歷史紀錄（DESIGN.md 各輪紀錄、其他 session 的 spec／plan）；只更新 README 的現行目錄表。
- 反目標：使用者正在用的 8765 站在搬移期間或之後壞掉；聽力範例音檔、寫作／口說頁載不起來。

## 方案

| 方案 | 取捨 | 結果 |
| --- | --- | --- |
| 依功能就近放（下表） | 符合 colocation；巢狀最多三層（`src/legacy/audio/`） | 採用 |
| 整個 `web/` 原封不動搬成 `src/legacy-web/` | 最省事，但 `model.mjs`、單字庫等共用模組仍躲在「舊版」資料夾裡 | 不採用 |
| 依檔案類型分（`src/copy/`、`src/models/`） | 與現有依功能分的 `src/` 不一致 | 不採用 |

## 搬移對照

| 原位置 | 新位置 | 理由 |
| --- | --- | --- |
| `web/model.mjs` | `src/shared/model.mjs` | 學習模型，十幾個功能共用 |
| `web/desk-en.js`、`web/desk-zh.js` | `src/shared/` | 管理頁（模考、錯題本、設定）共用文案，`StudyManagementPage` 與 `Scores` 都用 |
| `web/mock.js` | `src/features/scores/mock.js` | 只有 `Scores.jsx` 使用 |
| `web/vocabulary-bank.js` | `src/features/vocabulary/vocabulary-bank.js` | 起始單字，單字功能與 `scripts/build-atlas-vocabulary.mjs` 使用 |
| `web/practice.js`、`practice-en.js`、`practice-zh.js`、`practice.css` | `src/legacy/` | 由 `LegacyPractice.jsx` 動態載入的舊版聽力／教材頁 |
| `web/studio.js`、`studio-en.js`、`studio-zh.js`、`programmes.js` | `src/legacy/` | 由 `LegacyPractice.jsx` 動態載入的舊版寫作／口說／PhD 頁 |
| `web/audio/spring-survey.wav` | `src/legacy/audio/spring-survey.wav` | `practice.js` 以 `new URL('./audio/…', import.meta.url)` 引用 |

`practice-en.js`／`practice-zh.js` 也被 `reading-bank/Results.jsx` 與 `scores/CambridgeMock.jsx` 引用；它們改從 `src/legacy/` 匯入（主要使用者仍是 `practice.js`，所以跟它放一起）。

**另一個決定（我的判斷）：** `web/index.html` 是每次建置由 vite 外掛從 `web/build/index.html` 複製的產物，內容含雜湊檔名、每次建置都會變。把它加進 `.gitignore` 並從版本控制移除（檔案本身留在磁碟上，伺服器照常使用），和 `web/build/` 一致。

## 驗證

`npm test`、`python -m unittest discover -s tests`、`npx vite build`（不用 `npm run build`，它會重產其他工作依賴的資料），以及在隔離的 8801 測試站逐頁點過：總覽、練習、單字、模考、錯題本、教材、PhD、設定、閱讀、聽力（含範例音檔載入）、寫作、口說。
