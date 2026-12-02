# Tasks: static-publish

- [x] 1. `toHtml` base parameter (R6)
  - [x] 1a. optional `base = '/'` for stylesheet, script, language-toggle link; trailing `/` only when `base !== '/'`
  - [x] 1b. `<body data-base="${base}">`; default output still uses `/static/crt.css` (R6)
  - [x] 1c. `public/remote.js` navigates via `document.body.dataset.base` default `'/'` (R7)
- [x] 2. `src/publish.ts` — headless Page Editor run (R1–R3)
  - [x] 2a. CLI `--out`/`--base` (defaults `site`, `/`), npm script `publish`
  - [x] 2b. render PAGES × {en, ar} via `getPage` → `render`; OFF AIR on feed failure, never crash (R2)
  - [x] 2c. write viewers, txt snapshots, sms parts, copied static assets, `index.html` redirect, P404 404.html, manifest.json (R4, R5, R8)
- [x] 3. Deploy gate (R9, R10)
  - [x] 3a. validate every written txt with `readPage` + fs reader; exit non-zero listing failures
- [x] 4. CI/CD (R11–R13)
  - [x] 4a. `.github/workflows/pages.yml` (test → check → publish → configure → upload → deploy)
- [x] 5. Dynamic option (R14, R15)
  - [x] 5a. `Dockerfile` + `.dockerignore`
  - [x] 5b. `DEPLOY.md`
  - [x] 5c. `site/` in `.gitignore` (R16)
- [x] 6. Tests + green
  - [x] 6a. `test/publish.test.ts` offline publish (fetch stub + resetCache in finally) — files, readPage, base refs, manifest, default toHtml (R1–R9)
  - [x] 6b. `npm test` and `npm run check` green
  - [x] 6c. real publish once; tasks marked done

## Follow-up: publish-run feed resilience + static help line + README

- [x] F1. `src/feeds/fetch.ts`: `FetchOpts.retries` (default 0) + `setFetchPolicy`/`resetFetchPolicy`/`getFetchPolicy` (timeout 10000 ms, retries 2, backoff 500/1500) — live server keeps 4000/0 (R17)
- [x] F2. `src/publish.ts` CLI entry sets the process-wide policy before rendering; failing feeds log one stderr line `OFF AIR <page> <lang>: <reason>` (HTTP status or error name; no URLs) (R17, R18)
- [x] F3. `src/pages/live.ts`: page builders record the failure reason per page/lang; publish reads it
- [x] F4. `src/format.ts`: base !== '/' help line links to `<base><lang>/<NNN>.txt` and `<base>sms/<lang>/<NNN>.txt` instead of `curl $HOST/NNN`; base '/' byte-identical to before (R19)
- [x] F5. tests: retries (fail,fail,succeed / always-fail / default 0), policy set+reset, help line both bases, OFF AIR stderr line (R17-R19)
- [x] F6. README: Live section (static URL + working curl examples), teletext-mcp section, publish/workflow section, DEPLOY.md pointer (R20)
- [x] F7. `npm test`, `npm run check` green; real publish run
