# Parishram 6.69: engineering handover (26 December 2026)

Base: Parishram 6.68. Scope: SBI PO Prelims CBT, UPSC NDA & NA 2026 Mathematics, and batches B21 to B25.

Reports: [SBI PO ingestion](INGESTION_SBI_PO.md) · [NDA ingestion and competency](INGESTION_NDA.md) · [Verification](VERIFICATION.md)

## Status

| Item | State | Left for you |
|---|---|---|
| SBI PO Prelims mock (3 papers) | Built | Academic review of the 18 unscored or disputed positions |
| NDA & NA Mathematics (2 papers) | Built | Academic review of the 29 unscored or disputed positions |
| B21 New exam by files alone | Done, tested | Nothing |
| B22 Phone, accessibility, speed | Done in software | Try a real Android phone. The old home page is still slow |
| B23 Demo release | Prepared, **not published** | Expert check, Firefox and Safari run, a new user, publishing |
| B24 Accounts and database | Built, tested locally | Real Supabase staging project, engineer review |
| B25 Sync | Built, tested locally | Two real devices against staging |

## Where things are

Students reach the mocks from Mock tests in the new app (`app/#/mocks`) and from Mock Tests → Previous Year Question Papers
on the old page (Bank Exams → SBI PO → Prelims; UPSC → NDA & NA). The exam itself opens in the new app.

```text
content/packs/            exam data: pack.json, competencies.json, items.json, papers/<id>/{questions,key,stimuli,source}.json
packages/domain/exam/     scoring (exact fractions), sectional timetable, maths layout
packages/data/student/exam-store.ts   unfinished and finished attempts
apps/web/src/exam/        instructions, NDA runner, SBI CBT, results and review
packages/data/sync/       local records <-> account records, retrying engine
packages/data/remote/     the only code that talks to the account server
apps/web/src/account/     sign-in, consent, sync controls
infra/supabase/           migrations, local test shim, setup notes
releases/6.69.0.json      fingerprints of the academic files
tools/                    content/packs (check, PDF extract), release (freeze, to SQL), test-engines
```

## New modules

`apps/web/src/exam/*` (12 files), `apps/web/src/account/*`, `apps/web/src/solver/store.ts`, `packages/domain/exam/*`,
`packages/data/student/exam-store.ts`, `packages/data/sync/*`, `packages/data/remote/supabase.ts`, `js/exam-packs.js`,
`content/packs/`, `content/account/`, `infra/supabase/`, `tools/content/packs/`, `tools/release/`, `tools/test-engines.cjs`,
`docs/DEPLOY.md`, `docs/ledgers/2026-12-26-exam-packs.csv`, `tests/exam.test.cjs`, `tests/sync.test.cjs`, `tests/db/`,
`tests/browser/{exams,new-exam,access,account}.test.cjs`.

## Changed modules

- New app: `App.tsx`, `Home.tsx`, `app.css`, `labels.ts`, `student.ts`, question bank, mocks, results, `solver/{Solver,Stem,bank}`.
- Shared: `packages/ui/src/OptionList.tsx` (option text may be formatted).
- Old pages: `index.html` (stage selector), `js/papers.js` (pack papers in the catalogue), `js/store.js` (two new saved keys),
  `data-loader.js` (cache version).
- Build and tests: `package.json`, `package-lock.json`, `vite.config.ts`, `tests/browser/harness.cjs`,
  `tests/browser/journeys.test.cjs` (fixed a timing race in the backup test).
- Docs: `README.md`, `CHANGELOG.md`, `docs/{STATE,DECISIONS,ADDING_PAPERS}.md`.

No file under `data/` changed.

## How the two exams behave

**SBI PO** has its own screen. Three 20-minute sections follow a fixed timetable worked out from the start time, so refresh
or closing the tab gives no extra time. Submitting a section early locks it, and the next still starts on schedule. An answer
counts once saved with Save & Next or Mark for Review & Next. Marking: +1, −1/4, 0.

**NDA Mathematics** uses the existing mock screen and session engine: 120 questions, 300 marks, one 150-minute timer,
+2.5 and exactly −5/6 (shown as −0.83). Answer keys are not loaded during the test.

Saved keys added: `sukapha_exam_active_v1`, `sukapha_exam_attempts_v1` (both in backups), and `sukapha_account_v1`
(sign-in, deliberately not in backups). Sync bookkeeping is in the browser database.

## Where this differs from the request

- Exam-pack questions have **no flashcards**; the review screen says so.
- Their answers enter attempt history, the mistake list and Performance. Competency figures are shown **per paper** on the
  result screen. There is no mastery estimate across papers and no automatic remedial recommendation from these links.
- No official NDA key was supplied. There is no import screen for one; replace the answer and status in `key.json`, run
  `npm run packs`, and record it in a ledger. Past attempt summaries keep their old score.
- B24 has a teacher access rule but no teacher or admin screen, no access log and no under-18 consent record.
- Database tables hold the released content, but the app still reads content from files.

## Known limitations

- **Not a secure exam.** Keys ship with the site; the device clock and browser storage can be altered.
- All answers in the five new papers are unofficial. Competency links are AI-proposed and unreviewed.
- Chart pictures have general descriptions; screen-reader users rely on the accompanying text and tables.
- Only Chromium was run. No real phone. No real Supabase project.
- The old home page takes about 25 s on simulated 4G (unchanged); the new app about 2 s. Share the `/app/` address.
- The NDA screen keeps the app's menus, as the existing mock screen does.
- Sync runs only while the new app is open. Work done on the old pages is sent the next time it is.
- Sync conflicts: the latest edit wins by each device's clock; per-card and per-module counters are not added together.
  Clearing only the old saved data, while the browser database survives, is synced as removal of those items
  (earlier versions stay in the account).

## Windows PowerShell

```powershell
Expand-Archive .\Parishram_6_69.zip -DestinationPath .
cd .\parishram
npm ci                                   # Node 22
npx playwright install chromium firefox webkit
npm run check                            # types, rule tests, build, browser journeys (Chromium)
npm run test:engines                     # the same journeys in three engines
npm run dev                              # work locally; open the address shown, then /app/
npm run build                            # output in dist\
npm run preview                          # serve the build
node tools/release/freeze.cjs --check
```

Database tests need PostgreSQL and were only run on Linux:

```powershell
$env:PG_BIN = "C:\Program Files\PostgreSQL\16\bin"
npm run test:db
```

Publishing: `docs/DEPLOY.md`. Accounts: `infra/supabase/README.md`.
