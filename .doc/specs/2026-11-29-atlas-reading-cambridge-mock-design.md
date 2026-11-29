# Atlas 閱讀題庫原生化、套題模式、劍橋模考範本（2026-11-29）

## 為什麼

使用者想把 gtiipoi 網站那種「題庫＋練習」的做法搬進 Study Desk，並把 vaakian 那種劍橋模考預先建好。gtiipoi 是 IELTS Atlas 0.6.2 的轉貼，本系統已內建較新的 Atlas 0.6.3.2（`upstream/atlas`，commit 3510cc6）。vaakian 是未經授權的劍橋雅思 4–16 掃描檔與音檔，不匯入任何內容。調查細節見 `REPOSITORY_COMPARISON.md`。

目前 Atlas 只能外連（port 8766，另一個 origin），作答紀錄進不了模考、錯題本、每日計畫和學習時數。

## 目標

1. 閱讀頁直接使用 Atlas 的 239 篇題庫：瀏覽、篩選、單篇限時練習、隨機一篇、交卷判分、繁中解析、錯題進錯題本、選字進單字庫、紀錄進學習時數。
2. 套題：P1＋P2＋P3，60 分鐘、40 題，估算 Band，標示「非官方」。
3. 劍橋模考範本：選冊數與 Test，聽力和閱讀各 40 格答案卡加計時，掛使用者自己的音檔與 PDF；答案由使用者從自己的書輸入一次並存在本機，之後自動判分。

## 非目標與反目標

- 不下載、不內建任何劍橋書本、音檔、答案或逐字稿。
- 不搬 Atlas 的成就、主題、備份、文章 SM-2 排程、劃線筆記。
- 題庫內容不得出現在任何公開發布的東西裡：產生的檔案只放在已列入 `.gitignore` 的 `src/generated/` 與 `web/build/`。
- 不改單字、總覽、`tokens.css`、`shell.css`、`web/model.mjs`（另一個 session 正在改）。

## 方案

| 方案 | 取捨 | 結果 |
| --- | --- | --- |
| React 新功能＋建置時轉換 | 和單字庫同一套做法；轉換後的資料可在 Node 測試 | 採用 |
| 擴充 `web/practice.js` | 舊的 innerHTML 頁面，已 504 行 | 不採用 |
| iframe 嵌入 Atlas | 最省事，但跨 origin，紀錄仍進不來 | 不採用 |

## 設計

**轉換（`scripts/build-atlas-reading.mjs`）**
- 以 `node:vm` 執行釘住 commit 的 `reading-exams/*.js` 與 `reading-explanations/*.js`，只提供 `register` shim。
- 用 parse5（devDependency）解析 HTML，白名單清理：移除 script、style、表單元素、事件屬性、id、class、style 屬性；移除文章中的拖放區。
- 每題推導答案卡：radio／select／拖放選項→選擇題；文字輸入→填空；勾選群組→複選（不分順序）。題號用 `questionDisplayMap`。
- 填空的答案：「/」與「,」視為可接受的替代答案，但數字中的千分位逗號保留；括號內是可省略的字。
- 解析（逐段翻譯、逐題說明）與中文標題用 opencc 轉繁體台灣用語。
- 輸出 `src/generated/atlas-reading/index.json`（目錄）、`<id>.json`（每篇，延遲載入）、`media/`（4 張圖）、`atlas-reading-notices.txt`（來源、commit、Atlas 使用聲明、GPL）。

**閱讀頁（`src/features/reading-bank/`）**
- 頁首「閱讀」下方用膠囊分頁：題庫｜套題｜原創短練習。原創短練習沿用原本的舊頁面。
- 題庫：P1／P2／P3、頻率、題型、狀態（未做／做過）、搜尋；一次列 30 篇，可再載入更多；「隨機一篇」優先挑未做過的。
- 作答：文章在左、題目在右，窄螢幕上下排。每組題目下方直接放該組的作答欄位。單篇倒數 20 分鐘，超時繼續計時並記錄；套題 60 分鐘到時自動交卷。作答草稿存在 sessionStorage，切頁後可回來繼續。
- 交卷：分數、每題的作答與答案、繁中解析、段落翻譯；錯題可選錯因存進錯題本；文章裡選取的字可加入單字庫。
- 紀錄：`attempt`（`bank: "atlas"`、passages、answers、elapsed，以及 first／repeat）；`logStudy("Reading", …)`；錯題寫入 `error`，id 為 `<attemptId>-<qid>`。

**套題**
- 隨機時從 P1、P2 各挑 13 題的篇，P3 挑 14 題的篇，湊滿 40 題；也可以逐篇自選。剛好 40 題才用 `estimateBand` 顯示估計 Band，並標示「Atlas 機經套題，非官方」。

**劍橋模考範本（模考頁）**
- 冊數用數字輸入（不列出書名，避免誤稱某冊存在），Test 1–4。
- 聽力：可選多個本機音檔依序播放，只能播一次，計時 30 分鐘；閱讀：開啟本機 PDF，計時 60 分鐘。答案卡各 40 格。
- 答案：第一次交卷時，若還沒有答案，就請使用者從自己的書輸入 40 個答案，存成 `answer_key` 紀錄（id 為 `cam-<冊>-<test>-<skill>`），可再修改。
- 結果：原始分數與估計 Band，可一鍵填入成績表的原始分數欄；錯題可存進錯題本。

## 留給實作者的判斷

版面細節、文案、檔案拆分、測試切法。
