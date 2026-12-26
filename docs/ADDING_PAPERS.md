# Adding a question paper

`npm run paper -- <step> <paper-id> [file]`. Each step reads and writes `content/inbox/<paper-id>/`, stops with a
`STOP:` line when a person is needed, and can be run again. Reading a PDF needs `pdftotext` (poppler); a scanned PDF
also needs `tesseract`.

| Step | Command | Stops when | What you do then |
|---|---|---|---|
| 1 | `new <id> paper.pdf` | paper details are missing | fill in `paper.json`; set `key.ownerVerified` if you checked the key yourself |
| 2 | `extract <id>` | a question number is missing or assumed | correct `extracted.txt` (each question starts `12.`) |
| 3 | `normalise <id>` | a new question lacks an option or looks damaged | add the printed text to `fixes.json` |
| 4 | `key <id> key.csv` | series or count differ | type `number,answer` lines, `X` for dropped |
| 5 | `identify <id>` | a near match is undecided | open `review.html`, write `decisions.json` |
| 6 | `map <id>` | never | set a subject in `mapped.json` if none was proposed |
| 7 | `enrich <id>` | never | read which questions lack an explanation |
| 8 | `check <id>` | a rule fails | read `report.md` |
| 9 | `publish <id> --approve <hash>` | the report is not the approved one | then run the command it prints |

Rules: a paper is its exam, year, session and series, and a question is its paper and position, so a published paper
never gains a second copy. Only an exact word-for-word match is linked without asking. A key that disagrees with the
bank is recorded and never applied. A new question is added with its subject marked as proposed, no explanation, and
answer status `unverified` unless you marked the key owner-verified. The paper is registered with status `review`.

A scanned key is not read by machine: a misread letter would be a wrong answer. Type it.

Scans with hand marks read poorly. On the staged UPSC 2024 paper only about 70 of 100 questions could be found in
the text; its positions were already published, so nothing depended on it.

Limits: there is no automatic rollback. `data/releases/<n>.json` lists what a release added; undo it with git. A new
exam is added as a pack, below.

## Exam packs (SBI PO, NDA Maths, or a new exam)

A pack is a folder, `content/packs/<pack-id>/`, listed in `content/packs/index.json`:

- `pack.json`: exam, authority, runner (`focused` or `sectional`), sections with questions, marks and minutes, marking as
  fractions, the list of papers. `"bank": true` adds its questions to the question bank and mock pools.
- `papers/<paper-id>/questions.json` (no answers), `key.json`, `stimuli.json`, `source.json`. Pictures go in `img/`.
- `competencies.json` maps `subject|topic|microtopic` to an existing competency ID. Leave a row out if unsure.

Key status is `official`, `provisional`, `review` or `unresolved`; only the first two are scored.
Another paper of an existing pack is its four files and one line in `pack.json`. Then run `npm run packs` and
`npm run check`. Never renumber or reuse an ID. `tools/content/packs/extract.py` reads the five supplied PDFs only;
a differently laid-out PDF needs its files prepared another way. `tests/browser/new-exam.test.cjs` shows a whole new
exam added by files alone.
