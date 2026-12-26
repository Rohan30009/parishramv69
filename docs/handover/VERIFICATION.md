# Verification and regression report (26 December 2026)

Run on Linux, Node 22, Chromium, PostgreSQL 16.

| Check | Before changes (6.68) | After (6.69) |
|---|---|---|
| Type check | pass | pass |
| Rule and data tests (`npm test`) | 176 of 176 | 190 of 190 |
| Browser journeys (`npm run test:browser`) | 38 of 38 | 49 of 49 |
| Database tests (`npm run test:db`) | none | 7 of 7 |

On the first clean unzip, one existing journey (backup and restore) failed: the test read the page while it was reloading.
The test was changed to wait correctly; it then passed six times running, and the browser suite passed 49 of 49.

## What the new tests cover

- Both exams: exact scoring, unscored positions, sectional timetable, no time gained by refresh, submit once, review tiers.
- Existing APSC and CSE journeys still pass.
- A new exam added by files only appears in filters, papers and mocks and can be taken (B21).
- Phone width, touch target size, automated accessibility scan of new screens, keyboard-only exam, offline, full storage and
  failed loading, reduced motion (B22).
- One student cannot read or change another's rows; one school cannot see another; anonymous visitors get nothing; teacher
  access needs cohort and consent; the released content loads twice without doubling (B24).
- Two devices offline then reconnected; consent before upload; 1,000 simulated interruptions with no event lost or doubled;
  one pass through the real SQL functions (B25).

## Speed (simulated 4G, processor slowed 4×)

| Page | Time until usable |
|---|---|
| New app home | 1.6 s |
| Exam instructions | 2.1 s |
| Mock tests | 3.1 s |
| Question bank | 5.1 s (4.8 s before) |
| Old home page `index.html` | 25.3 s (25.2 s before) |

The question bank is slightly over the 5-second target. These were measured before the account screen was added.

## Not verified

Firefox and Safari engines (downloads were blocked where this was built); a real Android phone; a real Supabase project and
email delivery; database tests on Windows; a subject expert's reading of any paper; publishing.
