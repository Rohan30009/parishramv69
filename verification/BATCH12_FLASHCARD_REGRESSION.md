# Batch 12: Flashcard Regression and Engine Integrity

Date: 2026-12-25
Baseline: Parishram_6.6_Batch11.zip

## Verification
- Existing flashcard tests: 12/12 passed.
- New flashcard view-model parity tests: 6/6 passed.
- Combined tests: 18/18 passed.
- Legacy js/flashcard-engine.js and js/flashcard-scheduler.js byte-for-byte identical to Batch 8.
- ZIP integrity: verified.

## Reproduction details
- Node.js 22.16.0 cannot import the TypeScript view model directly.
- For the test run only, compiled engine/flashcard-view-model.ts and engine/state-store.ts to a temporary directory using tsc --target ES2020 --module ESNext --moduleResolution bundler --lib ES2020,DOM.
- Changed the view-model test's import path in the temporary extracted test copy only, not the packaged test.
- Extracted all js/* and required academic data before running the combined tests.
- Executed: node --test tests/flashcard.test.cjs tests/flashcard-view-model-parity.test.cjs

## Limitations
- The packaged parity test's direct .ts import still needs a compatible TypeScript runtime or loader.
- Full application build and browser rendering were not run.
- No source code, existing tests, scheduling state, or academic data were changed in this batch.
