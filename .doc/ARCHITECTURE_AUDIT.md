# Architecture audit

Both Atlas checkouts use static HTML, CSS, prebuilt JavaScript bundles and generated banks. Both build with `node scripts/build-bundles.mjs`. B opens practice in a separate window and bridges submissions into a browser-local v2 data layer based on IndexedDB. Its source guard found legacy storage references. Keep Atlas’s full tree and allow practice windows in Edge or Chrome. [B source and runtime notes](https://github.com/sallowayma-git/IELTS-practice/tree/3510cc61e2a55017bcdab2b42f11bdd6ba1108d4)

B’s integrity check scanned 239 reading files. A’s check scanned 227 and found one allowlisted duplicate title pair. Neither pinned tree includes tracked PDFs or audio. B’s standard release includes the listening wrapper and accepts user-supplied question banks. [B release notes](https://github.com/sallowayma-git/IELTS-practice/blob/main/RELEASE_NOTE-0.6.3.2.md)

B’s Writing branch has useful rubric and scoring confidence components tied to the separate desktop client and runtime. Study Desk uses a new local rubric and revision workflow with copyable tutor prompts. [Writing branch](https://github.com/sallowayma-git/IELTS-practice/tree/c892d3d5d716b4e0455f19677a7248462660c888)

## Study Desk

- A Python server binds to loopback. Port 8765 serves the React, Tailwind CSS and GSAP build and the record API. The Atlas link redirects to port 8766. The four practice engines and IELTS Atlas run inside the existing local workflow.
- Vocabulary can use the browser’s Google English voice or the optional Google Cloud Text-to-Speech adapter. The learner chooses when to play a term.
- SQLite stores each entry with an identifier, date, payload and revision. Writes check the expected record revision. Restore validates the JSON, takes a prior snapshot and replaces records within a transaction. Revisions remain monotonic across restore.
- Atlas continues to own its IndexedDB schemas and native backups. The desk stores its own scores, short drills, due cards, drafts, versions, audio and catalogue metadata. Full mock results are entered with a source and rater.

## Execution evidence

- Both Atlas bundle builds ran. B rebuilt reproducibly. A rewrote bundle line endings on Windows with an empty end-of-line-insensitive diff. Its checked-out bundles were restored to the audited revision.
- The upstream suite reported **113 pass, 4 fail** for A and **132 pass, 7 fail** for B in the initial environment. A’s four failures and five of B’s failures reported missing Playwright Python. One B test could not launch Edge in the command sandbox. B’s architecture guard reported 8 source and 31 test references in its storage or legacy-state categories, with zero bundle or HTML findings.
- The Study Desk browser check covered diagnostics, timed answer visibility and scoring, recording with a synthetic media stream, essay revisions, programme requirements, language persistence, JSON backup and restore, and mobile width. An Atlas reading practice submitted in Edge appeared in its own history. Full Atlas listening import requires a supplied bank.
