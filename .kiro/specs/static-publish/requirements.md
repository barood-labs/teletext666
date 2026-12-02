# Requirements: static-publish

## US1 — Headless Page Editor run
As an operator, I want one command that renders every page in both languages through the real Page Editor and grid code, so the site is published without a browser or a human.
- R1: WHEN `node src/publish.ts --out <dir> --base <path>` runs THE SYSTEM SHALL render every page in `PAGES` × {en, ar} via `getPage` (live feeds; page 200 through the existing `compressFeed` Page Editor) and the existing `render`/format code, and defaults `--out site --base /` when the flags are omitted.
- R2: IF a feed fails THEN THE SYSTEM SHALL still emit the existing OFF AIR page for that page/lang, and the run SHALL NOT crash.
- R3: THE SYSTEM SHALL expose the run as npm script `"publish": "node src/publish.ts"`.

## US2 — Base-path aware static output
As a reader on GitHub Pages, I want the generated site to work under a project sub-path, so links and assets resolve at `https://barood-labs.github.io/teletext666/`.
- R4: WHEN the run completes THE SYSTEM SHALL have written: `<out>/index.html` (redirect to `./100/`), `<out>/<num>/index.html` (EN viewer), `<out>/ar/<num>/index.html` (AR viewer), `<out>/en/<num>.txt` and `<out>/ar/<num>.txt` (exactly `toText` output — the teletext-mcp snapshot layout), `<out>/sms/en/<num>.txt` and `<out>/sms/ar/<num>.txt` (`toSms` parts joined with `"\n---\n"`), `<out>/static/crt.css` and `<out>/static/remote.js` copied from `public/`, `<out>/404.html`, and `<out>/manifest.json`.
- R5: `manifest.json` SHALL contain `{ generatedAt (ISO), base, pages: [{ num, titleEn, titleAr, subpagesEn, subpagesAr, offAirEn, offAirAr }] }` for every page.
- R6: WHEN `toHtml` is called with an optional `base` (default `"/"`) THE SYSTEM SHALL use it for the stylesheet href, the script src, and the language-toggle link, and SHALL set `data-base` on `<body>`; the live server (base `"/"`) output SHALL keep the `/static/crt.css` reference and existing behaviour.
- R7: `public/remote.js` SHALL navigate using `document.body.dataset.base` (default `"/"`) so 3-digit typing works on both the live server and the static site.
- R8: `<out>/404.html` SHALL be a P404 teletext-style page linking to `${base}100/`.

## US3 — Deploy gate: snapshot validation
As an operator, I want the publish run to validate its own output, so a malformed page can never be deployed.
- R9: AFTER writing snapshots THE SYSTEM SHALL validate every `.txt` it wrote with `readPage` from `src/mcp/core.ts` (fs reader) and SHALL exit non-zero listing any `GRID_INVALID` / `SNAPSHOT_UNAVAILABLE` result.
- R10: IF all snapshots validate THEN the run SHALL exit zero and print a one-line summary.

## US4 — CI/CD on GitHub Actions
As the maintainer, I want a keyless workflow that tests and deploys the static site hourly, so the public URL is always fresh.
- R11: `.github/workflows/pages.yml` SHALL trigger on push to `main`, on an hourly schedule at minute 17, and on `workflow_dispatch`.
- R12: THE build job SHALL checkout, `actions/setup-node@v4` (Node 22), `npm test`, `npm run check`, then `node src/publish.ts --out site --base /teletext666/`, `actions/configure-pages@v5`, `actions/upload-pages-artifact@v3` (path `site`).
- R13: THE deploy job SHALL use `actions/deploy-pages@v4` with `pages: write`, `id-token: write`, environment `github-pages`, concurrency group `pages`; no secrets SHALL be required.

## US5 — Dynamic deploy option
As an operator, I want the full live server deployable as a container, so content negotiation and the SMS query endpoint survive in a hosted environment.
- R14: THE SYSTEM SHALL ship a `Dockerfile` (node:22-alpine, copy repo, `ENV PORT=7860`, `EXPOSE 7860`, non-root user, `CMD node src/server.ts`) and a `.dockerignore`.
- R15: `DEPLOY.md` SHALL document GitHub Pages (static: viewers, txt and sms snapshots, hourly refresh; no curl negotiation, no `/sms?body=`) and a Hugging Face Docker Space (full server, `app_port: 7860` README front-matter) honestly.
- R16: `site/` SHALL be gitignored (build output).

## Follow-up US6 — publish-run feed resilience, static help line, README
As the maintainer, I want the CI publish run to survive flaky runner egress and to explain any OFF AIR page in the log, so the hourly site stays live and debuggable.
- R17: WHEN `node src/publish.ts` runs THE SYSTEM SHALL set a process-wide fetch policy of timeout 10000 ms and 2 retries with backoff 500 ms / 1500 ms via an exported setter in `src/feeds/fetch.ts`; WHEN the live server runs THE SYSTEM SHALL keep the 4000 ms / 0-retry defaults.
- R18: IF a feed still fails after retries THEN the publish run SHALL log exactly one stderr line `OFF AIR <page> <lang>: <reason>` per page/lang, where reason is the HTTP status or error name, and SHALL NOT print URLs.
- R19: WHEN `toHtml` renders with `base !== '/'` THE help paragraph SHALL link `<base><lang>/<NNN>.txt` (plain text) and `<base>sms/<lang>/<NNN>.txt` (SMS) instead of the `curl $HOST/NNN` hint; WHEN base is `'/'` THE output SHALL remain unchanged.
- R20: `README.md` SHALL document the live static URL with working curl examples (`en/400.txt`, `ar/400.txt`, `sms/en/888.txt`), the local full server (content negotiation, `?city=`, `/sms?body=P888`), `npm run mcp` (one tool, six error codes, `.kiro/settings/mcp.json` registration), `npm run publish` + the hourly workflow + the MCP validation gate, and SHALL point to `DEPLOY.md` while stating the Docker/Hugging Face option is not deployed.
