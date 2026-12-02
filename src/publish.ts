// Headless Page Editor run: render every page x lang via the live pipeline
// and write a base-path aware static site (viewers + txt/sms snapshots + manifest).
import { mkdirSync, copyFileSync, readFileSync, writeFileSync } from 'node:fs';
import { render, type Lang, type PageSource } from './grid.ts';
import { toHtml, toSms, toText } from './format.ts';
import { PAGES, getPage } from './pages/index.ts';
import { readPage, type ReadResult } from './mcp/core.ts';
import { setFetchPolicy } from './feeds/fetch.ts';
import { getOffAirReason } from './pages/live.ts';

export interface PublishOpts { out: string; base: string }
export interface PublishReport {
  out: string; base: string; generatedAt: string;
  pages: { num: number; titleEn: string; titleAr: string; subpagesEn: number; subpagesAr: number; offAirEn: boolean; offAirAr: boolean }[];
  failures: { page: string; lang: Lang; code: string; message: string }[];
}

const OFF_AIR = new Set(['OFF AIR', 'خارج البث']);
const isOffAir = (src: PageSource) => OFF_AIR.has(src.title);

const p404 = (base: string): string => {
  const src: PageSource = { num: 404, lang: 'en', title: 'NOT FOUND', lines: [
    '{r}PAGE NOT FOUND', '', '{w}This page number is not in the magazine.', '', '{c}Try 100 for the index.', '',
    '{w}Available: 100 101 200 300 400 666 888',
  ] };
  const html = toHtml(render(src), undefined, base);
  return html.replace(/<p class="help">[\s\S]*?<\/p>/,
    `<p class="help">Page not in magazine · <a href="${base}100/">P100 Index</a></p>`);
};

export async function publish(opts: PublishOpts): Promise<PublishReport> {
  const { out, base } = opts;
  const b = base.endsWith('/') ? base : base + '/';
  mkdirSync(`${out}/en`, { recursive: true });
  mkdirSync(`${out}/ar`, { recursive: true });
  mkdirSync(`${out}/sms/en`, { recursive: true });
  mkdirSync(`${out}/sms/ar`, { recursive: true });
  mkdirSync(`${out}/static`, { recursive: true });

  const report: PublishReport = { out, base: b, generatedAt: new Date().toISOString(), pages: [], failures: [] };
  for (const num of Object.keys(PAGES).map(Number)) {
    const entry: PublishReport['pages'][number] = { num, titleEn: PAGES[num].en, titleAr: PAGES[num].ar, subpagesEn: 0, subpagesAr: 0, offAirEn: false, offAirAr: false };
    for (const lang of ['en', 'ar'] as Lang[]) {
      const src = await getPage(num, lang); // OFF AIR page on feed failure (R2)
      if (lang === 'en') entry.offAirEn = isOffAir(src);
      else entry.offAirAr = isOffAir(src);
      // follow-up R18: one stderr line per OFF AIR page so the Actions log explains it
      if (isOffAir(src)) {
        const reason = getOffAirReason(lang, num) ?? 'unknown';
        console.error(`OFF AIR ${num} ${lang}: ${reason}`);
      }
      const page = render(src);
      entry[`subpages${lang === 'en' ? 'En' : 'Ar'}` as 'subpagesEn' | 'subpagesAr'] = page.subpages.length;
      const dir = lang === 'ar' ? `${out}/ar/${num}` : `${out}/${num}`;
      mkdirSync(dir, { recursive: true });
      writeFileSync(`${dir}/index.html`, toHtml(page, undefined, b));
      writeFileSync(`${out}/${lang}/${num}.txt`, toText(page));
      writeFileSync(`${out}/sms/${lang}/${num}.txt`, toSms(page).join('\n---\n') + '\n');
    }
    report.pages.push(entry);
  }

  writeFileSync(`${out}/index.html`,
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta http-equiv="refresh" content="0; url=./100/"><link rel="canonical" href="./100/"><title>TELETEXT 666</title></head><body><p><a href="./100/">P100 Index</a></p></body></html>\n`);
  copyFileSync('public/crt.css', `${out}/static/crt.css`);
  copyFileSync('public/remote.js', `${out}/static/remote.js`);
  writeFileSync(`${out}/404.html`, p404(b));
  writeFileSync(`${out}/manifest.json`, JSON.stringify(report, null, 2) + '\n');

  // deploy gate (R9): every snapshot must validate through the mcp core
  for (const p of report.pages) {
    for (const lang of ['en', 'ar'] as Lang[]) {
      const res: ReadResult = readPage(out, { page: String(p.num), lang }, (f) => readFileSync(f, 'utf8'));
      if (!res.ok) report.failures.push({ page: String(p.num), lang, code: res.code!, message: res.message! });
    }
  }
  return report;
}

if (import.meta.main) {
  // Follow-up R17: publish runs from CI runners with occasionally flaky egress
  // (4 s timeouts / transient 429s). Use a longer timeout and retry with a
  // short backoff — the live server keeps the 4 s / no-retry defaults.
  setFetchPolicy({ timeout: 10000, retries: 2, backoff: [500, 1500] });
  const args = process.argv.slice(2);
  const flag = (name: string, dflt: string) => { const i = args.indexOf(name); return i >= 0 && args[i + 1] ? args[i + 1] : dflt; };
  const report = await publish({ out: flag('--out', 'site'), base: flag('--base', '/') });
  if (report.failures.length) {
    for (const f of report.failures) console.error(`${f.code} ${f.lang}/${f.page}.txt: ${f.message}`);
    process.exit(1);
  }
  console.log(`${report.pages.length} pages x 2 langs -> ${report.out} (base ${report.base}, all snapshots valid)`);
}
