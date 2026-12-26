# Decisions

| Date | Decision | Why |
|---|---|---|
| 2026-12-26 | A mock below the blueprint's full length cannot be started. Quota and difficulty gaps can, and are listed first. | A short paper would not be the same test. |
| 2026-12-26 | Mocks balance subjects in proportion to the chosen source and leave aptitude out. | The plan asks for balance but gives no subject shares. No official shares are claimed. |
| 2026-12-26 | Default source: all sources for APSC, only UPSC papers for UPSC and CDS. Any source can be chosen. | Closest to today's behaviour. |
| 2026-12-26 | "Previous-year" means in a registered paper or carrying an official status. Everything else is "not confirmed", not "non-previous-year". | The bank does not record which questions are not from papers. |
| 2026-12-26 | Question bank, Mock tests and Results now open the new screens. To undo, set `owner` back to 'old' in screens.ts. | B12 to B14. |
| 2026-12-26 | The new question screen is added as "Solve (new)". Question bank and Mock tests still open the old screens. | Their filters and builder are B12 and B13; switching now would lose features. |
| 2026-12-26 | `data/` stays the source. `content/` is generated from it and a test fails if it is out of date. | The old pages read `data/` until they are retired. |
| 2026-12-26 | Answers marked `verified` or `academic_verified` become `unrecorded` in the new format. The old value is kept. | They do not say who verified them, so they are not claimed as official or owner-verified. |
| 2026-12-26 | Record definitions gained `figure`, `qaStatus`, `withheld`, `SessionEvent`, `ImportedAttempt`, `RecallModule` and `Taxonomy`. | The current data and the rebuild-from-events rule need them; the plan did not list them. |
| 2026-12-26 | 6.62 is the only base. 90 Heavy supplies a fixed list of files and is otherwise archived. | Its focus toolbar crashes and most of its extra code is unused by students. |
| 2026-12-26 | Estimated answers stay in practice with a label and never enter generated mocks or the Daily Quiz. | Owner ticked this decision. The five APSC pilot papers keep theirs, labelled as a pilot score. |
| 2026-12-26 | Answers read from UPSC's own key sheets are `official_verified`, even where the scan sits on another site. The host is recorded. | The sheet is UPSC's; only the CAPF 2025 and NDA (II) 2025 copies came from upsc.gov.in itself. |
| 2026-12-26 | Four earlier answers were replaced by UPSC's: CAPF 2017 Q62, CAPF 2023 Q69 and Q105, NDA (I) 2024 Q91. | They had been inferred, not supplied by the owner. Old values are in the ledger. |
| 2026-12-26 | Where UPSC accepted two answers, the question is practice only. | The app stores one letter per question. |
| 2026-12-26 | CAPF 2018 Q70 is held back. | UPSC's key says 36th Amendment; the 35th Amendment made Sikkim an Associate State. Owner to decide. |
| 2026-12-26 | The mock clock runs on real time and keeps running after a refresh or a closed tab. | Matches the exam and the existing previous-year papers. |
| 2026-12-26 | Publishing is a manual button in GitHub Actions; checks run on every push. | No accidental releases. |
| 2026-12-26 | "APSC QB" now means APSC papers only (3,104). The full bank is called "All questions". | The old label counted UPSC questions as APSC. |
| 2026-12-26 | Questions joined by scanning were repaired from the text already in the row, or from public copies of the same paper. | The right options were still there. Old and new text are in docs/ledgers/2026-12-26-fused-question-repairs.csv. |
| 2026-12-26 | Six answers that belonged to the wrong question were replaced and are now `best_estimated`. | The stored letter answered the neighbouring question. No official key was available. |
| 2026-12-26 | Recovered questions got new IDs; no existing ID was changed or reused. | Students' saved history depends on the IDs. |
| 2026-12-26 | The React screens come before the content conversion: B10, B04, B08, B09, B11, then B05 to B07. | Owner asked to migrate first. The first new screen does not depend on the conversion. |
| 2026-12-26 | The old pages stay where they are instead of moving to `apps/legacy/`, as the B10 card said. | Moving them would touch every test and data path for no gain to students. They are deleted in B27 anyway. |
| 2026-12-26 | Old and new pages use the same Tailwind version, 3.4.17, compiled at build time with separate settings. | One tool to maintain, and the old pages look the same as before. |
| 2026-12-26 | New app addresses use `#/`, for example `app/#/mocks`. | They work on any static host without server rules. |
| 2026-12-26 | "Only UPSC" includes CSE, and an Easy mock is 70 easy, 20 medium, 10 hard. | Owner was shown this reading of the handwritten notes and raised no objection. |
| 2026-12-26 | The 17 scored aptitude questions stay out of the general-studies mock pools. | They are not part of GS Paper I. They remain in the "APSC allied exams" pool. |
| 2026-12-26 | One React flashcard screen is used everywhere; old pages show it in an overlay frame. | Keeps a running test or review on the old page, and there is one screen to maintain. |
| 2026-12-26 | Bookmarks are separate from the review deck. | Removing a bookmark must never erase a card's schedule. |
| 2026-12-26 | Recall ratings are stored apart from answers; older Again/Hard/Good/Easy history is not converted. | A self-rating is not a correct answer, and converting would invent data. |
| 2026-12-26 | The existing flashcard scheduler was reused, not ported into packages/ as the B16 card said. | A second scheduler could disagree with the first. |
| 2026-12-26 | The "two correct answers = Mastered" rule was removed. | Two answers are not enough evidence (B17). |
| 2026-12-26 | Accuracy needs 5 questions on 2 days; an estimate needs 10 on 3 days. Recall and intervention thresholds are provisional. | Set in packages/domain/recall/config.ts and evidence/minimum.ts. |
| 2026-12-26 | A scanned answer key is typed, not read by OCR. | One misread letter is a wrong answer. |
| 2026-12-26 | Ingestion has no automatic rollback; each release lists what it added. | git already undoes it. |
| 2026-12-26 | Polity links are proposals from question stems; a gap code is used instead of forcing a fit. | The purpose of B20 is to learn whether the taxonomy fits. |
| 2026-12-26 | Exam content arrives as "packs" under `content/packs/`, checked by `npm run packs`; answers are in a separate file from questions. | A new paper or exam needs no new screen, and questions load without the key. |
| 2026-12-26 | SBI PO has its own sectional screen; NDA uses the existing mock screen. | Owner's two specifications. |
| 2026-12-26 | Wrong-answer marks are stored as fractions (1/4, 5/6), never as rounded decimals. | Rounding drifts over 120 questions. |
| 2026-12-26 | A section submitted early locks, but the next one starts at its scheduled time. | Unused time must not move between sections. |
| 2026-12-26 | Disputed and unresolved answers are never scored and feed no progress record. | An unsure key would mislead. |
| 2026-12-26 | Sign-in is a one-time code by email. | The app never handles a password. |
| 2026-12-26 | The draft tables that kept each kind of progress as one JSON block were replaced (migration 002). All progress rows are append-only. | B24 asks for proper tables; append-only rows cannot conflict or be silently overwritten. |
| 2026-12-26 | Edited items (notes, collections, schedules, module progress) sync as dated versions; the latest edit wins and earlier versions stay. | Plan, B25. |
| 2026-12-26 | A teacher sees a student only in their own cohort and only while the student consents. No screen for this exists yet. | Privacy by default. |
| 2026-12-26 | Cloud publishing was not done; the built site and a guide are handed over. | Publishing needs the owner. |
