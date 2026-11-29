# Security and licence review

## Provenance

A and B carry GPL-3.0 licence files. Their usage notices distinguish application code from third-party questions, readings, PDFs and recordings. The pinned Atlas checkout retains its source, licence and notices in `upstream/atlas`. The vaakian tree was inspected as a catalogue reference, and Study Desk uses original examples and official links. [A licence](https://github.com/gtiipoi/ielts-practice/blob/master/LICENSE) · [B licence](https://github.com/sallowayma-git/IELTS-practice/blob/main/LICENSE) · [B usage notice](https://github.com/sallowayma-git/IELTS-practice#important-usage-notice)

The library records title, publisher or source, filename and the book/test/section. Personal files reopen through the browser file picker.

## Private use

- Atlas reading passages now render inside the desk origin, which has access to the desk API. The build therefore parses the pinned HTML with parse5 and keeps only an allowlist of text and table elements. It removes scripts, styles, event and style attributes, IDs, classes, links and form controls. `tests/atlas-reading.test.mjs` checks every passage for these. Images are bundled from the pinned checkout.
- Generated question content stays in `src/generated/` and `web/build/`, which are both gitignored. Do not publish either folder. Cambridge answer keys typed by the learner are stored only in the local SQLite database as `answer_key` records.
- The server listens on `127.0.0.1`. The desk checks local host headers and the same-origin request header. Atlas runs from a different local origin so question-bank rendering lacks direct access to the desk API.
- A click requests microphone access in the browser. Saved audio is included in backups. Tutor prompts are prepared locally and can be copied or shared deliberately.
- The Windows user’s file permissions govern the database and backup files. JSON exports are readable files. Keep them on storage you control.
- The pinned B source has remaining raw storage and legacy state references. Browser profile changes, cleared site data and port changes can affect Atlas history. Export Atlas history before changing that environment.
