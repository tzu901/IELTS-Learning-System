# Atlas Reading Bank, Set Mode and Cambridge Mock Template — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Practise Atlas's 239 reading passages inside Study Desk (single, random, 40-question set) and run Cambridge-style mocks against the learner's own books with stored answer keys.

**Architecture:** A build-time converter turns the pinned Atlas data into sanitized JSON with derived answer sheets; a React feature renders the bank, runner and results and writes `attempt`/`error`/`time` records through the existing `ui` API. The Cambridge template is a React panel on the Mock tests page that stores `answer_key` records and feeds raw scores into the existing score form.

**Tech Stack:** Node 24 (`node:vm`, `node:test`), parse5 (devDependency, build time only), opencc-js `cn`→`twp`, React 19, Vite 8 `import.meta.glob`, Tailwind 4 utility classes plus token-only CSS.

**Spec:** `.doc/specs/2026-11-29-atlas-reading-cambridge-mock-design.md`

## Global Constraints

- Atlas source pinned at `3510cc61e2a55017bcdab2b42f11bdd6ba1108d4`; generated files only under `src/generated/` (gitignored).
- No Cambridge content of any kind is bundled; Cambridge books are referred to by number only.
- Do not edit `src/features/vocabulary/*`, `src/features/overview/*`, `src/styles/tokens.css`, `src/app/shell.css`, `web/model.mjs`.
- Colours only via existing tokens (`tests/contrast.test.mjs` rejects literals in CSS).
- Back up every overwritten file to `output/backups/atlas-reading-2026-11-29/` first.
- Copy in English and Traditional Chinese through `ui.t(en, zh)`.

## Review Focus

1. Text keys with alternatives — `"ring,gold ring"`, `"20,000"`, `"60,000,60000,60 000"`, `"4/four"`, `"(vigorous) exercise"` — accept every listed form and reject partial words. → Task 2 tests.
2. Multi-select sets (`q11-12-13`, `"C,E,G"`) — order-insensitive, a repeated letter scores once, never more marks than keys. → Task 2 tests.
3. Every generated passage: each answer-key question has exactly one sheet entry, no `<script>`, `on*=`, `style=`, `id=` or form controls remain. → Task 1 corpus test.
4. Leaving the page mid-session and returning restores answers; a set whose 60 minutes ran out meanwhile submits on return. → Task 3 browser check.
5. Repeat attempts are labelled `repeat`; saving an error twice for the same attempt/question does not create a second card. → Task 3 (id scheme `<attemptId>-<qid>`), browser check.

---

### Task 1: Converter

**Files:** Create `scripts/build-atlas-reading.mjs`, `scripts/atlas-reading-convert.mjs` (pure functions), `tests/atlas-reading.test.mjs`. Modify `package.json` scripts (`build`, `dev`) and devDependencies (`parse5`).

**Produces:**
- `convertExam(exam, explanation) -> {id, title, zh, category, frequency, month, passage, groups:[{kind, html, questions:[qid]}], sheet:[{qid, n, type:"choice"|"text"|"set", options?:[{value,label}], set?:string, pick?:number, accept:string[]}], notes:[{label,text}], explain:{[qid]:string}}`
- `index.json`: `{commit, passages:[{id,title,zh,category,frequency,month,count,kinds}]}`; media files under `src/generated/atlas-reading/media/`; HTML `<img>` rewritten to `data-media="<file>"`.
- Gap marker in question HTML: `<span data-gap="<n>">n</span>` replacing text inputs/selects.

- [ ] Test: corpus invariants (Review Focus 3); `accept` for the Focus 1 keys; P1/P2/P3 counts 74/78/87.
- [ ] Implement with parse5 tree walk and allowlist; opencc on titles and explanations.
- [ ] `npm test` passes; `node scripts/build-atlas-reading.mjs` writes 239 passage files.

### Task 2: Marking

**Files:** Create `src/features/reading-bank/marking.js`, `src/features/reading-bank/marking.test.mjs`.

**Produces:** `markSheet(sheet, answers) -> {[qid]: boolean}`; `answerText(entry, answers) -> string`; `normalizeAnswer(text) -> string`. `answers[qid]` is a string; `answers[setId]` is a string array.

- [ ] Tests for Review Focus 1–2, TFNG buttons, roman numerals, letters case-insensitive.
- [ ] Implement; `npm test` passes.

### Task 3: Reading page — bank, single passage, random, results

**Files:** Create `src/features/reading-bank/ReadingPage.jsx`, `BankList.jsx`, `Runner.jsx`, `Results.jsx`, `bank-data.js` (lazy loading via `import.meta.glob`), `reading-bank.css`. Modify `src/app/StudyRoutes.jsx` (reading route → `ReadingPage`, which hosts `LegacyPractice` under the “Original drill” tab).

**Consumes:** Task 1 JSON, Task 2 marking, `ui.save/logStudy/stageWord/records/t`.

**Records:** `attempt` `{skill:"Reading", bank:"atlas", source, passages, correct, total, mode, conditions:"exam", answers, elapsed, expired, set}`; `error` id `<attemptId>-<qid>` `{skill:"Reading", cue, answer, cause, questionType, due:addDays(today,1), interval:1, source, learnerAnswer, evidence, attemptId}`.

- [ ] Draft in `sessionStorage` key `atlas-reading-v1`; 20-minute countdown that keeps counting overtime for single passages.
- [ ] Build; manual check in isolated server.

### Task 4: Set mode

**Files:** Create `src/features/reading-bank/SetBuilder.jsx`; extend Runner for multiple passages; random picker `pickSet(index, done, random) -> [p1Id, p2Id, p3Id]` in `bank-data.js` with a test (13 + 13 + 14 questions, prefers undone).

- [ ] 60-minute hard limit, auto-submit; band via `estimateBand("Reading", correct, 40)` only when total is 40.

### Task 5: Cambridge mock template

**Files:** Create `src/features/scores/CambridgeMock.jsx`, `src/features/scores/cambridge.js` (+ `cambridge.test.mjs`). Modify `src/features/scores/Scores.jsx` (render panel; `fillRaw({source, raw})` sets the form).

**Produces:** `keyId(book, test, skill) -> "cam-<book>-<test>-<skill>"`; `markForty(key: string[], answers: string[]) -> boolean[]` (reuses Task 2 normalisation; `/` alternatives).

- [ ] Listening: multiple local audio files played in order once; 30 min. Reading: local PDF opens in a new tab; 60 min.
- [ ] Missing key → 40-field key form → `answer_key` record → marked result; key editable later.

### Task 6: Docs and verification

- [ ] Update README, `REPOSITORY_COMPARISON.md`, `FEATURE_MATRIX.md`.
- [ ] `npm test`, `npm run build`, `python -m unittest discover -s tests`; browser check on `python study_server.py --port 8801 --atlas-port 8802 --data-dir <temp>`.
