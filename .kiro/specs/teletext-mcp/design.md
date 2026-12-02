# Design: teletext-mcp

## Components
- `src/mcp/core.ts` — pure logic, no `process`/`fs` access: `validateRequest`, `splitSubpages`, `validateGrid`, `readPage(dir, args, read)`, `handleMessage(msg, ctx)`. File access is injected as `ctx.read(path)`, so tests run against in-memory or fixture files.
- `src/mcp/server.ts` — stdio entry point. `readline` on stdin; one JSON line per response to stdout; all logging to stderr. Resolves the snapshot dir: `--snapshots <dir>` > `TELETEXT_SNAPSHOTS` > `site` at the repo root (derived from the module URL).
- Registration: `.kiro/settings/mcp.json` → `{"mcpServers":{"teletext":{command "node", args ["src/mcp/server.ts","--snapshots","test/fixtures/snapshots"]}}}`; `package.json` script `"mcp"`.

## Data flow
```
stdin line ─► JSON.parse ─► handleMessage(msg, ctx)
                                ├─ initialize  ─► {protocolVersion, capabilities, serverInfo}
                                ├─ ping        ─► {}
                                ├─ tools/list ─► [get_page]
                                └─ tools/call ─► validateRequest ─► readPage ─► validateGrid ─► success | error
ctx.read = fs.readFileSync bounded to `<dir>/<lang>/<num>.txt`
```
`readPage` consults the `PAGES` map (imported from `src/pages/index.ts`) for the title and the known-page check; it never calls a page builder, so no feed or render code executes (R8).

## JSON-RPC message shapes
- initialize →
  ```json
  {"jsonrpc":"2.0","id":1,"result":{"protocolVersion":"2025-06-18","capabilities":{"tools":{}},"serverInfo":{"name":"teletext-mcp","version":"0.1.0"}}}
  ```
- `notifications/initialized` — notification (no `id`) → no output at all.
- ping → `{"jsonrpc":"2.0","id":2,"result":{}}`
- tools/list → `{"tools":[{"name":"get_page","description":"Fetch a pre-rendered teletext page (EN/AR) from snapshots","inputSchema":{"type":"object","properties":{"page":{"type":"string","pattern":"^\\d{3}$","description":"3-digit page number, 100-899"},"lang":{"type":"string","enum":["en","ar"],"description":"Language of the snapshot"}},"required":["page","lang"]}}]}` — exactly one tool (R5).
- tools/call success →
  ```json
  {"jsonrpc":"2.0","id":3,"result":{"content":[{"type":"text","text":"P200 …"}],
   "structuredContent":{"page":"200","lang":"en","title":"News","subpages":1,"text":"…"}}}
  ```
- tools/call domain error →
  ```json
  {"jsonrpc":"2.0","id":4,"result":{"content":[{"type":"text","text":"Unknown page: 150"}],
   "structuredContent":{"code":"UNKNOWN_PAGE","message":"Unknown page: 150"},"isError":true}}
  ```
- unknown method (request with id) → `{"jsonrpc":"2.0","id":5,"error":{"code":-32601,"message":"Method not found"}}`
- unparseable line (in `server.ts`) → `{"jsonrpc":"2.0","id":null,"error":{"code":-32700,"message":"Parse error"}}`
- Unknown tool name in `tools/call` → JSON-RPC `-32602` (it is a malformed call, not a page error).

## Error table
| Code | Condition | Message (no absolute paths) |
|---|---|---|
| `MISSING_FIELD` | `page` or `lang` absent | `Missing required field: page` |
| `INVALID_PAGE` | page not `^\d{3}$` or value outside 100–899 | `Invalid page: "099"` |
| `UNSUPPORTED_LANG` | lang not `en`/`ar` | `Unsupported language: fr` |
| `UNKNOWN_PAGE` | valid number, not in `PAGES` | `Unknown page: 150` |
| `SNAPSHOT_UNAVAILABLE` | known page, file missing/unreadable/empty | `No snapshot for 101 (en)` |
| `GRID_INVALID` | row > 40 visible cols or subpage > 24 rows | `ar/300.txt: subpage 1 row 5 is 41 columns (max 40)` / `… subpage 1 has 25 rows (max 24)` |

Validation order: `MISSING_FIELD` → `INVALID_PAGE` → `UNSUPPORTED_LANG` → `UNKNOWN_PAGE` → `SNAPSHOT_UNAVAILABLE` → `GRID_INVALID` (a 3-digit numeric `lang` still fails `INVALID_PAGE` first, as page is validated before lang).

## Grid validation
`splitSubpages(text)`: strip one trailing newline, split on `\n\n-{40}\n\n`, each part split on `\n` = one subpage. `validateGrid(subpages)` walks subpages (1-based) and rows (1-based), measuring `visibleWidth` (harakat + `{c}` colour tags are zero-width). First violation wins (subpage index, row index, measured width, or total row count). Never truncates or pads (R14).

## Read-only guarantee
The only filesystem operation is `ctx.read` resolving `<dir>/<lang>/<num>.txt` via `path.join`; the page number is already validated as `^\d{3}$` and the lang as `en|ar`, so no traversal string can reach a path. Snapshot bytes are never modified; `readPage` returns fresh parsed output each call but identical input bytes give identical results (R17).

## Correctness properties (property-based, seeded via `test/prop.ts`)
- **Total + classified**: for random (page, lang) strings drawn from digits/letters/lengths 0–5, `handleMessage` never throws and yields either a success (`structuredContent.text` present) or exactly one of the six domain codes.
- **Determinism**: the same call twice gives deep-equal results; the error/success class depends only on the input.
- **Idempotent filesystem**: fixture file hashes before and after a full test run are equal (no writes anywhere in the server).
- **Boundary**: a row of exactly 40 visible columns (with Arabic harakat and Western digits) and a subpage of exactly 24 rows are accepted; 41 columns or 25 rows are rejected as `GRID_INVALID`.
