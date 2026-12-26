# Canonical record and original-paper audit (Batch 003)

This is a read-only schema and referential audit. It does not establish correctness of answers, official provenance, or printed-paper fidelity.

- Canonical question files: 4; rows: 10734; unique IDs: 10730.
- Missing/invalid IDs: 4; duplicate ID occurrences: 0.
- Indexed papers: 40; readable manifests: 40.
- Paper manifest issues: {}.
- Total unresolved paper question references: 0.

## Observed schemas

Canonical question JSON files are top-level arrays with `id`; paper index uses `papers` with `paperId` and `path`; individual paper manifests contain `questions` with `position`, `questionId` and often `optionOrder`. Other fields vary and are not normalised in this batch.

## Important limitations

Some paper references may legitimately resolve through legacy loaders or external sources not represented in `data/questions/*.json`. They are reported as unresolved, not automatically classified as broken. `totalQuestions` can differ from included manifest entries for incomplete papers. No existing records were modified.
