# Requirements: teletext-mcp

## US1 — Read-only MCP access to teletext pages
As an AI client (IDE, agent, assistant), I want an MCP server that serves pre-rendered teletext pages over stdio, so I can read TELETEXT 666 content without a browser, HTTP or any write access.
- R1: THE SYSTEM SHALL speak MCP over stdio using newline-delimited JSON-RPC 2.0 with zero runtime dependencies.
- R2: THE SYSTEM SHALL support `initialize` (replying with protocolVersion `2025-06-18` and serverInfo name `teletext-mcp`), the `notifications/initialized` notification (no response), `tools/list`, `tools/call` and `ping`.
- R3: WHEN a request names an unknown method THE SYSTEM SHALL reply with JSON-RPC error `-32601`.
- R4: WHEN an input line is not valid JSON THE SYSTEM SHALL reply with JSON-RPC error `-32700` (id null).
- R5: THE SYSTEM SHALL expose exactly ONE tool, `get_page`, whose input is `{page: string of exactly 3 digits, lang: "en" | "ar"}`, and SHALL NOT offer any write, publish or file-path-taking tool.

## US2 — Snapshot-only data source
As a server operator, I want the tool to read only pre-rendered snapshots, so the MCP surface can never trigger a live feed fetch, a render, or a write.
- R6: THE SYSTEM SHALL read snapshots from a directory given by CLI arg `--snapshots <dir>`, else env `TELETEXT_SNAPSHOTS`, else `site` relative to the repo root.
- R7: THE SYSTEM SHALL expect layout `<dir>/<lang>/<num>.txt` (e.g. `site/en/200.txt`) whose content is exactly what `src/format.ts` `toText()` produces: subpages separated by a blank line, a 40-dash line, and a blank line.
- R8: THE SYSTEM SHALL NOT fetch feeds, render live pages, or write files under any input.

## US3 — Validation and stable error codes
As a client, I want distinct stable error codes, so I can branch on failures without parsing prose.
- R9: WHEN the request lacks `page` or `lang` THE SYSTEM SHALL return tool result `MISSING_FIELD`.
- R10: WHEN `page` is not exactly 3 digits or names a number outside 100–899 THE SYSTEM SHALL return `INVALID_PAGE`.
- R11: WHEN `lang` is neither `en` nor `ar` THE SYSTEM SHALL return `UNSUPPORTED_LANG`.
- R12: WHEN the page number is valid but absent from the `PAGES` map in `src/pages/index.ts` THE SYSTEM SHALL return `UNKNOWN_PAGE`.
- R13: WHEN the page is known but its snapshot file is missing or unreadable THE SYSTEM SHALL return `SNAPSHOT_UNAVAILABLE`.
- R14: WHEN any subpage has more than 24 rows, or any row more than 40 visible columns (harakat are zero-width, per `grid.ts` `visibleWidth`) THE SYSTEM SHALL return `GRID_INVALID` naming the subpage/row and the measured width or row count, and SHALL NOT truncate to force a fit.
- R15: THE SYSTEM SHALL report every error as a tool result with `isError: true` and `structuredContent: {code, message}`, and no error message SHALL leak an absolute filesystem path.

## US4 — Success shape and determinism
As a client, I want a self-describing success result, so one call gives me the text plus metadata.
- R16: WHEN the page resolves THE SYSTEM SHALL return `content: [{type: "text", text}]` plus `structuredContent: {page, lang, title, subpages, text}`, where `title` comes from the `PAGES` map and `text` is the snapshot content.
- R17: WHEN identical requests are repeated THE SYSTEM SHALL return identical results, and snapshot bytes SHALL remain unchanged (the server is read-only).
