# SBI PO Prelims: ingestion report

Source: the three solved PDFs supplied (file names and SHA-256 in each paper's `source.json`). No separate JSON datasets were
supplied. These are memory-based reconstructions, **not official papers**.

| Paper | Positions | Provisional (scored) | Disputed (not scored) | Unresolved (not scored) | Competency mapped | Unmapped | Shared stimuli |
|---|---|---|---|---|---|---|---|
| 8 Mar 2025, Shift 1 | 100 | 96 | 0 | 4 | 95 | 5 | 18 |
| 1 Aug 2026, Shift 1 | 100 | 99 | 0 | 1 | 97 | 3 | 13 |
| 1 Aug 2026, Shift 2 | 100 | 87 | 5 | 8 | 98 | 2 | 12 |
| **Total** | **300** | **282** | **5** | **13** | **290** | **10** | **43** |

Each paper is English 40, Quantitative 30, Reasoning 30, with five options per question. Question IDs, numbering, date and
shift are those of the source. Five chart pictures were taken from the PDFs (2, 1 and 2 by paper). The answer in each
question's solution block was compared with the PDF's answer index: all 100 agree in each paper.

## Positions that do not score

The full reason for each is `reviewNote` in the paper's `key.json`.

| Paper | Question | State | Reason |
|---|---|---|---|
| 8 Mar 2025 | 16 | unresolved | No option expresses the meaning reliably |
| | 35 | unresolved | B, C and D are all defensible |
| | 53 | unresolved | Wording of the source conflicts with its own rate condition |
| | 59 | unresolved | No unique correction to the number series |
| 1 Aug 2026 S1 | 40 | unresolved | C and D both fit |
| 1 Aug 2026 S2 | 16 | disputed | Source says C; derived answer E |
| | 29, 30 | disputed | The bold highlighting the instruction refers to is not in the PDF |
| | 49 | disputed | Source says A; derived answer B |
| | 50 | unresolved | No option equals the worked value (14 years) |
| | 71–75 | unresolved | The puzzle's conditions contradict each other |
| | 94 | disputed | Source says D; derived answer B |
| | 95, 98 | unresolved | Two valid layouts give different answers |

## Unmapped competencies

8 Mar 2025: 22, 23, 24, 25, 75. S1: 24, 25, 26. S2: 8, 9. Left unresolved rather than forced into the taxonomy; no new
competency IDs were created. All 290 links are AI-proposed and need review. Row-by-row list:
`docs/ledgers/2026-12-26-exam-packs.csv`.

A second difficulty level or official difficulty is not available: every new question is recorded as "medium, estimated".
