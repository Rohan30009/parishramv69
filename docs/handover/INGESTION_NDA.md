# UPSC NDA & NA 2026 Mathematics: ingestion and competency report

Source: the two solved PDFs supplied (SHA-256 in each `source.json`). Booklet A. Answers are independently derived and
**not an official UPSC key**, so scores are labelled provisional.

| Measure | NDA (I) | NDA (II) | Total |
|---|---|---|---|
| Positions | 120 | 120 | 240 |
| Canonical questions created | 120 | 120 | 240 |
| Existing canonical questions reused | 0 | 0 | 0 |
| Scored (provisional) | 103 | 108 | 211 |
| Review flag, not scored | 10 | 11 | 21 |
| Unresolved, not scored | 7 | 1 | 8 |
| Valid competency mappings | 116 | 118 | 234 |
| Unresolved mappings | 4 | 2 | 6 |
| Shared stimuli | 25 | 7 | 32 |

The bank held no mathematics questions, so there was nothing to reuse. IDs are new, in the form
`UPSC_NDA_2026_I_MATH_A_Q001`. Scored marks available: NDA (I) 257.5 of 300, NDA (II) 270 of 300. Results are never scaled
up to 300.

## Questions that do not score

| Paper | Review flag | Unresolved |
|---|---|---|
| NDA (I) | 5, 18, 23, 59, 60, 67, 81, 85, 86, 118 | 26, 33, 82, 93, 94, 119, 120 |
| NDA (II) | 18, 27, 31, 32, 33, 39, 59, 70, 72, 75, 113 | 106 |

Typical reasons: an unstated domain or non-zero condition, two defensible conventions, a source whose frequencies or
conditions match no option, or an integral that does not exist. The reason for each is `reviewNote` in `key.json`.

## Mathematics formatting

Powers, subscripts, matrices and determinants are laid out by a small renderer of our own (no KaTeX). An automated scan found
no missing-glyph characters and no unbalanced brackets. Screens were checked by eye on samples only. **The 240 questions have
not been proofread one by one against the PDFs**; do that before students rely on them.

## Competency

Links use existing IDs from `data/taxonomy-v2` (73 competencies across the two papers). Unmapped: NDA (I) 30, 80, 82, 89;
NDA (II) 59, 89. All links are AI-proposed and unreviewed. Result screens show figures by topic and by competency for one
attempt, and say that one paper is too little to show mastery.
