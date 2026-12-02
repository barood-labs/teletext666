import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fastext, render, rows, stripTags, visibleWidth, type Lang } from '../src/grid.ts';
import { toHtml, toText } from '../src/format.ts';
import { getPage } from '../src/pages/index.ts';
import { news } from '../src/pages/live.ts';
import { resetCache } from '../src/feeds/fetch.ts';

const BANNED = ['Ceefax', 'GeoCities', 'Flash', 'Vine', 'Google', 'Internet Explorer', 'BBC', 'بي بي سي'];

// ---- US1: no third-party marks on our own pages ------------------------------

test('pages 100/101/666 (EN+AR, offline) carry no banned marks', async () => {
  for (const num of [100, 101, 666]) {
    for (const lang of ['en', 'ar'] as Lang[]) {
      const text = toText(render(await getPage(num, lang)));
      for (const mark of BANNED) {
        assert.ok(!text.includes(mark), `P${num} ${lang} contains "${mark}"`);
      }
    }
  }
});

test('page 666 keeps the generic tombstone and the climbed-back-out ending', async () => {
  const en = toText(render(await getPage(666, 'en')));
  assert.ok(en.includes('Teletext 1974-????'));
  assert.ok(en.includes('...but one of them climbed back out.'));
  const ar = toText(render(await getPage(666, 'ar')));
  assert.ok(ar.includes('التيليتكست 1974-????'));
  assert.ok(ar.includes('...لكن التيليتكست نهض من قبره.'));
  // the AR list is real MSA, not the English strings
  assert.ok(!ar.includes('the plug-in'));
});

test('page 200 heading is generic; BBC survives only in the Source line', async () => {
  const world = readFileSync(new URL('./fixtures/bbc-world.xml', import.meta.url), 'utf8');
  const arabic = readFileSync(new URL('./fixtures/bbc-arabic.xml', import.meta.url), 'utf8');
  const orig = globalThis.fetch;
  const stub = (body: string) => {
    globalThis.fetch = (() =>
      Promise.resolve({ ok: true, status: 200, text: async () => body, json: async () => ({}) } as unknown as Response)
    ) as typeof fetch;
  };
  try {
    resetCache();
    stub(world);
    const en = render(await news('en', new URLSearchParams()));
    resetCache();
    stub(arabic);
    const ar = render(await news('ar', new URLSearchParams()));

    for (const [page, heading, sourceMark] of [[en, 'WORLD NEWS', 'Source:'], [ar, 'أخبار العالم', 'المصدر:']] as const) {
      const rr = rows(page, 0).map(stripTags);
      const heading = rr[1];
      for (const mark of BANNED) assert.ok(!heading.includes(mark), `heading contains "${mark}": ${heading}`);
      if (page === en) assert.ok(heading.includes('WORLD NEWS'));
      else assert.ok(heading.includes('أخبار العالم'));
      // the banned brand may appear only on the final Source line
      const offenders = rr.filter((l) => l.includes('BBC') && !l.includes(sourceMark));
      assert.equal(offenders.length, 0, `BBC outside the Source line: ${offenders.join(' | ')}`);
      assert.ok(rr.some((l) => l.includes(sourceMark) && l.includes('BBC')), 'Source attribution line kept');
      // Arabic brand string never appears at all
      assert.ok(!rr.some((l) => l.includes('بي بي سي')));
      rr.forEach((l) => assert.ok(visibleWidth(l) <= 40, l));
    }
  } finally {
    globalThis.fetch = orig;
    resetCache();
  }
});

// ---- US2: Arabic fastext bar reads right to left ------------------------------

test('AR fastext: Arabic letter first, label before number, items in order, <= 40 cols', () => {
  const f = stripTags(fastext('ar'));
  // starts with an Arabic letter, not a digit
  assert.ok(/[\u0621-\u064A]/.test(f[0]), `starts with an Arabic letter: ${f}`);
  const items: [string, string][] = [['فهرس', '100'], ['طقس', '300'], ['صلاة', '400'], ['تنبيه', '888']];
  let prev = -1;
  for (const [label, num] of items) {
    const i = f.indexOf(`${label} ${num}`);
    assert.ok(i >= 0, `missing "${label} ${num}" in ${f}`);
    assert.ok(i > prev, `item ${label} out of logical order: ${f}`);
    prev = i;
  }
  assert.ok(visibleWidth(fastext('ar')) <= 40);
  // EN fastext is byte-identical
  assert.equal(stripTags(fastext('en')), '100 Index 300 Wthr 400 Pray 888 Alrt');
});

test('toHtml: last row has dir="rtl" only for ar pages', async () => {
  const lastRow = (html: string) => {
    const divs = html.match(/<div class="row"[^>]*>/g)!;
    return divs[divs.length - 1];
  };
  const en = toHtml(render(await getPage(100, 'en')));
  assert.ok(!lastRow(en).includes('dir="rtl"'), lastRow(en));
  assert.ok(!en.includes('dir="rtl"'));
  const ar = toHtml(render(await getPage(100, 'ar')));
  assert.ok(lastRow(ar).includes('dir="rtl"'), lastRow(ar));
});

test('toText: ar right-aligns row 23; en footer bytes unchanged', async () => {
  // single-subpage page so the footer is simply the last line
  const ar = toText(render(await getPage(101, 'ar')));
  const footer = ar.trimEnd().split('\n').at(-1)!;
  assert.ok(footer.startsWith(' '), `ar footer right-aligned: "${footer}"`);
  const trimmed = footer.trimStart();
  assert.ok(/[\u0621-\u064A]/.test(trimmed[0]), `ar footer starts with an Arabic label: "${trimmed}"`);
  assert.ok(trimmed.startsWith('فهرس 100'), `"${trimmed}"`);
  assert.equal(footer.length, 40, 'padded to the full 40 columns');

  const en = toText(render(await getPage(101, 'en')));
  const enFooter = en.trimEnd().split('\n').at(-1)!;
  assert.equal(enFooter, '100 Index 300 Wthr 400 Pray 888 Alrt', 'en footer byte-identical, no leading pad');
});
