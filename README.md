# TELETEXT 666 — Ceefax rises from the grave

Teletext, resurrected for the networks that still fail. Live, useful data rendered as **40×24 bilingual (English / العربية) teletext pages**, each under ~1 KB, reachable by browser, `curl`, or SMS.

## Live

The static site is published hourly by GitHub Actions: **https://barood-labs.github.io/teletext666/** — open it in a browser for the CRT viewer (type any 3-digit page number).

The static host has no content negotiation, so plain text lives at fixed snapshot paths:

```
curl https://barood-labs.github.io/teletext666/en/400.txt
curl https://barood-labs.github.io/teletext666/ar/400.txt
curl https://barood-labs.github.io/teletext666/sms/en/888.txt
```

Static pages use the default city (Amman). `?city=` and the SMS query endpoint only exist on the full server below.

## Localhost (full server)

Node ≥ 22.18 (runs TypeScript directly, zero dependencies).
```
npm start      # server on :6660
```
```
curl localhost:6660/400?city=gaza      # prayer times, plain text (content negotiation)
curl localhost:6660/ar/300?city=amman   # Arabic weather, right-aligned
curl "localhost:6660/sms?body=P888"    # SMS-sized quake alerts
```
Open `http://localhost:6660/100` in a browser for the CRT viewer. `?city=` accepts boise · london · amman · cairo · gaza · beirut.

Other commands:
```
npm test       # unit + property tests (grid limits, no word loss, digits survive bidi)
npm run check  # render every page EN+AR and verify 40x24
npm run page -- 400 ar
```

## Page map
| Page | English | العربية |
|---|---|---|
| 100 | Index | الفهرس |
| 101 | About | عن الخدمة |
| 200 | News (BBC World / BBC Arabic RSS, Page Editor) | الأخبار |
| 300 | Weather (Open-Meteo) | الطقس |
| 400 | Prayer times (Aladhan) | مواقيت الصلاة |
| 666 | Graveyard | المقبرة |
| 888 | Quake alerts (USGS) | تنبيهات |

## teletext-mcp (read-only MCP server)

`npm run mcp` starts `teletext-mcp`, a read-only Model Context Protocol server on stdio. It serves pre-rendered snapshots from a directory (`--snapshots <dir>`, or `TELETEXT_SNAPSHOTS`, default `site/`) and exposes exactly one tool:

- **`get_page`** — arguments `{ page: "300", lang: "en" | "ar" }`; returns the raw 40×24 text with subpages separated by a 40-dash line.

It never fetches the network and never writes. Errors come back as structured content with one of six codes: `MISSING_FIELD`, `INVALID_PAGE`, `UNSUPPORTED_LANG`, `UNKNOWN_PAGE`, `SNAPSHOT_UNAVAILABLE`, `GRID_INVALID`.

In this repo it is registered in [`.kiro/settings/mcp.json`](.kiro/settings/mcp.json) as server `teletext`, pointing at `test/fixtures/snapshots`.

## Headless Page Editor / publish

`npm run publish` (`node src/publish.ts`, defaults `--out site --base /`; the Pages workflow passes `--base /teletext666/`) renders every page × {en, ar} through the live pipeline and the Page Editor, then writes the static site: CRT viewers, `en/<NNN>.txt` / `ar/<NNN>.txt` snapshots, `sms/<lang>/<NNN>.txt` parts, `manifest.json`, and the P404 page.

The publish run uses a longer fetch policy (10 s timeout, 2 retries) for CI egress; a feed that still fails becomes an OFF AIR page and logs one stderr line `OFF AIR <page> <lang>: <reason>` — the run never crashes. Every written snapshot is then validated through the teletext-mcp `readPage` core (the MCP validation gate); the run exits non-zero if any snapshot is missing or grid-invalid.

`.github/workflows/pages.yml` runs `npm test` → `npm run check` → publish → deploy on every push to `main`, hourly at minute 17, and on manual dispatch. No secrets.

For the Docker / Hugging Face Space option (full live server, content negotiation, `/sms?body=`), see [DEPLOY.md](DEPLOY.md). That option is **not deployed yet** — only the static GitHub Pages site is live.

## Built with Kiro
See [`.kiro/`](.kiro): steering (product, tech, teletext rules, bilingual), specs (page-renderer, feed-editor, text-gateway, teletext-mcp, static-publish) with EARS requirements, design and tasks, agent hooks (grid validation on save, test + README page-map check at turn end), and `settings/mcp.json` registering our own MCP server. Every Kiro session, what it produced and what was fixed by hand is in [KIRO_LOG.md](KIRO_LOG.md); raw prompts and console logs for the Dec 2 sessions are in [`kiro-sessions/`](kiro-sessions).

## License
MIT
