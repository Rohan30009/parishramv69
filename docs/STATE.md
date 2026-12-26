# Where the project stands (version 6.69, 26 December 2026)

Built from Parishram 6.62 plus a short list of files copied from "90 Heavy" (tests, audit scripts, build fix).
Roadmap: B01 to B18 and B21 to B25 done in code (B23 to B25 have owner steps below). B19, B20 wait for the owner.
## What works
Practice, Daily Quiz, generated mocks, 14 startable previous-year papers, revision bank, flashcards,
diagnostics, mains trackers, Assam atlas, backup and restore. SBI PO Prelims (3 papers), NDA Maths (2 papers).
Optional sign-in and sync (off until `content/account/config.json` names a server).
## Two apps on one address
- `index.html` is the full product and the page students use.
- `app/` is the new React app. Home, Question bank, Mocks, Results, Revision, Flashcards, Performance and the question screen.
- `apps/web/src/screens.ts` is the switch between old and new, one line per screen.
- Both read and write the same saved progress.

## Numbers (computed from data/questions/prelims.json)
- 9,463 questions: 3,104 from APSC papers, 6,359 from UPSC papers.
- 9,260 can be practised. 8,721 of those can enter generated mocks and the Daily Quiz.
- 539 have a best-estimated answer: practice only, always labelled.
- CAPF: 727 of 796 usable, all from UPSC's keys. NDA: 559 of 602 usable, 91 of them estimates.

## Known defects
- 102 CAPF and NDA GAT rows are held back (scan damage); reasons in docs/ledgers/2026-12-26-capf-nda-answers.csv.
- Five questions withheld (maps or printed papers needed); two CDS rows still hold joined questions.
- No official key for NDA (II) 2022 or some NDA rows. About 226 options carry scan marks.
- SBI PO and NDA Maths answers are unofficial; see docs/ledgers/2026-12-26-exam-packs.csv.
- Exam-pack questions have no flashcards. Their competency links are AI-proposed and unreviewed.
- The old home page takes about 25 s on simulated 4G (the new app about 2 s). Old pages have some low contrast.
- Answer keys ship with the site, so a determined student can read them. This is not a proctored test.
- Atlas maps and Assamese translation load from the internet.

## Commands
- `npm ci` once, then `npm run dev` to work locally. `npm run check` before every commit.
- `npm run test:db` (needs PostgreSQL), `npm run test:engines` (three browsers), `npm run packs` after a pack edit.
- After changing `data/`: write a ledger, run `python3 scripts/refresh-academic-locks.py "reason"` and
  `npm run content`. Without them the check fails by design.

## Waiting for the owner
- B19: check the 50 rows in content/keys/check-50-matches.csv. B20: review content/mappings/polity/blind-review.html.
- B22: try one real Android phone. B23: expert check of the papers, three-browser run, one new user, publish.
- B24/B25: create a Supabase staging project, engineer review, then follow infra/supabase/README.md.
- Blueprint rules are not checked against official notifications (`rulesVerified: false`).
