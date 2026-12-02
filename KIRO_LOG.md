# How Kiro was used (running log for the Devpost write-up)

## Disclosure
The initial scaffold (commit 562a5fa, Nov 1, 2026, inside the submission period) was drafted before Kiro was
signed in: renderer MVP, steering and spec drafts. All later work is done through Kiro and logged below.

## Sessions
| Date (MST) | Surface | Spec / task | What Kiro did | Commit |
|---|---|---|---|---|
| 2026-11-03 ~18:00 | Kiro CLI 3.0.0 (Auto model) | feed-editor spec | Wrote EARS requirements R1–R20, design + correctness properties, tasks 5–8; Stop hook ran tests | 0ee9b64 |
| 2026-11-03 18:05–18:30 | Kiro CLI 3.0.0 (Auto model), --trust-all-tools | feed-editor tasks 5–8 | cachedFetch `parse` hook; RSS/Atom `parseFeed` + hand-written BBC fixtures; `compressFeed` Page Editor with 5 property tests (400 runs each); page 200 EN/AR with OFF AIR + "no headlines" fallbacks; index 100 entry. 19/19 tests, all pages fit 40x24. Session hit the 25-min wall-clock limit right after marking task 8 done; README page-map row added by hand. | 1ae59a0 |
| 2026-12-02 09:39–09:49 | Kiro CLI 3.0.0 (KAS 3.8.1, Auto model), `chat --no-interactive --trust-all-tools` | teletext-mcp spec + all tasks | Wrote `.kiro/specs/teletext-mcp` (EARS R1–R17, design with JSON-RPC shapes + error table, 28 tasks). Implemented `src/mcp/core.ts` (pure: validateRequest, splitSubpages, validateGrid, readPage, handleMessage), `src/mcp/server.ts` (stdio, `--snapshots` / env / default `site`), 7 snapshot fixtures rendered through the real `render`+`toText` from the BBC fixtures, `test/mcp.test.ts` (each of 6 error codes, EN/AR success, exact 40/24 boundary, 41/25 rejected, repeatability + sha256 fixture hashes, seeded 1000-case property test, real-stdio e2e incl. -32700/-32601). Registered the server for Kiro in `.kiro/settings/mcp.json`. 45/45 tests. Credits: 0.00 → 6.65 of 50. | see git log |
| 2026-12-02 09:52–09:55 | Kiro CLI 3.0.0, `--no-interactive --trust-all-tools --trust-workspace` (workspace MCP loaded) | static-publish spec + all tasks | **Used our own MCP server from inside Kiro**: called `teletext::get_page` (200/ar → Arabic news page; 101/en → `SNAPSHOT_UNAVAILABLE`, the gap this spec closes). Wrote `.kiro/specs/static-publish` (16 EARS reqs, 20 tasks). Implemented `src/publish.ts` (headless Page Editor run: every page × EN/AR through the live feeds + `compressFeed`, writes viewers, `.txt` snapshots, SMS parts, manifest, 404; then gates the deploy by validating every snapshot with the MCP `readPage` core), base-path-aware `toHtml` + `remote.js`, `.github/workflows/pages.yml` (tests → check → publish → GitHub Pages, hourly + on push), Dockerfile/.dockerignore/DEPLOY.md, `test/publish.test.ts` (offline, fetch stubbed). Fixed its own broken 404 link. 49/49 tests. Credits: 6.65 → 10.69 of 50. | see git log |
| 2026-12-02 10:01–10:04 | Kiro CLI 3.0.0, `--no-interactive --trust-all-tools --trust-workspace` | static-publish follow-up F1–F7 | Added R17–R20/F1–F7 to the spec. `cachedFetch` retries + process-wide fetch policy (publish only: 10 s, 2 retries, 500/1500 ms backoff; live server unchanged), `OFF AIR <page> <lang>: <reason>` stderr lines, `test/fetch-retries.test.ts`; static viewer help line links the `.txt`/SMS snapshots instead of claiming `curl $HOST/NNN`; README Live / MCP / publish sections. Trigger: the first Actions run published page 300 as OFF AIR. 57/57 tests. Credits: 10.69 → 14.27 of 50. | see git log |
| 2026-12-02 10:17–10:20 | Kiro CLI 3.0.0, `--no-interactive --trust-all-tools --trust-workspace` | content-polish spec + tasks | New `.kiro/specs/content-polish`. Page 666 rewritten with generic, brand-free dead-tech epitaphs in EN and natural MSA (no real product/company names, for the demo-video trademark rule); page 200 heading made generic (`WORLD NEWS` / `أخبار العالم`) while the feed's Source attribution line stays. Arabic fastext fixed to read right to left (label-then-number order, `dir="rtl"` on row 23, right-aligned in text); English byte-identical. Regenerated the affected 200 snapshot fixtures through the real renderer. New `test/content.test.ts` (banned-marks check, fastext order/width/dir). 63/63 tests. Credits: 14.27 → 18.56 of 50. | see git log |

Raw prompts and console logs for the Dec 2 sessions are in [`kiro-sessions/`](kiro-sessions).

## By hand (not Kiro), Dec 2
- Fixed the session dates Kiro wrote into this log (it guessed 2026-11-27 from file mtimes) and wrote these two rows from the saved session logs.
- `DEPLOY.md`: added the missing `sdk: docker` line to the Hugging Face front-matter.
- README: corrected the `npm run publish` default-base sentence and the spec list Kiro wrote.
- Enabled GitHub Pages (source: GitHub Actions) and set the repo homepage with `gh`; git commits/pushes.

## Hooks
- `validate-grid.json` (PostFileSave) — re-renders all pages, blocks 40x24 overflow.
- `turn-end-check.json` (Stop) — tests + README page-map sync.
- Legacy `*.kiro.hook` (IDE 0.x format) kept for comparison; remove once v1 hooks verified in Kiro.

## PBT bugs caught
- (record each: property, counterexample, fix commit)
- Session 2: no property failures; the bugs Kiro fixed were in example-based tests (orphan item `time: ''` vs `undefined`, a fetch stub that returned the wrong fixture).
