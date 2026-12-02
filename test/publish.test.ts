import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { render, type Lang } from '../src/grid.ts';
import { toHtml, toText } from '../src/format.ts';
import { PAGES, getPage } from '../src/pages/index.ts';
import { publish } from '../src/publish.ts';
import { readPage } from '../src/mcp/core.ts';
import { resetCache } from '../src/feeds/fetch.ts';

const BASE = '/teletext666/';
const NUMS = Object.keys(PAGES).map(Number);
const LANGS: Lang[] = ['en', 'ar'];

test('publish (offline, fetch failing): every expected file exists for every page/lang (R1-R4)', async () => {
  const orig = globalThis.fetch;
  globalThis.fetch = (() => Promise.reject(new Error('offline'))) as typeof fetch;
  resetCache();
  const out = mkdtempSync(join(tmpdir(), 'tt-publish-'));
  try {
    const report = await publish({ out, base: BASE });
    assert.equal(report.failures.length, 0, 'no validation failures');
    for (const num of NUMS) {
      assert.ok(existsSync(join(out, String(num), 'index.html')), `viewer en/${num}`);
      assert.ok(existsSync(join(out, 'ar', String(num), 'index.html')), `viewer ar/${num}`);
      assert.ok(existsSync(join(out, 'static', 'crt.css')), 'copied css');
      for (const lang of LANGS) {
        assert.ok(existsSync(join(out, lang, `${num}.txt`)), `snapshot ${lang}/${num}.txt`);
        assert.ok(existsSync(join(out, 'sms', lang, `${num}.txt`)), `sms ${lang}/${num}.txt`);
      }
    }
    assert.ok(existsSync(join(out, 'index.html')), 'root redirect');
    assert.ok(existsSync(join(out, '404.html')), '404 page');
    assert.ok(existsSync(join(out, 'manifest.json')), 'manifest');
    assert.ok(existsSync(join(out, 'static', 'remote.js')), 'copied js');

    // a failing feed still produces the OFF AIR page, never a crash (R2)
    for (const num of [200, 300, 400, 888]) {
      const en = readFileSync(join(out, 'en', `${num}.txt`), 'utf8');
      const ar = readFileSync(join(out, 'ar', `${num}.txt`), 'utf8');
      assert.match(en + ar, /OFF AIR|خارج البث/, `P${num} renders OFF AIR offline`);
    }
    const p200 = report.pages.find((p) => p.num === 200)!;
    assert.equal(p200.offAirEn, true);
    assert.equal(p200.offAirAr, true);
    assert.equal(report.pages.find((p) => p.num === 100)!.offAirEn, false, 'static page never off air');
  } finally {
    globalThis.fetch = orig;
    resetCache();
  }
});

test('publish: txt snapshots equal toText output and pass readPage (R4, R9)', async () => {
  const orig = globalThis.fetch;
  globalThis.fetch = (() => Promise.reject(new Error('offline'))) as typeof fetch;
  resetCache();
  const out = mkdtempSync(join(tmpdir(), 'tt-publish-'));
  try {
    await publish({ out, base: BASE });
    const reader = (p: string) => readFileSync(p, 'utf8');
    for (const num of NUMS) {
      for (const lang of LANGS) {
        const res = readPage(out, { page: String(num), lang }, reader);
        assert.equal(res.ok, true, `${lang}/${num}.txt: ${res.code} ${res.message}`);
        assert.ok((res as { subpages: number }).subpages >= 1, 'at least one subpage');
        const raw = reader(join(out, lang, `${num}.txt`));
        assert.match(raw, /^P\d{3}/, 'txt starts with teletext header');
        assert.ok(raw.endsWith('\n'), 'txt ends with newline');
      }
    }
    // static page 100 en is deterministic: file bytes == toText(render(source))
    const expected = toText(render(await getPage(100, 'en')));
    assert.equal(readFileSync(join(out, 'en', '100.txt'), 'utf8'), expected);
    // sms = toSms parts joined with \n---\n
    const sms = readFileSync(join(out, 'sms', 'en', '100.txt'), 'utf8');
    assert.ok(sms.length > 0);
    assert.ok(!sms.endsWith('\n---\n'), 'joined, not trailing separator');
  } finally {
    globalThis.fetch = orig;
    resetCache();
  }
});

test('publish: HTML and 404 reference the base; manifest valid (R4-R8)', async () => {
  const orig = globalThis.fetch;
  globalThis.fetch = (() => Promise.reject(new Error('offline'))) as typeof fetch;
  resetCache();
  const out = mkdtempSync(join(tmpdir(), 'tt-publish-'));
  try {
    await publish({ out, base: BASE });
    const html = readFileSync(join(out, '200', 'index.html'), 'utf8');
    assert.ok(html.includes(`href="${BASE}static/crt.css"`), 'stylesheet under base');
    assert.ok(html.includes(`data-base="${BASE}"`), 'body data-base');
    assert.ok(html.includes(`src="${BASE}static/remote.js"`), 'script under base');
    assert.ok(html.includes(`href="${BASE}ar/200/"`), 'en viewer toggles to ar/200/ under base');
    const htmlAr = readFileSync(join(out, 'ar', '200', 'index.html'), 'utf8');
    assert.ok(htmlAr.includes(`href="${BASE}200/"`), 'ar viewer toggles to 200/ under base');
    const nf = readFileSync(join(out, '404.html'), 'utf8');
    assert.ok(nf.includes(`href="${BASE}100/"`), '404 links to index via base');
    assert.match(nf, /P404/, 'teletext-style 404');
    const idx = readFileSync(join(out, 'index.html'), 'utf8');
    assert.ok(idx.includes('./100/'), 'root redirect to ./100/');
    const manifest = JSON.parse(readFileSync(join(out, 'manifest.json'), 'utf8'));
    assert.equal(manifest.base, BASE);
    assert.ok(!Number.isNaN(Date.parse(manifest.generatedAt)), 'ISO generatedAt');
    assert.deepEqual(manifest.pages.map((p: { num: number }) => p.num).sort(), [...NUMS].sort());
    assert.equal(manifest.pages.length, NUMS.length);
    const p200 = manifest.pages.find((p: { num: number }) => p.num === 200);
    assert.equal(p200.titleEn, 'News');
    assert.equal(p200.titleAr, 'الأخبار');
  } finally {
    globalThis.fetch = orig;
    resetCache();
  }
});

test('toHtml default base "/" keeps the live server output (R6)', async () => {
  const page = render(await getPage(100, 'en'));
  const html = toHtml(page);
  assert.ok(html.includes('href="/static/crt.css"'), 'default stylesheet path unchanged');
  assert.ok(html.includes('data-base="/"'), 'default data-base');
  assert.ok(html.includes('href="/ar/100"'), 'en default toggle /ar/100');
  assert.ok(html.includes('curl $HOST/100'), 'server help line keeps the curl hint');
  assert.ok(!html.includes('100.txt'), 'no txt links on the server output');
  const htmlAr = toHtml(render(await getPage(100, 'ar')));
  assert.ok(htmlAr.includes('href="/100"'), 'ar default toggle /100');
  assert.ok(htmlAr.includes('curl $HOST/100'), 'ar server help line keeps the curl hint');
});

test('toHtml base !== "/" swaps the curl hint for txt/sms snapshot links (follow-up R19)', async () => {
  const page = render(await getPage(200, 'en'));
  const html = toHtml(page, undefined, BASE);
  assert.ok(!html.includes('curl $HOST'), 'no content negotiation advertised on static hosting');
  assert.ok(html.includes(`plain text: <a href="${BASE}en/200.txt">${BASE}en/200.txt</a>`), 'plain text snapshot link');
  assert.ok(html.includes(`<a href="${BASE}sms/en/200.txt">sms/en/200.txt</a>`), 'sms snapshot link');
  const htmlAr = toHtml(render(await getPage(400, 'ar')), undefined, BASE);
  assert.ok(htmlAr.includes(`plain text: <a href="${BASE}ar/400.txt">${BASE}ar/400.txt</a>`), 'ar plain text snapshot link');
  assert.ok(htmlAr.includes(`<a href="${BASE}sms/ar/400.txt">sms/ar/400.txt</a>`), 'ar sms snapshot link');
});

test('toHtml base "/" and base "/teletext666" normalise trailing slashes in snapshot links', async () => {
  const page = render(await getPage(100, 'en'));
  const html = toHtml(page, undefined, '/teletext666');
  assert.ok(html.includes(`href="/teletext666/en/100.txt"`), 'no double slash when base lacks a trailing slash');
});

test('publish: OFF AIR pages log one stderr line naming the reason (follow-up R18)', async () => {
  const orig = globalThis.fetch;
  globalThis.fetch = (() => Promise.reject(new Error('network down'))) as typeof fetch;
  resetCache();
  const lines: string[] = [];
  const origErr = console.error;
  console.error = ((...a: unknown[]) => { lines.push(a.join(' ')); }) as typeof console.error;
  const out = mkdtempSync(join(tmpdir(), 'tt-publish-'));
  try {
    await publish({ out, base: BASE });
    assert.ok(lines.some((l) => /^OFF AIR 300 en: /.test(l)), `en weather reason logged: ${lines.join(' | ')}`);
    assert.ok(lines.some((l) => /^OFF AIR 300 ar: /.test(l)), 'ar weather reason logged');
    assert.ok(lines.some((l) => /^OFF AIR 200 en: /.test(l)), 'news reason logged');
    assert.ok(lines.filter((l) => l.startsWith('OFF AIR')).length >= 8, 'one line per feed page x lang');
    for (const l of lines) assert.ok(!/https?:\/\//.test(l), `no URLs in log line: ${l}`);
  } finally {
    console.error = origErr;
    globalThis.fetch = orig;
    resetCache();
  }
});
