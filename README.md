# IELTS Study Desk

A private, bilingual IELTS Academic study desk for a learner reporting **6.0–6.5** and aiming for **7.5–8.0** before June 2027. The workspace pairs IELTS Atlas with original drills, revision and PhD application practice.

## Open the desk

Double-click **Start IELTS.cmd** on Windows or run `python study_server.py` from this folder. Then open [the Study Desk](http://127.0.0.1:8765/). Keep the launcher running while you study. The React interface uses local Tailwind CSS and GSAP assets, and Python 3.10 or later serves the built app and the existing study database.

This workspace already includes the selected Atlas checkout and the ECDICT file. In a fresh workspace, run these commands from the project folder.

```powershell
git clone --single-branch --branch main https://github.com/sallowayma-git/IELTS-practice.git upstream/atlas
git -C upstream/atlas switch --detach 3510cc61e2a55017bcdab2b42f11bdd6ba1108d4
New-Item -ItemType Directory -Force upstream/ecdict
curl.exe -L --fail -o upstream/ecdict/ecdict.csv https://raw.githubusercontent.com/skywind3000/ECDICT/9c46923fb81a2eb6c264a3a1689562ea7bc56b6a/ecdict.csv
curl.exe -L --fail -o upstream/ecdict/LICENSE https://raw.githubusercontent.com/skywind3000/ECDICT/9c46923fb81a2eb6c264a3a1689562ea7bc56b6a/LICENSE
Get-FileHash upstream/ecdict/ecdict.csv  # must equal d1ecbdf9ee2b920afb6f430ca6b6bb9f559588cf0dff86e04bd255f9390843cc (the comparison is case-insensitive)
npm ci
npm run build
python study_server.py
```

## Start studying

1. Open **Diagnostics → Timed full mock** and bring a fresh test from an official or personally owned source. Use the four section timers, then log the bands, source and assessment method. For a Cambridge IELTS book you own, use **Cambridge mock template**: choose the book and test, play your own audio once or open your own PDF, and fill in the 40-box answer sheet. After the first attempt, copy the book’s answers in once. Later attempts are marked automatically, and the raw score can fill the score form. Set the weekly hours and intended sitting in **Settings & backup**. The starting values are 18 hours per week and 1 May 2027. [Official IELTS Academic samples](https://ielts.org/take-a-test/preparation-resources/sample-test-questions/academic-test)
2. Use **Study overview** for the daily blocks and **Review notebook** for mistakes and vocabulary. The plan updates from the latest unseen mock and recurring errors.
3. Use **Reading → Question bank** for the 239 Atlas passages. Filter by P1–P3, frequency, question type or status, or start a random passage. Each passage has a 20-minute clock, an answer control under every question group and Traditional Chinese explanations after submission. Wrong answers can go to the mistakes notebook. **Reading → Full test** combines one P1, P2 and P3 passage into 40 questions in 60 minutes and estimates a band. The passages come from third-party collections rather than official tests, so the estimate is not an official result. **Listening** keeps the original timed drill, the dictation and shadowing workshop and the link to Atlas for self-prepared listening banks.
4. Use **Writing** and **Speaking** to save versions, compare revisions, check IELTS criteria and copy a tutor prompt. Speaking supports microphone recording and a manually entered transcript. Enter your own or a tutor’s assessment ranges.
5. Use **PhD English** to rehearse research writing, interviews and supervisor emails. Track each programme’s deadlines and verified band requirements.

Open **Vocabulary** to practise the 24 starter terms or add your own. In **Vocabulary settings**, enable the Traditional Chinese Atlas deck or adjust the daily new-word limit. Choose recall, context or audio spelling. Space reveals recall and context answers. Rate the answer with 1–4. FSRS schedules the next review and brings a missed card back once at the end of the session. The bank distinguishes recognized words from terms found in saved writing or speaking transcripts. Select a phrase in a Reading learning session to start a card with the original sentence.

The overview compares recorded time with your weekly budget. Completed practice checks the matching item on today’s plan. Before the first unseen mock, the plan shows that mock. Diagnostics charts bands by section and distinguishes unseen, repeat and official results. The 40-question preview uses published IELTS reference points, interpolates between those points and displays bounds beyond them. [IELTS scoring in detail](https://ielts.org/take-a-test/your-results/ielts-scoring-in-detail)

The interface supports English, Traditional Chinese and bilingual labels. Timed Reading and Listening sessions keep the exam content in English, reveal the key after submission and record raw accuracy.

## Google pronunciation

Open a word in the **Vocabulary** bank or reveal the answer in a review. Choose **Google voice** when a Google browser voice or Cloud voice is configured. Otherwise choose **Listen in Google Translate**, then press the speaker under the English text. **Local voice** uses English speech available on this device. [Google Translate help](https://support.google.com/translate/answer/6142468?co=GENIE.Platform%3DDesktop)

To use Google Cloud Text-to-Speech in a browser without a Google voice, enable the API and billing in a Google Cloud project, install its Python client, and configure Application Default Credentials. Run these commands in PowerShell after installing the Google Cloud CLI. Close the current server before starting it with the new settings.

```powershell
python -m pip install google-cloud-texttospeech
gcloud auth application-default login
gcloud auth application-default set-quota-project YOUR_PROJECT_ID
$env:IELTS_GOOGLE_TTS = '1'
python study_server.py
```

The built-in Cloud adapter sends the selected word or phrase when you press the Google button. Your Google Cloud project handles usage and billing. [Google authentication](https://docs.cloud.google.com/text-to-speech/docs/authentication) · [Cloud setup](https://docs.cloud.google.com/text-to-speech/docs/create-audio-text-client-libraries)

## Back up both stores

The desk saves records and recordings in `private-data/study.sqlite`. Use **Settings & backup → Create SQLite backup** to make a copy in `private-data/backups/`. Select a file from the same page to restore it. Legacy v1 and v2 JSON backups still import. The restore keeps the latest three automatic safety snapshots. Atlas uses its own browser storage at port 8766. Use its Settings export and import for its history and keep the port and browser profile stable.

Speaking recordings load when you choose **Play recording** or **Measure pauses**. To enable local transcription, install `openai-whisper` and FFmpeg, and obtain a local Whisper checkpoint. Set `IELTS_WHISPER=1` and `IELTS_WHISPER_MODEL` to its file path before restarting the desk. **Transcribe locally** then appears beside your saved recording. [Whisper setup](https://github.com/openai/whisper)

The resource catalogue records metadata and provenance. Keep your PDFs and audio where you normally store them and reselect the original when you reopen an entry. Desk backups include saved Speaking recordings.

## React source layout

`src/index.html` loads `src/app/main.jsx`. The React shell and hash navigation live in `src/app/`.

| Folder | What belongs there |
| --- | --- |
| `src/features/` | Overview, practice, vocabulary, scores, review and settings. Keep page-specific components, styles, assets and tests next to their feature. |
| `src/shared/` | Components and study data used across features, including the study model (`model.mjs`) and the study-management page copy. |
| `src/styles/` | Theme tokens, base controls and styles shared across the existing practice and record pages. |
| `src/legacy/` | React adapter plus the legacy listening, materials, writing, speaking and PhD pages it loads, with their copy, styles and sample audio. |
| `src/generated/` | Atlas vocabulary, the Atlas reading bank and their notices, generated by `npm run build`. Keep this folder and `web/build/` private. |
| `tests/` | Cross-feature, browser and server tests. |

`web/` holds build output only (`web/build/` and the copied `web/index.html`); the Python server serves it from there. [React’s file structure guide](https://zh-hant.legacy.reactjs.org/docs/faq-structure.html)

## Project notes

- [Design rules and visual history](.doc/DESIGN.md)
- [Repository comparison](.doc/REPOSITORY_COMPARISON.md)
- [Architecture audit](.doc/ARCHITECTURE_AUDIT.md)
- [Feature matrix](.doc/FEATURE_MATRIX.md)
- [Security and licence review](.doc/SECURITY_AND_LICENSE_REVIEW.md)
- [Study and implementation roadmap](.doc/DEVELOPMENT_ROADMAP.md)

## Verify locally

Run `npm test` and `python -m unittest discover -s tests` for planning, storage and pronunciation adapter checks. Use `npm run build` after editing React files, or `npm run dev` in a separate terminal to watch for changes while Python serves the app. To run the Edge browser checks, start an isolated instance and run the following with Node.js and Playwright CLI.

```powershell
# First terminal
python study_server.py --port 8801 --atlas-port 8802 --data-dir output/verification-db

# Second terminal
npx --yes --package @playwright/cli playwright-cli -s=ielts-qa open http://127.0.0.1:8801/ --browser=msedge
npx --yes --package @playwright/cli playwright-cli -s=ielts-qa run-code --filename tests/design-browser.js
npx --yes --package @playwright/cli playwright-cli -s=ielts-qa run-code --filename tests/browser-check.js
npx --yes --package @playwright/cli playwright-cli -s=ielts-qa run-code --filename tests/vocabulary-browser.js
npx --yes --package @playwright/cli playwright-cli -s=ielts-qa run-code --filename tests/vocabulary-browser.js
npx --yes --package @playwright/cli playwright-cli -s=ielts-qa close
```

The local motion runtime is GSAP 3.15.1. [GSAP Standard License](https://gsap.com/standard-license/)
