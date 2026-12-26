# B085 candidate ingestion contract (dry-run only)

Run `node scripts/validate-content-package.mjs path/to/candidate.json` from the project root. This validator **never writes to academic data, paper manifests, taxonomy, or student state**. A passing result means only that basic candidate identity, reference, and structural checks succeeded, **not** that answers, academic correctness, exam classification, official keys, or paper fidelity were verified.

Candidate JSON shape:

```json
{
  "schemaVersion": 1,
  "exams": [{ "examId": "NEW_EXAM", "label": "New exam" }],
  "questions": [{ "id": "NEW_EXAM_2027_Q1", "stem": "Sample question text" }],
  "papers": [{ "paperId": "NEW_EXAM_2027_P1", "questions": [{ "position": 1, "questionId": "NEW_EXAM_2027_Q1" }] }]
}
```

Identifiers must be stable and must not reuse existing IDs. A paper's positions are one-based, unique and contiguous; every referenced question must already exist in one of the checked banks or be included in the candidate. The validator currently checks the Prelims, Assam History and UPSC Mains flat question banks and the indexed papers. **APSC Mains nested content and auxiliary question sources are not yet included in collision checks**. Therefore it is not a complete global uniqueness proof. There is no auto-importer, taxonomy assignment, answer-key approval or migration of existing records in B085. Human review and a separate import/rollback process remain mandatory.

## B086 staged release planning (still no importer)

After a candidate passes the B085 dry-run validator, run:

```sh
node scripts/plan-content-release.mjs path/to/candidate.json > candidate-release-plan.json
```

The command checks the candidate again and emits a deterministic **plan-only** JSON manifest with SHA-256 fingerprints of the candidate and four observed live indexes, candidate identifiers, mandatory human-review stages, and rollback safeguards. It does **not** write into `data/`, modify student storage, deploy content, or approve the release. Invalid candidates return a rejected plan and nonzero exit status. Keep the plan outside the production content tree and review it alongside official answer keys and full question-bank collision evidence.

**Release discipline:** snapshot the current immutable deployment and separately back up student state; stage new content on a branch; verify all paper references and original question order; deploy only after academic sign-off; rollback by redeploying the previous artifact **without** restoring an old student-state snapshot over newer attempts. A hash change means the plan must be regenerated. The existing validator cannot prove uniqueness across nested APSC Mains or auxiliary sources, and there is deliberately no automatic promotion or rollback tool.
