# IELTS repository comparison

Use **sallowayma-git/IELTS-practice main** as the Reading and Listening engine. Its development history, canonical article IDs and article-level review make it the better base for daily correction. Use the book, test and audio organisation of **vaakian/IELTS** for the personal catalogue.

| Repository | Inspected reference | Finding |
| --- | --- | --- |
| gtiipoi/ielts-practice | [master b715082](https://github.com/gtiipoi/ielts-practice/tree/b715082e69cbd3d9bc813c3f4f5157b073587e42) | One root commit. Static Atlas with generated reading and listening index scripts. The README version and the release-note filename differ. |
| sallowayma-git/IELTS-practice | [main 3510cc6](https://github.com/sallowayma-git/IELTS-practice/tree/3510cc61e2a55017bcdab2b42f11bdd6ba1108d4) | 926 commits. Static Atlas with 239 reading entries, spaced article review, replay, cross-bank completion matching and a wrapper for user-supplied listening banks. |
| vaakian/IELTS | [main f2d9cd7](https://github.com/vaakian/IELTS/tree/f2d9cd7cd61ac36f52db2dea7e04bebeb2ae85bb) | Resource archive with an HTML entry, Cambridge-labelled PDFs and an audio directory. The inspected tree lists 14 PDFs, 144 MP3s and 62 M4As. |

The local Git object inspection found zero parents for A. Neither A’s commit nor its tree hash occurs in B main’s ancestry. Similar filenames, entry points and documentation support a common Atlas codebase. The exact source version of A remains unresolved.

## B’s product branches

- **IELTS-WRITING-FEAT** has a separate Git root and uses Tauri, Vue, Rust, SQLite and a Python runtime. Its rubric and revision workflow informed the local studio. [Writing client at c892d3d](https://github.com/sallowayma-git/IELTS-practice/tree/c892d3d5d716b4e0455f19677a7248462660c888)
- **product/multi-device** is the current destination of the former **feature/multi-device-easy-deploy** link. Its Node.js and PostgreSQL deployment shares a merge base with main at `1e2e47ed18f1a9005af8ae0e5592f80ee8d412b3`. [Multi-device source at de2bd1a](https://github.com/sallowayma-git/IELTS-practice/tree/de2bd1a65c225ceeffac6d5c5dceaf9f731e02d8)

A and B were inspected as separate local clones. The extra B branches were fetched for inspection. The vaakian comparison used GitHub tree metadata.

## Re-check on 29 November 2026

- **gtiipoi/ielts-practice** has one commit, `b715082` from 10 August 2026, and its release note is for Atlas 0.6.2. The live site shows 228 reading passages (P1 69, P2 76, P3 83) and no listening bank. It states that distribution is authorised only through “ZYZ Reading Walks”. A title comparison with the pinned B checkout (239 passages) found that every A passage is present in B, some under a revised title. The one exception is “Muscle Loss”, which A marks as having no questions. Nothing was taken from A.
- **vaakian/IELTS** has no licence file. Its `index.html` is a Snap2HTML listing of a local Baidu Netdisk download (220 files, about 1.46 GB) holding Cambridge IELTS 4–16 PDFs and audio. Those are Cambridge University Press & Assessment publications, so no file was downloaded or imported. Study Desk instead provides a Cambridge mock template that works with the learner’s own copy. It contains only the book and test structure.
- The pinned B reading bank is now converted at build time by `scripts/build-atlas-reading.mjs` into `src/generated/atlas-reading/`, with notices in `src/generated/atlas-reading-notices.txt`. Design: `specs/2026-11-29-atlas-reading-cambridge-mock-design.md`.

