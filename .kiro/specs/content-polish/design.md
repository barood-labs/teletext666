# Design: content-polish

## US1 — De-branded pages
- `graveyard(lang)` — `src/pages/static.ts`. The `dead` array becomes two parallel arrays of generic phrases (EN strings; AR written as natural MSA, not translations of the EN). EN list: "the plug-in that ran every website", "the RSS reader we all used", "the old default browser", "the free homepage village", "six-second video loops", plus the generic tombstone "Teletext 1974-????". Ending line unchanged (R2). Widths are short enough that grid `wrap` never splits a tombstone.
- `news(lang, q)` — `src/pages/live.ts`. Only the heading line changes: EN `{y}WORLD NEWS`, AR `{y}أخبار العالم`. The source line (`Source: ${source}` / `المصدر: ${source}`) and every other page's attribution line is untouched (R5); OFF AIR pages still name the live source per R19 of feed-editor.
- Because EN/AR 200 snapshots are byte-reproducible from the renderer + BBC fixtures at 12:00Z, `test/fixtures/snapshots/{en,ar}/200.txt` are regenerated through the real pipeline. The deliberately invalid synthetic fixtures `ar/300.txt` (41-col row) and `ar/400.txt` (25 rows) contain no fastext row and are left exactly as they are — still invalid in the same way.

## US2 — RTL fastext
- `fastext(lang)` — `src/grid.ts`. AR branch becomes `'{r}فهرس 100 {g}طقس 300 {y}صلاة 400 {c}تنبيه 888'` (35 visible columns). Logical order is label, number; the browser's bidi algorithm plus the row's `dir="rtl"` puts the first item rightmost, matching the reading order. EN branch is untouched.
- `toText` — `src/format.ts`. The right-align condition widens from `idx > 0 && idx < 23` to `idx > 0` so row 23 is right-aligned on ar pages. EN output: `rtl` is false, so bytes are identical.
- `toHtml` — `src/format.ts`. The row-div `dir="rtl"` condition widens the same way, so the last row of an ar page is RTL. EN pages never emit `dir="rtl"`.

## Tests — `test/content.test.ts`
- Banned marks (`Ceefax`, `GeoCities`, `Flash`, `Vine`, `Google`, `Internet Explorer`, `BBC`, `بي بي سي`) must not appear in `toText(render(getPage(n, lang)))` for n ∈ {100, 101, 666}, lang ∈ {en, ar} (offline: static pages only).
- Page 200 from the BBC fixtures (stubbed `fetch`, `resetCache`): the heading row must be generic; every `BBC` occurrence in the rendered page must be on the Source line; `بي بي سي` must not appear at all.
- Fastext: AR starts with an Arabic letter, contains `فهرس 100`, `طقس 300`, `صلاة 400`, `تنبيه 888` in increasing order, ≤ 40 visible columns; EN fastext byte-identical (`'100 Index 300 Wthr 400 Pray 888 Alrt'`).
- HTML: last `<div class="row">` of an ar page carries `dir="rtl"`, an en page emits none.
- Text: ar page's row 23 is right-aligned (leading spaces, first visible char after trim is Arabic); en footer line equals the exact old bytes.

## Existing test updates
- `test/feeds.test.ts`: the two heading assertions move from `BBC WORLD NEWS` / `أخبار بي بي سي` to `WORLD NEWS` / `أخبار العالم` (R4 changes the expected rendering, not the coverage).
