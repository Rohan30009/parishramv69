# Batch 19/20 — Cumulative integration regression and build audit

Source: Parishram_6.6_Batch18.zip. Verification performed 2026-12-25 in Node.js 22.16.0 environment.

## Results
- `npm test`: FAILED, 72 passed / 16 failed / 88 total. All 16 failures show `ERR_UNKNOWN_FILE_EXTENSION` for direct `.ts` imports in analytics (6), flashcard (6), revision (4) parity tests. These results do not establish behavioral failure.
- `tsc --noEmit`: FAILED due to missing React runtime and React type dependencies; resulting JSX/type errors are not a valid application-level verdict without dependency installation.
- `npm install --offline --no-audit --no-fund`: FAILED, `ENOTCACHED` for `@types/react`.
- `tsc --noEmit --strict --target ES2020 --module ESNext --moduleResolution bundler --lib ES2020,DOM engine/analytics-view-model.ts engine/revision-view-model.ts engine/flashcard-view-model.ts engine/diagnostic-view-model.ts engine/state-store.ts`: PASSED.
- `npm run build`: NOT VERIFIED; Vite and React dependencies not installed.
- Browser mount/visual tests: NOT VERIFIED.

## Release implications
The TypeScript view-model modules type-check in isolation, but the React islands and Vite bundle remain unverified. No application files were changed in this batch. The outstanding direct-TypeScript test-runner compatibility should be addressed and tests rerun before production release.

## Suggested local reproduction
```powershell
npm install
npm test
npm run typecheck
npm run build
```

For Node 22, use a compatible TS loader or transpilation in the parity tests, while preserving the source `.ts` modules. Do not treat `ERR_UNKNOWN_FILE_EXTENSION` as a selector parity regression.
