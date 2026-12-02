# Design: static-publish

## Components
- `publish(opts)` — `src/publish.ts`. Headless Page Editor run: for every `num` in `PAGES` × {en, ar}, `getPage(num, lang)` (live feeds; 200 goes through `compressFeed`), then the shared `render` → `toHtml / toText / toSms` pipeline. `opts = { out, base, now? }`; CLI wrapper parses `--out` / `--base` (defaults `site` / `/`).
- `toHtml(page, now?, base = '/')` — `src/format.ts`. Only URL construction changes:
  - stylesheet `<link href="${base}static/crt.css">`, script `${base}static/remote.js`
  - language toggle `${base}${lang === 'ar' ? '' : 'ar/'}${num}` + a trailing `/` only when `base !== '/'`, so the live server (base `/`) emits the exact URLs it emits today
  - `<body data-base="${base}">` (new attribute; no server behaviour change)
- `public/remote.js` — reads `document.body.dataset.base` (default `'/'`); navigation `base + (ar? 'ar/' : '') + n + (base === '/' ? '' : '/') + location.search`. On the server this reproduces the current `/300` and `/ar/300` targets byte-for-byte.

## Output layout (base-path aware)
```
<out>/index.html                 meta-refresh → ./100/ (relative, base-independent)
<out>/<num>/index.html           EN viewer       (toHtml(page, undefined, base))
<out>/ar/<num>/index.html        AR viewer
<out>/en/<num>.txt               toText(page)    — exactly the teletext-mcp snapshot shape
<out>/ar/<num>.txt               toText(page)
<out>/sms/<lang>/<num>.txt       toSms(page).join('\n---\n')
<out>/static/crt.css|remote.js   copied from public/
<out>/404.html                   P404 page, help link → ${base}100/
<out>/manifest.json
```
Static paths never embed `index.html`; directories are addressed with a trailing slash so GitHub Pages serves `<dir>/index.html` under `/teletext666/`.

## 404.html
A `PageSource { num: 404, lang: 'en', title: 'NOT FOUND', lines: […] }` rendered through `render` + `toHtml(…, base)`, then the help paragraph is replaced with one linking `${base}100/` (P404 is not in `PAGES`, so the default toggle link would be meaningless).

## manifest.json
```json
{ "generatedAt": "<ISO>", "base": "/teletext666/", "pages": [
  { "num": 200, "titleEn": "News", "titleAr": "الأخبار",
    "subpagesEn": 2, "subpagesAr": 2, "offAirEn": false, "offAirAr": false } ] }
```
`offAir*` = the rendered `PageSource.title` is the OFF AIR title (`OFF AIR` / `خارج البث`), i.e. the feed threw and no cache existed.

## Deploy gate
After writing, publish re-reads every `<out>/<lang>/<num>.txt` via `readPage(out, { page, lang }, fsReader)` where `fsReader = p => readFileSync(p, 'utf8')`. Any `ok: false` (GRID_INVALID, SNAPSHOT_UNAVAILABLE) is collected; the run prints each failure and `process.exit(1)`. Success prints `N pages × 2 langs → <out> (all snapshots valid)`.

## CI
`.github/workflows/pages.yml` — triggers `push: [main]`, `schedule: 17 * * * *`, `workflow_dispatch`; workflow-level `concurrency: group pages`. Job `build` (R12 steps), then `deploy` (needs build, environment `github-pages`, `actions/deploy-pages@v4`). Zero secrets: the artifact is public.

## Dynamic option
`Dockerfile`: `node:22-alpine`, `WORKDIR /app`, `COPY . .`, `ENV PORT=7860`, `EXPOSE 7860`, `USER node`, `CMD ["node", "src/server.ts"]`. `.dockerignore`: `.git`, `node_modules`, `site`, `.kiro`. `DEPLOY.md` documents both targets and the `app_port: 7860` front-matter the HF Space README needs.

## Test strategy (`test/publish.test.ts`)
Deterministic offline run: `globalThis.fetch` stubbed to reject, `resetCache()` before/after (restore in `finally`), so 200/300/400/888 come out OFF AIR and 100/101/666 are static. Asserts: every expected file exists for every page/lang; each txt passes `readPage`; `toText` of the same OFF-AIR `PageSource` shape matches the file head; `<base>` appears in the stylesheet href, `data-base`, and 404 link; manifest is valid JSON covering all pages; default `toHtml` still references `/static/crt.css`.
