# Publishing the demo

Nothing has been published. These steps are yours to run.

## Before publishing
1. `npm ci`, `npx playwright install chromium firefox webkit`, then `npm run check`.
2. `npm run test:engines`: the browser journeys in Chromium, Firefox and WebKit. Only Chromium has been run so far.
3. `npm run test:db` if accounts will be on.
4. `node tools/release/freeze.cjs --check`: the academic files match `releases/6.69.0.json`.
5. Have a subject expert check the 14 previous-year papers and the 5 new ones.
6. Ask someone new to finish one mock and one revision session without help. Try it on a real Android phone.

## GitHub Pages
The repository has a manual workflow (`.github/workflows/publish.yml`). Push to GitHub, set Settings → Pages → Source
to "GitHub Actions", then Actions → "Publish to GitHub Pages" → Run workflow. It runs the checks first.
On a free plan Pages needs a public repository; if the source should stay private, commit only the contents of `dist/`
to a separate public repository.

## Cloudflare Pages
`npm run build`, then in the Cloudflare dashboard create a Pages project by direct upload of the `dist` folder.
The largest file is about 14 MB, under the 25 MiB limit.

## Which address to share
Share `<site>/app/`. It loads in about 2 seconds on a simulated 4G phone. The root address opens the older full page,
which takes about 25 seconds there.

## What becomes public
Everything in `dist/`, including question text, explanations and answer keys. Source PDFs are not included.
Check you are content for the SBI PO and NDA material to be public before publishing.

## Going back
Run the workflow again from the previous commit, or in Cloudflare roll back to the previous deployment.
Student progress is in each browser and is not touched by either.
