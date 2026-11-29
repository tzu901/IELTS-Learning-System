# Study Desk 設計規格

日期：2026-11-28　範圍：視覺 token、深色模式、字體（方案 A），以及之後的動態與文案規則

> **2026-11-29 更新：** 第 1–17 節是各輪的實作紀錄。現行外框、配色、字型與總覽以第 18 節為準，單字程度、拼字、每日單字與發音以第 19 節為準，色值以 `src/styles/tokens.css` 為準。現行 React 目錄見 [README](../README.md)。

## 1. 目的

Study Desk 是一個人使用的本機 IELTS 學習工具，一天會開很多次。它的介面要做到三件事：看得清楚、晚上能用、以後改風格不必逐檔修改。

目前五個使用中的 CSS 檔寫死了 103 種顏色，大多是只差一點的綠色。這造成三個問題：

1. 輸入框和按鈕邊框的對比只有 1.72–1.74:1。
2. 沒有深色模式。
3. 想調整配色時，要改的地方散落在五個檔案。

另外，宣告的 Instrument Sans 與 Baskervville 從未載入，畫面實際顯示的是 Segoe UI、Georgia 和微軟正黑體。

## 2. 目標、非目標、反目標

**目標**

- 所有顏色都由一個檔案裡的語意 token 定義，各個元件只引用 token。
- 文字對比 ≥ 4.5:1；控制項邊框、資料長條、焦點框 ≥ 3:1。淺色與深色都要達標。
- 深色模式跟隨系統設定。
- 宣告的字型實際載入，字重收斂成五級。
- 淺色模式的外觀和現在幾乎相同。

**非目標**

- 這次不換視覺方向（方案 B）。
- 這次不把舊頁面改寫成 React。
- 這次不做 Band 尺規元件和動畫（列在第 11 節，之後再做）。

**反目標**

- 改完之後，淺色模式看起來像換了一個 app。
- 為了套用 token 新增一層抽象或框架。
- 深色模式裡出現白色面板閃一下，或殘留沒有改到的淺色區塊。

## 3. 限制

- **技術架構：** React 19、Vite 8、Tailwind 4，加上 innerHTML 渲染的舊頁面（閱讀、聽力、寫作、口說、教材書架、PhD）。token 必須用 CSS 自訂屬性，兩種頁面才都能使用。
- **本機離線：** 字型要打包進 build，不從 CDN 載入。
- **語言：** 介面有英文、繁中、雙語三種模式。中文字型使用系統的微軟正黑體。
- **範圍：** 顏色只出現在 CSS 裡，JS 和 JSX 沒有寫死顏色，所以這次只改 CSS 和 `index.html`。

## 4. 方案

| 方案 | 內容 | 結果 |
| --- | --- | --- |
| A：照現在的顏色收斂成 token | 103 種顏色歸併到語意 token，加上深色模式和字型自架，外觀幾乎不變 | **採用** |
| B：token 化時一起換視覺方向 | 新配色、新字體、Band 尺規，需要先做 2–3 個 mockup | 延後。A 完成之後，換方向只需要改 `tokens.css` |
| C：全部改成 Tailwind utility | 把元件 CSS 改寫成 class | 不採用。innerHTML 舊頁面套不上 utility class |

**與先前說明的差異：** 先前我說會拆成「約 15 個基礎色值 ＋ 約 22 個語意 token」兩層。實際盤點後：

- 語意 token 約 45 個，其中側欄 9 個、hero 區塊 7 個。
- 淺色加深色共用到約 60 種顏色，這些顏色並不構成一套可以重複使用的色階。

如果再加一層基礎色，只是多一次轉手，所以改成**單層語意 token**，淺色和深色寫在同一個檔案裡。以後換方向時，要改的仍然只有這一個檔案。

## 5. Token 架構

- **新檔案：** `src/tokens.css`，在 `src/design.css` 第一行（`@import "tailwindcss"` 之前）引入。
- **結構：** `:root` 放淺色值，`:root[data-theme="dark"]` 放深色值。
- **命名：** 依用途命名（`--surface`、`--ink-muted`），不依顏色命名（`--green-2`）。
- **刪除：** 不再使用的別名 `--paper`、`--card`、`--green`；`--deep` 只有 `practice.css` 用一次，改成 `--rail`。`management.css` 的 `--management-edge`、`--management-sage`、`--management-ink` 也刪掉，改用全域 token。
- **Tailwind：** `@theme` 只保留字型設定。顏色不放進 `@theme`，因為 JSX 沒有用到 Tailwind 的顏色 class。

## 6. 顏色 token

目前配色以 `src/tokens.css` 為準（見第 15 節）。下列表格記錄初版配色。

對比值是算出來的（WCAG 相對亮度公式），不是目測估計。

### 6.1 面板與底色

| Token | 用途 | 淺色 | 深色 | 取代的舊值 |
| --- | --- | --- | --- | --- |
| `--bg` | 頁面底色 | #f5f5ed | #101c19 | #f5f5ed |
| `--surface` | 卡片、輸入框、工具列 | #fffefa | #182724 | #fffefa #fffdf8 #fffef5 #fbfbf6 |
| `--surface-hover` | 可點擊卡片的 hover 狀態 | #fafcf3 | #1d2e2a | #fafcf3 |
| `--surface-tint` | 淡綠區塊、chip、今天這一列 | #e8eee1 | #20332e | #e8eee1 #eef5e9 #edf2e8 #eaf1e5 #f3f7ee #e5efde #edf4e6 #e9eed9 |
| `--track` | 進度條和分數條的底 | #dfe8db | #2a3d38 | #dfe8db #dfe8dc |

### 6.2 文字

| Token | 用途 | 淺色 | 深色 | 對比（淺／深） | 取代的舊值 |
| --- | --- | --- | --- | --- | --- |
| `--ink` | 主要文字 | #182d28 | #e7eee6 | 13.27 on bg／14.78 on bg | #182d28 #263e30 |
| `--ink-muted` | 次要文字 | #53685f | #9fb3a8 | 5.05 on tint／6.03 on tint | #53685f #536b62 #59695e #4c6156 #40584a #4b6256 |
| `--ink-accent` | 區塊標題、chip 文字 | #244d42 | #cfe3d6 | 8.01 on tint／9.92 on tint | #21493e #244d42 #2c5045 #2f5d49 #24523e |
| `--link` | 連結 | #225b48 | #7fc4a6 | 7.21 on bg／7.64 on surface | #225b48 |

### 6.3 強調色

| Token | 用途 | 淺色 | 深色 | 對比（淺／深） | 取代的舊值 |
| --- | --- | --- | --- | --- | --- |
| `--accent` | 主按鈕、選取狀態 | #27634f | #7fc4a6 | — | #27634f |
| `--accent-hover` | 主按鈕 hover | #1d503f | #9ad3ba | — | #1d503f |
| `--on-accent` | 主按鈕上的文字 | #ffffff | #10201b | 7.04／8.32 | white |
| `--highlight` | 萊姆色行動鈕、`mark` 標示 | #dbedac | #dbedac | — | #dbedac #e3ebaa |
| `--highlight-hover` | 萊姆色鈕 hover | #e8f3c7 | #e8f3c7 | — | #e8f3c7 |
| `--on-highlight` | 萊姆色上的文字 | #203d32 | #203d32 | 9.42 | #203d32 #203b2d |

### 6.4 線條

| Token | 用途 | 淺色 | 深色 | 對比（淺／深） | 取代的舊值 |
| --- | --- | --- | --- | --- | --- |
| `--line` | 分隔線、面板邊框（裝飾用） | #d8e1d6 | #2a3d38 | — | #d8e1d6 #dbe5db #d7e2d5 #dfe5da #cbd9c7 #c9daca |
| `--line-control` | 輸入框、按鈕、計畫勾選圈的邊框 | #7a9083 | #6b8a7c | 3.12 on bg／4.10 on surface | #b7c8bb #b8c9bc #b8c8bd #a5b9ad |
| `--rule` | 引文左線、可點卡片 hover 邊框（裝飾用） | #9bafa0 | #3e5750 | — | #8fb69d #a0b4a8 #9bafa0 #8cac94 |

### 6.5 資料與狀態

| Token | 用途 | 淺色 | 深色 | 對比（淺／深） | 取代的舊值 |
| --- | --- | --- | --- | --- | --- |
| `--data` | 分數長條 | #4c7b66 | #6fae93 | 3.86／4.47 on track | #589078 #598776 #4c7b66 #4b876e |
| `--target` | 目標刻度線 | #8d5b35 | #d6a46a | 4.54／5.14 on track | #916c3a #8d5b35 |
| `--focus` | 鍵盤焦點框 | #478679 | #7fc4a6 | 3.87 on bg／8.61 on bg | #478679 |
| `--success-bg` | 成功通知底色 | #eaf3e8 | #1f3a30 | — | #eaf3e8 |
| `--success-ink` | 成功通知文字 | #22543f | #bfe0cd | 7.68／8.65 | #22543f |
| `--danger-bg` | 錯誤通知底色 | #fff2e9 | #2b1b16 | — | #fff2e9 |
| `--danger-ink` | 錯誤文字 | #743c29 | #f2a58e | 7.90／8.30 | #743c29 #903e2e |
| `--danger-line` | 錯誤通知邊框 | #e3c5b7 | #5a3a30 | — | #e3c5b7 |
| `--caution-bg` | 還原確認框底色 | #f8f2e7 | #2a2418 | — | #f8f2e7 |
| `--caution-line` | 還原確認框邊框 | #ded3bd | #5c4f35 | — | #ded3bd |

### 6.6 側欄

| Token | 淺色 | 深色 | 對比（淺／深） | 取代的舊值 |
| --- | --- | --- | --- | --- |
| `--rail` | #142925 | #0b1513 | — | #142925 |
| `--rail-ink` | #d4e1d8 | #d4e1d8 | 11.33／13.76 | #d4e1d8 #edf3e7 |
| `--rail-ink-muted` | #c0cfc1 | #c0cfc1 | 9.42／11.44 | #c0cfc1 #c1d0c4 |
| `--rail-ink-active` | #f2f7e8 | #f2f7e8 | 8.61／11.59 on active | #f2f7e8 |
| `--rail-hover` | #234137 | #13221f | — | #234137 |
| `--rail-active` | #2b4d3f | #1d3830 | — | #2b4d3f |
| `--rail-active-line` | #496f5a | #3a5d4c | — | #496f5a |
| `--rail-line` | #385148 | #22362f | — | #385148 |
| `--ok` | #accc8f | #accc8f | — | #accc8f |

### 6.7 Hero 區塊與單字卡

單字卡使用這一組 token。總覽的模考與下一科練習改用一般面板，四科入口放在面板下方。

| Token | 淺色 | 深色 | 對比（淺／深） | 取代的舊值 |
| --- | --- | --- | --- | --- |
| `--hero` | #1d3c31 | #16332b | — | #1d3c31 #173f39 |
| `--hero-glow` | #437457 | #2f5a46 | — | #437457 |
| `--hero-ink` | #fffef5 | #f2f7ec | 11.90／12.51 | #fffef5 #fbfbf3 #eef8ea |
| `--hero-ink-muted` | #e0ede1 | #e0ede1 | 9.97／11.26 | #e0ede1 #d7e4d9 #e4ece2 |
| `--hero-control` | #28544b | #234a41 | 8.43／9.07 with hero-ink | #28544b #345a48 |
| `--hero-control-line` | #698b7d | #5c7e70 | — | #698b7d #6f907b |
| `--hero-control-hover` | #356357 | #2c5a4e | — | #356357 |

### 6.8 效果

| Token | 淺色 | 深色 | 取代的舊值 |
| --- | --- | --- | --- |
| `--overlay` | rgb(18 41 37 / .41) | rgb(0 0 0 / .6) | #12292568 #162b25a5 |
| `--shadow` | rgb(32 63 55 / .25) | rgb(0 0 0 / .5) | #203f3740 #0c271935 |

- hero 的同心圓和 goal-sheet 的半透明邊框（#def0be30、#def0be12、#def0be0c、#def0be0a、#d5eec36b、#f1f4d674）改寫成 `color-mix(in srgb, var(--highlight) N%, transparent)`。
- **直接刪除：** `web/practice.css` 裡的 #f0f4fa、#ccd8e8、#4b72a6。這三個藍色和 `legacy.css` 的綠色規則互相衝突，是全站唯一的藍色。

## 7. 深色模式規則

- 初次開啟使用淺色。右上角的月亮／太陽按鈕切換主題，瀏覽器會記住上次選擇。
- 依主題設定 `color-scheme` 和 `theme-color`，同步原生控制項與支援的瀏覽器工具列。
- 側欄和頁面同底色，以一條細線分隔；單字卡是淺色卡面（第 15 節）。

## 8. 字體

**字型套件**

- 安裝 `@fontsource-variable/instrument-sans` 和 `@fontsource-variable/baskervville`（npm 上都是 5.3.0 版）。在 `src/main.jsx` 引入，並和既有的 woff2 一起打包。
- 字型堆疊：
  - `--font-sans: "Instrument Sans Variable", "Segoe UI", "Microsoft JhengHei", system-ui, sans-serif`
  - `--font-display: "Baskervville Variable", Georgia, "Microsoft JhengHei", serif`

**字重收斂**

CSS 目前用到 16 種字重（500、570、575、600、615、620、625、630、635、650、670、675、680、700、720、750）。收斂成五級：

| 級 | 用途 | 收斂來源 |
| --- | --- | --- |
| 400 | 內文 | — |
| 500 | display 字體 | 500 |
| 600 | 標籤、導覽 | 570–635 |
| 650 | 標題 | 650–680 |
| 700 | 強調 | 700–750 |

**其他調整**

- **最小字級：** 品牌副標 `.67rem` 和手機導覽列標籤 `.71rem` 都提高到 `.75rem`。
- **中文字距：** `:lang(zh-TW)` 的 `.ui-heading`、`.hero-copy h2`、舊頁面的 h1，letter-spacing 改成 0。
- **中文標題：** 繼續用微軟正黑體（無襯線）。英文襯線、中文無襯線的落差保留；要不要子集化 Noto Serif TC，留到方案 B 再決定。

## 9. 圓角

| Token | 值 | 取代 |
| --- | --- | --- |
| `--radius-panel` | 16px | 現有的 `--radius` |
| `--radius-control` | 8px | 現有的 8px 和 9px |
| `--radius-pill` | 999px | 現有的 99px、100px、999px |

hero（19px）、單字卡（1.3rem）、對話框維持現值，不另設 token。

## 10. 文案規則

1. **h1 下最多一句說明。** 如果 h1 已經說清楚，就不寫。
2. **介面上不放免責和背景說明。** 資料的來源記錄在欄位裡，不寫成段落。
3. **估計值只加一個「估」字。** 例如由原始分數換算的 band。
4. **錯誤訊息一句話。** 說明發生了什麼、要怎麼處理，不道歉。
5. **資料照實顯示。** 防禦性寫作的原則只適用在文案。分數和目標的差距要直接顯示，不能淡化，因為那就是診斷的用途。

## 11. 之後的視覺與動態規則（V1–V4）

這一節不在這次的範圍內，先記下規則，之後實作時照做。

- **Band 尺規（V1）：** 一個 `BandRuler` 元件取代 `design.css` 的 `.skill-track` 和 `management.css` 的 `.management-band-track`（這兩個是重複的實作）。
  - 刻度：0–9，每 0.5 一格。
  - 目前分數用 `--data`，目標用 `--target`。
  - 兩者的差距區段以 `--surface-tint` 標出。
- **goal-sheet 疊紙卡（V2）：** 由 Band 尺規取代。
- **GSAP（V3、V4）：** 改用 `@gsap/react`（2.1.2）的 `useGSAP({ scope })`。只做三個時刻，系統設定為減少動態時一律不動：

  | 時刻 | 時長 | 頻率 |
  | --- | --- | --- |
  | 尺規從 0 長到目前分數（stagger .06s） | 0.6s | 每次進入總覽一次 |
  | 單字卡翻面 | ≤ 0.2s | 高頻 |
  | 當天計畫全部完成時，用 DrawSVG 畫出勾選記號 | 0.5s | 一天一次 |

  換頁淡入維持現在的 0.24s。不做 ScrollTrigger 和逐字 SplitText。

## 12. 驗收標準

1. 執行 `grep -oE '#[0-9a-fA-F]{3,8}\b' src/design.css src/legacy.css src/management.css src/vocabulary.css web/practice.css` 沒有任何輸出，所有顏色都只存在於 `src/tokens.css`。
2. 第 6 節表格中所有標了對比的組合都達標，用一支 node 腳本從 `tokens.css` 讀值重算，同時檢查淺色和深色。
3. 淺色模式的 12 個路由（overview、practice、vocabulary、scores、review、library、phd、settings、reading、listening、writing、speaking）改前改後的截圖，只有三處差別：控制項邊框變深、閱讀頁的藍色消失、字型變成真正的 Instrument Sans 和 Baskervville。
4. 深色模式的同樣 12 個路由沒有殘留淺色面板，原生控制項也是深色。單字練習、寫作計時、口說錄音的介面要實際操作過。
5. 在 375px 寬度下沒有水平捲軸。
6. `npm test`、`python -m unittest discover -s tests`、`npm run build` 都通過。
7. 頁面載入後，`[...document.fonts]` 裡有 Instrument Sans Variable 和 Baskervville Variable，且狀態是 loaded。

## 13. 實作步驟

| ID | 步驟 | 檔案 |
| --- | --- | --- |
| T1 | 建立 `tokens.css`，寫入第 6 和第 9 節的淺色與深色值 | `src/tokens.css`、`src/design.css` |
| T2 | 替換 `design.css` 裡的顏色，並刪除舊別名 | `src/design.css` |
| T3 | 替換 `legacy.css` 和 `practice.css`，刪掉三個藍色和重複的 `.pp-feature`、`.pp-summary` 規則 | `src/legacy.css`、`web/practice.css` |
| T4 | 替換 `vocabulary.css`，單字卡改用 hero token | `src/vocabulary.css` |
| T5 | 替換 `management.css`，刪除 `--management-*` | `src/management.css` |
| T6 | 預設淺色、主題切換按鈕、原生控制項跟隨主題 | `src/tokens.css`、`src/index.html`、`src/App.jsx` |
| T7 | 字型：安裝套件、收斂字重、修正最小字級和中文字距 | `package.json`、`src/main.jsx`、各 CSS |
| T8 | 依第 12 節驗收 | — |

## 14. 留給實作者的判斷

- 裝飾用的深色值（`--line`、`--rule`、`--caution-*`、`--danger-line`、`--rail-*` 背景）可以在截圖比對後微調，不受對比門檻限制。
- `--surface-tint` 合併了 8 個淡綠。如果某個區塊合併後和周圍分不出來，可以改用 `--surface-hover`，不要另外新增 token。

## 15. 第二輪：簡化版面（2026-11-29）

**為什麼改：** 第一輪之後，總覽頁在 1440×900 的畫面裡有 13 個帶框方塊（8 個面板、5 個外框按鈕），全部同樣的圓角、邊框和內距，看不出主次。字級有 15 種，其中 12–14.56px 之間就有 10 種。卡片底色和頁面底色的對比只有約 1.10:1，所以分區全靠邊框。

**規則**

| ID | 規則 | 實作 |
| --- | --- | --- |
| R1 | 用間距和一條細線分區，不用盒子。只有工作區（單字卡）和對話框有卡面 | `.ui-panel` 和舊頁面的 `.panel` 改成 `border-top: 1px solid var(--line)` 加 `padding-top: 22px`，沒有底色、側框和圓角 |
| R2 | 頁面和側欄同底色 | `--rail` 等於 `--bg`，側欄右邊一條 `--rail-line`；選取項目用 `--rail-active` 底色加 600 字重 |
| R3 | 頂部工具列只放語言和主題切換 | 移除麵包屑、底色和下框線。主題按鈕仍在 `header` 內（瀏覽器測試依賴） |
| R4 | 字級五級、字重三級 | `--text-xs/sm/md/lg/xl` = 12／14／16／20／32px；字重 400／500／600。數字用 Instrument Sans 的 tabular figures |
| R5 | 圖示只留在導覽 | 移除指標卡、日期、工具列和練習頁的圖示 |
| R6 | 一個畫面一個主要按鈕 | 次要按鈕改成 `--surface-tint` 填色、無外框；輸入框保留 3:1 的 `--line-control` 邊框 |
| R7 | 沒有資料就不顯示 | 閱讀／聽力的空白練習紀錄、錯題本的空白「全部錯題」、總覽中為 0 的單字和錯題列都隱藏 |
| R8 | 一個強調色 | 靛藍 `--accent`；目標刻度改用 `--target`（接近墨色）。品牌方塊和膠囊標籤移除 |

**襯線字的位置：** Baskervville 只用在單字卡上的英文單字和閱讀文章段落，兩處都有「字典／印刷題本」的理由。其他標題一律用 Instrument Sans，中文用微軟正黑體。

**頁面結構調整**

- **總覽：** 移除四格指標卡。距考試天數併入日期列；今天的單字和到期錯題併入「今天」清單（數量為 0 時不顯示）；四科入口改成一行文字連結（`nav[aria-label="Practice by skill"]`）；本週時數併入「各科分數」欄。
- **練習：** 四個入口改成兩欄、上方一條細線的列表；整份模考、Atlas、我的教材改成文字連結。
- **單字：** 統計數字改成說明文字下的一行；「單字設定」改成文字摺疊；單字庫篩選改成分段控制（`.ui-tabs`）。
- **單字卡：** 改成淺色卡面加細邊框和淡陰影，刪除 `--hero-*` token。
- **舊頁面：** `.eyebrow` 不再全大寫加字距；`.tag` 不再是膠囊；`.pp-sessionbar` 改成淺色。

**Token 異動：** 刪除 `--hero`、`--hero-glow`、`--hero-ink`、`--hero-ink-muted`、`--hero-control`、`--hero-control-line`、`--hero-control-hover`、`--rail-active-line`、`--ok`；新增 `--text-*` 五個字級。`tests/contrast.test.mjs` 同步移除 hero 與「highlight on rail」的組合，改檢查 `--focus` 在側欄底色上 ≥ 3:1、`--accent` 在 `--bg`／`--surface` 上 ≥ 3:1、`--ink-muted` 在 `--surface-hover` 上 ≥ 4.5:1。

## 16. 第三輪：現代質感（2026-11-29）

**為什麼改：** 第 15 節去掉卡片之後，畫面變乾淨，但也變得平：整頁同一個底色、沒有層次，中文還是系統的微軟正黑體。這一輪保留「用間距和細線分區」，另外加上三樣東西：一層有深度的外框、清楚的字型，以及醒目的數字。

**規則**

| ID | 規則 | 實作 |
| --- | --- | --- |
| M1 | 內嵌畫布 | 側欄放在 `--bg`（淺灰／近黑）上；`.desk-workspace` 是一整塊 `--surface` 畫布，四周留 8px，圓角 `--radius-canvas` 16px，用 `--shadow-canvas`。手機版取消留白與圓角 |
| M2 | 字型 | 英文與數字用 Geist（`@fontsource-variable/geist` 5.3.0，OFL-1.1），中文用 Noto Sans TC（`@fontsource-variable/noto-sans-tc` 5.3.1，OFL-1.1，依 unicode-range 分成約 100 個子集，只載入用到的字）。移除 Instrument Sans。Baskervville 只留在單字卡和閱讀文章 |
| M3 | 中性冷灰配色 | 主要按鈕用近黑（深色模式用近白）；資料、連結和焦點框用一個靛紫（`--data` #5b5bd6）。尺規填色是同色由淡到深的漸層 |
| M4 | 控制項有質感 | 次要按鈕是白底、1px `--line` 邊框加 `--shadow-xs`；主要按鈕加一條 `--button-sheen` 內光；側欄選取項目是帶邊框的白色膠囊；分段控制的選取項目浮起 |
| M5 | 大數字 | 總覽加一列指標（距考試、本週練習加 7 天長條、今天的單字、到期錯題），數字 40px（`--text-stat`）、字距 -0.04em、等寬數字。指標之間用直線分隔，不是卡片 |
| M6 | 品牌標記 | 側欄左上角一個 26px 的黑底「S」 |

**Token 異動：** 新增 `--shadow-xs`、`--shadow-sm`、`--shadow-canvas`、`--shadow-pop`、`--button-sheen`、`--text-stat`、`--radius-canvas`。陰影值只寫在 `tokens.css`，元件樣式檔仍然沒有任何色值（`tests/contrast.test.mjs` 會檢查）。

**對比：** 淺色和深色的所有文字組合 ≥ 4.5:1，控制項邊框、資料長條、焦點框 ≥ 3:1，由 `npm test` 驗證。

**其他：**
- 程式碼設定焦點的元素（`tabindex="-1"`，例如翻面後的答案區）不顯示焦點框；它們不在 Tab 順序內。
- `tests/design-browser.js` 的字型檢查改成 Geist Variable。

## 17. 第四輪：總覽與練習頁（2026-11-29）

- 總覽以模考或下一科為主卡。夜間閱覽室圖像靠右裁切，文字放在深墨藍區。目標尺規有獨立底色，兩種主題都沿用同一組 `--feature-*`。
- 四科入口放在主卡下方，手機版改成兩欄。數字共用同一塊底色；各科分數與今天的計畫各自有一個容器。
- 淺色預設、手動切換與儲存方式沿用現有行為。共用介面使用冷白、墨藍和低彩度藍色，局部的暖色放在主卡照片和目標標記。
- 主卡圖片由內建 ImageGen 生成，正式素材為 `src/features/overview/library-evening.webp`（約 100 kB）。生成提示如下。

> Create one wide editorial architectural photograph for the right-hand image area of a premium minimalist IELTS study dashboard, website asset. Photoreal architectural photography of a quiet contemporary university reading room at blue hour, dark graphite-stained oak shelves with books as subtle fine texture, a sculptural repeating rhythm of slender arches and tall rectangular windows toward the far right. One refined warm amber beam and glowing accents in the far right, cool navy and charcoal mids. Elegant, tactile, moody, modern, confident academic mood. Right-weighted composition, architecturally clean lines; the left half falls to very dark charcoal shadow so a dark website panel can blend over its left side. Wide cinematic frame 3:2 or wider, well-defined forms visible on the right even when cropped to a horizontal card. One room only, no people, no laptops, no desks in foreground, no writing overlays, no letters, no text, no logo. Avoid fantasy, purple neon, overexposure, AI abstract shapes and artificial grain; make it read like a commissioned design magazine photo.

## 18. 第五輪：OSI 風格（2026-11-29）

**為什麼改：** 第 17 節的深色照片主卡和 2×2 大數字指標，使用者覺得數字太多、整體不好看，並指定參考 OSI 90 週年網站（storia.osi.swiss，Awwwards 收錄）。從參考站實際量到的特徵：

- 淺冷灰底 `#e4e6e7`，頂部有桃、粉、淡藍的柔光，背景有十欄白色細直線。
- 標題用 200–300 的細字，顏色是石板灰。
- 膠囊按鈕有兩種：白色，以及霧面玻璃（白 40%、模糊 16px）。選取狀態是石板灰底白字。
- 高窄卡片，標題放在左下。

參考站的字型 Almarena Display 是商用字，這裡不用，改用已安裝的 Geist 細字重。

**規則**

| ID | 規則 | 實作 |
| --- | --- | --- |
| O1 | 外框 | 移除左側欄和白色畫布，改成一條頂列。左邊是品牌字樣（Study Desk 加兩行小字）；中間是霧面膠囊導覽，含總覽、練習、單字、模考和「更多」；右邊是語言和主題切換。往下捲動後，頂列變成半透明的模糊底。「更多」用原生 `popover`；目前頁面在「更多」裡時，按鈕直接顯示該頁名稱。手機版改成底部浮起的玻璃膠囊列 |
| O2 | 背景 | `.desk-layout::before` 用四個放射漸層（`--aurora-1…4`）鋪在頁首 680px，會隨頁面捲走；`::after` 是固定的十欄細線（`--guide`） |
| O3 | 字型 | 只用一個字族：Geist 加 Noto Sans TC。頁面標題用 300；總覽主句和單字卡上的英文字用 200–300；內文維持 400。移除 Baskervville 和 `--font-display`，閱讀文章改用無襯線 |
| O4 | 按鈕 | 全部是膠囊形。主要按鈕是石板灰 `--accent` 底白字；次要按鈕是白底加 `--shadow-xs`，沒有邊框；第三層是霧面玻璃。輸入框保留 3:1 的邊框，圓角 12px |
| O5 | 總覽 | 內容置中：一行小字（學習總覽 · 日期 · 距考試 N 天）、一句大標（`--ink-display`、`--text-display`）、說明、主要按鈕和四科膠囊（`nav[aria-label="Practice by skill"]`）。目標總分改成時間軸式的尺規：細線加刻度，目標是空心圓。四格大數字移除；單字數、錯題數（為 0 時不顯示）和本週時數併入「今天的計畫」底部的一行 |
| O6 | 面板 | 霧面玻璃（`.ui-glass`）只用在總覽的兩個面板、單字卡、對話框和選單。其他頁面仍用細線分區 |
| O7 | 練習頁 | 四張高卡片：桌面一排四張，≤1100px 兩欄，≤600px 一欄。卡片上半部是柔光色塊，標題在左下；右上角的圓形箭頭在 hover 時轉成 ↗ |
| O8 | 動態 | 總覽主區塊進場時上移 14px，從 6px 模糊淡入，0.8 秒，各元素依序延遲 0–0.24 秒；「更多」選單淡入。`prefers-reduced-motion: reduce` 時全部關閉 |

**Token 異動**

- 新增 `--ink-display`、`--aurora-1…4`、`--guide`、`--glass`、`--glass-strong`、`--glass-line`、`--bar`、`--text-display`、`--radius-card`。
- 刪除 `--rail-*`、`--feature-*`、`--on-feature-action`、`--button-sheen`、`--shadow-canvas`、`--text-stat`、`--radius-canvas`、`--radius-feature`。
- 主色從靛藍改成石板灰。資料色和焦點色改成赭紅（`--data`／`--focus`：淺色 `#a4482a`，深色 `#ee9a74`），呼應頂部的桃色光。

**對比：** `tests/contrast.test.mjs` 把四個 aurora 色都當成背景來檢查：`--ink`、`--ink-muted`、`--link` 要 ≥ 4.5:1，`--focus`、`--accent` 要 ≥ 3:1。另外新增大字組：`--ink-display` ≥ 3:1，只用在 2.75rem 以上。淺色和深色全部通過。

**其他**

- `tests/design-browser.js` 原本檢查總覽圖片，改成檢查頁首柔光（四個 radial-gradient）。
- 第 17 節的照片 `library-evening.webp` 已從 `src` 移除，備份在 `output/backups/ui-round4-2026-11-29/`。
- 執行了 `npm uninstall @fontsource-variable/baskervville`。

**取捨：** 參考站是展示型網站，有音效、拖曳式時間軸和逐字動畫。Study Desk 是每天使用的工具，所以只沿用它的視覺語言，不做逐字動畫和拖曳式導覽。細字只用在大字級，內文保留 400，避免中文在 Windows 上顯得太細。

## 19. 第六輪：每日單字、雅思程度、拼字與發音（2026-11-29）

**為什麼：** 使用者希望頁首柔光更接近 OSI 的濃度；總覽要彈出每日單字；單字要依雅思程度分級；練習時要打字確認拼字；而單字發音在這台電腦上一直沒有聲音。

**頁首柔光**

- `.desk-layout::before` 從 680px 加高到 900px，四團色塊放大並往下移，底部用 mask 淡出；26 秒緩慢漂移，`prefers-reduced-motion: reduce` 時停止。
- aurora 色調更飽和（淺色 `#f6b08f`／`#eeb0db`／`#b0d2e5`／`#f7b897`）。為了讓文字在更濃的底色上仍達標，同步加深 `--ink-muted #414c53`、`--ink-display #52626a`、`--accent #515f66`、`--data`／`--focus #9e4426`。對比測試全數通過。

**雅思程度（估計值，不是官方分級）**

- 雅思沒有公布逐字的分數對照，所以程度是用 ECDICT 內附的語料庫詞頻排名（COCA、BNC，取較高頻者）推估：排名 ≤ 3,000 → 6 分，≤ 9,000 → 7 分，其餘 → 8 分。片語至少算 7 分，取其中最少見的字；查不到的字預設 7 分。
- 分界沿用 L2 詞彙研究常見的高頻（1–3k）、中頻（4–9k）、低頻（10k+）區分；把三段對應到 6／7／8 分是本系統的慣例。介面上以「依字頻估計」一句標示。
- 規則在 `src/features/vocabulary/word-level.js`，建置時由 `scripts/build-atlas-vocabulary.mjs` 產生 `src/generated/vocabulary-levels.json`（Atlas 3,610 字＋起始單字）。目前分布：6 分 1,095、7 分 1,736、8 分 787。
- 單字頁新增「雅思程度」選單，存進偏好設定 `vocabLevel`。它只篩選**新字**；到期複習的字和自己新增、沒有程度的字一律保留。
- 程度標籤：6 分是細框，7 分淡灰底，8 分用 `--highlight` 暖色底。

**打字拼字**

- 單字頁的「看例句填空」改成打字作答，另新增「看中文拼單字」模式（顯示中文、字首和字長提示，例如 `m _ _ _ _ _ _ _`）。
- 檢查時忽略大小寫、首尾空白，以及連字號和空格的差別。拼錯時用編輯距離對齊：你的拼字中多出或錯的字母標紅，正確拼法中漏掉的字母標暖色。拼錯時評分按鈕預設改為「重練」。

**每日單字彈窗**

- 總覽每天第一次開啟、而且有今天要練的單字時，自動彈出（每天一次，記在瀏覽器 localStorage）。之後可從「今天的計畫」底部的「今天的單字 N 個」再打開。
- 新字先看一次（單字、音標、中文、例句、發音），再看中文拼字；複習字直接拼。每次檢查都寫入複習紀錄：拼對＝記住了，拼錯＝重練，並在本輪最後再出現一次。

**發音**

- 原因：這台電腦的 Windows 新式語音（OneCore）只有三個中文語音，Chrome／Edge 看不到任何英語語音；原本程式只接受「已安裝的英語語音」，所以按了沒有聲音。
- 改法：①瀏覽器若有任何非 Google 的英語語音（例如 Edge 的線上自然語音）也接受。②沒有的話，由本機伺服器用 Windows 傳統語音（System.Speech，這台是 Zira）錄成 WAV，剪掉前後靜音後快取在 `cache/pronunciation/`。伺服器啟動時會在背景一次預錄所有列表單字（約 20 秒、約 100 MB），之後啟動直接使用快取；自己新增的字第一次播放時才錄。
- 想要更自然的聲音：在 Windows「設定 → 時間與語言 → 語音 → 新增語音」加入英文語音後，瀏覽器會優先使用它。

**測試：** 新增 `word-level.test.mjs`、`spelling.test.mjs`，擴充 `pronunciation.test.mjs` 與 `tests/test_pronunciation.py`（系統語音、快取、剪靜音）。`tests/vocabulary-browser.js` 的填空流程改成打字作答。

