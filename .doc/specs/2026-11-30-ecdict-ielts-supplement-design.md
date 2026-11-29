# 單字庫：加入 ECDICT 雅思補充字（2026-11-30）

## 為什麼

使用者覺得單字庫太少。查證後，原因是 Atlas 詞表（3,610 字）沒有開啟；已在 2026-11-30 依使用者同意開啟，單字庫總數從 24 變為 3,618。使用者另外要求「上網補充」，並選擇「開 Atlas 加 ECDICT」。

使用者提供的 Ronchy2000/ZYZ-IELTS-Reading-Pdf2Html 沒有授權條款，也沒有詞表；它推薦的題庫就是本系統已內建的 Atlas，所以不採用。

## 來源（已查證）

- skywind3000/ECDICT，MIT 授權（Copyright (c) 2025 Linwei）。
- `ecdict.csv` 固定在 commit `9c46923fb81a2eb6c264a3a1689562ea7bc56b6a`（2026-10-20，最後一次修改此檔），66,009,548 bytes，SHA-256 `d1ecbdf9ee2b920afb6f430ca6b6bb9f559588cf0dff86e04bd255f9390843cc`。
- 欄位：`word, phonetic, translation（簡體中文）, tag（含 ielts）, oxford, collins, bnc, frq`。沒有例句。

## 數量（2026-11-30 實際統計）

| 條件 | 字數 |
| --- | --- |
| ECDICT 標為 `ielts` | 5,040 |
| 其中不在 Atlas 與入門字 | 2,942 |
| 去掉大寫開頭（專有名詞，如 Africa、April） | 2,878 |
| 再去掉牛津 3000 核心字與當代語料庫前 2,000 名（如 in、say、school） | **2,034** |

## 目標

- 新增「ECDICT 雅思補充」詞表，約 2,034 字，有繁中意思、音標與估計等級，用法與 Atlas 詞表相同（單字頁、今天的單字、等級篩選、主題篩選）。
- 新字輪流出題：Atlas 與 ECDICT 的新字交錯，不讓補充字排在 3,610 個 Atlas 字之後。

## 非目標與反目標

- 不加入專有名詞、牛津 3000 核心字、極高頻基礎字（使用者目標 7.5–8.0，這些字多半已會）。
- 不自己造例句；沒有例句的字，「選中文」那步不顯示例句，「拼字」那步不顯示挖空句（目前程式已支援）。
- 反目標：66 MB 原始檔進版本庫；中文意思出現簡體字或「[计]」「[医]」「[网络]」這類領域標記；某個意思長到選項塞不下。

## 方案

| 方案 | 取捨 | 結果 |
| --- | --- | --- |
| 建置時轉換：新增 `scripts/build-ecdict-vocabulary.mjs`，讀 `upstream/ecdict/ecdict.csv`，輸出 `src/generated/ecdict-vocabulary.json` 與授權說明 | 與 Atlas 詞表同一套做法；原始檔不進 git；轉換邏輯可在 Node 測試 | 採用 |
| 併入 Atlas 詞表（同一個 JSON、同一個開關） | 少一個開關，但來源和授權混在一起，品質不好時無法單獨關掉 | 不採用 |
| 瀏覽器執行時讀 CSV | 每次載入 66 MB | 不採用 |

## 設計

**原始檔位置**：`upstream/ecdict/ecdict.csv`（`/upstream/` 已在 `.gitignore`）。建置腳本檢查 SHA-256；檔案不存在或雜湊不符時，停止並印出下載指令。README 加上下載步驟。

**篩選**：`tag` 含 `ielts`；不在 Atlas 與入門字（以 `vocabularyKey` 比對）；首字母小寫；`oxford` 不是 `1`；`frq` 為 0 或 ≥ 2,000。

**中文意思**：opencc-js `cn → twp`（與 Atlas 相同）。去掉以 `[` 開頭的領域行（`[计]`、`[医]`、`[网络]` 等）；每個詞性行保留詞性標記，行內的「, 」改成「；」；最多保留 3 個詞性行、每行最多 4 個意思；各行以「；」相接，例如 `n. 文件夾；折紙機；折疊式書本；卷宗`。

**音標**：與 Atlas 相同的正規化（`ә→ə`、`'→ˈ`、`:→ː`、`є→ɛ`），另把開頭或音節前的 `.`／`,` 換成 `ˌ`；沒有音標的 235 字不輸出 `ipa`。

**等級**：沿用 `wordLevel`，但改用完整 ECDICT 的 `frq`／`bnc` 排名。

**詞表與開關**：新 deck `ecdict`；單字頁設定新增「加入 ECDICT 雅思補充字」核取方塊（偏好 `vocabEcdict`），主題選單新增「ECDICT 雅思補充」。延遲載入方式與 Atlas 相同（啟用才 fetch）。實作完成後依使用者要求替他開啟。

**出題順序**：`buildStudyBank` 把 Atlas 與 ECDICT 的新字一個一個交錯接在入門字與個人字之後；已複習過的字不受影響。

**授權說明**：`src/generated/ecdict-vocabulary-notices.txt`，含來源網址、commit、改寫方式（篩選、繁體轉換、格式整理）與 MIT 全文；單字頁設定旁加「ECDICT 來源及授權」連結。

## 交給實作者決定

- 轉換函式拆成可測試的純函式（例如 `scripts/ecdict-convert.mjs`），測試放在 `tests/`。
- 新文案放在 `vocabulary-copy.js`。
