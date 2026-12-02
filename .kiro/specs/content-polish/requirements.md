# Requirements: content-polish

## US1 — No third-party marks on our own pages
As the publisher, I want our own composed pages free of real product, company or brand names, so the demo video shows no trademarks and we keep the graveyard homage generic.
- R1: WHEN page 666 renders (EN or AR) THE SYSTEM SHALL list only generic, original dead-tech phrases and SHALL NOT name any real product, company or brand.
- R2: WHEN page 666 renders THE SYSTEM SHALL keep the generic tombstone "Teletext 1974-????" line and the "...but one of them climbed back out." ending (AR: the existing "...لكن التيليتكست نهض من قبره.").
- R3: WHEN the AR graveyard list renders THE SYSTEM SHALL use natural Modern Standard Arabic phrases, not transliterations of the English lines.
- R4: WHEN page 200 renders THE SYSTEM SHALL title the page with a generic heading ("WORLD NEWS" / "أخبار العالم") and SHALL NOT carry any brand name in the heading or body headlines.
- R5: WHEN any live page renders THE SYSTEM SHALL keep the small data-source attribution line (e.g. "Source: BBC World" / "المصدر: BBC Arabic") unchanged, as required by the feed terms. Other pages' attribution lines SHALL NOT be touched.
- R6: WHEN pages 100, 101 or 666 render (EN or AR, offline) THE SYSTEM SHALL NOT show the marks Ceefax, GeoCities, Flash, Vine, Google, Internet Explorer, BBC, بي بي سي.
- R7: WHEN page 200 renders from the live feed fixtures THE SYSTEM SHALL contain "BBC" only in the final Source line, and "بي بي سي" not at all.

## US2 — Arabic fastext bar reads right to left
As an Arabic reader, I want the fastext bar (row 23) to read correctly right to left, so navigation labels and numbers are in the right order.
- R8: WHEN lang is 'ar' THE SYSTEM SHALL lay out the fastext bar with logical order label-then-number per item, first item first: `{r}فهرس 100 {g}طقس 300 {y}صلاة 400 {c}تنبيه 888`, within 40 visible columns.
- R9: WHEN lang is 'ar' THE SYSTEM SHALL set `dir="rtl"` on the HTML row 23 (like the body rows).
- R10: WHEN lang is 'ar' THE SYSTEM SHALL right-align the fastext row in the text output, like Arabic body rows.
- R11: WHEN lang is 'en' THE SYSTEM SHALL keep the fastext bar and all EN text/HTML output byte-identical to before.

## US3 — Verification
As the maintainer, I want automated checks for both changes, so regressions are caught.
- R12: THE SYSTEM SHALL test the banned-marks list against the rendered text of pages 100, 101, 666 (EN and AR, offline) and the heading of page 200 built from the existing BBC fixtures.
- R13: THE SYSTEM SHALL test that the AR fastext bar starts with an Arabic letter (not a digit), shows items in logical order 100, 300, 400, 888 each preceded by its Arabic label, and stays ≤ 40 visible columns.
- R14: THE SYSTEM SHALL test that toHtml gives the last row `dir="rtl"` only for ar pages, and toText right-aligns row 23 only for ar pages, with EN output unchanged.
