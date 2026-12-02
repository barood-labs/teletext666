import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { spawn } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  handleMessage, readPage, splitSubpages, validateGrid, validateRequest, toolList, parseError, CODES,
  type Ctx,
} from '../src/mcp/core.ts';
import { visibleWidth, COLS, ROWS } from '../src/grid.ts';
import { rng } from './prop.ts';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const SNAP = join(ROOT, 'test/fixtures/snapshots');
const ctx: Ctx = { dir: SNAP, read: (p) => readFileSync(p, 'utf8') };

const call = (id: number, args: unknown) => handleMessage({ jsonrpc: '2.0', id, method: 'tools/call', params: { name: 'get_page', arguments: args } }, ctx) as any;
const result = (id: number, args: unknown) => call(id, args).result;
const codeOf = (id: number, args: unknown) => result(id, args).structuredContent.code as string;
const textOf = (id: number, args: unknown) => result(id, args).structuredContent.text as string;

// ---- domain error codes (R9-R14) -------------------------------------------
test('MISSING_FIELD: page or lang absent', () => {
  assert.equal(codeOf(1, { lang: 'en' }), 'MISSING_FIELD');
  assert.equal(codeOf(2, { page: '200' }), 'MISSING_FIELD');
  assert.equal(codeOf(3, {}), 'MISSING_FIELD');
  assert.equal(codeOf(4, null), 'MISSING_FIELD');
  assert.ok(result(1, { lang: 'en' }).isError === true);
  assert.equal(result(1, { lang: 'en' }).structuredContent.message, 'Missing required field: page');
});

test('INVALID_PAGE: not exactly 3 digits or outside 100-899', () => {
  for (const page of ['099', '900', '2000', '20', '2a0', 'abc', '66', '1000', '-12', '0.5', ' ']) {
    assert.equal(codeOf(1, { page, lang: 'en' }), 'INVALID_PAGE', page);
  }
  // 3 digits in range is not invalid
  assert.notEqual(codeOf(1, { page: '200', lang: 'en' }), 'INVALID_PAGE');
});

test('UNSUPPORTED_LANG: lang neither en nor ar', () => {
  for (const lang of ['fr', 'EN', 'ar ', '', 'arabic', 'en-Arabic']) {
    assert.equal(codeOf(1, { page: '200', lang }), 'UNSUPPORTED_LANG', lang);
  }
});

test('UNKNOWN_PAGE: valid number, not in the PAGES map', () => {
  for (const page of ['150', '500', '899', '667']) {
    assert.equal(codeOf(1, { page, lang: 'en' }), 'UNKNOWN_PAGE', page);
  }
  assert.match(result(1, { page: '150', lang: 'en' }).structuredContent.message, /150/);
});

test('SNAPSHOT_UNAVAILABLE: known page, missing snapshot (en/101)', () => {
  const r = result(1, { page: '101', lang: 'en' });
  assert.equal(r.structuredContent.code, 'SNAPSHOT_UNAVAILABLE');
  assert.equal(r.isError, true);
  assert.ok(!JSON.stringify(r).includes(SNAP), 'must not leak absolute paths');
  assert.ok(!JSON.stringify(r).includes(ROOT));
});

test('GRID_INVALID: 41-column row (ar/300)', () => {
  const r = result(1, { page: '300', lang: 'ar' });
  assert.equal(r.structuredContent.code, 'GRID_INVALID');
  const msg = r.structuredContent.message;
  assert.match(msg, /subpage 1 row 6 is 41 columns/);
});

test('GRID_INVALID: 25 rows (ar/400)', () => {
  const r = result(1, { page: '400', lang: 'ar' });
  assert.equal(r.structuredContent.code, 'GRID_INVALID');
  assert.match(r.structuredContent.message, /subpage 1 has 25 rows/);
});

// ---- validation helpers (R7, R14) -------------------------------------------
test('splitSubpages splits on blank + 40-dash + blank separator', () => {
  const two = 'A\n\n' + '-'.repeat(40) + '\n\nB';
  assert.deepEqual(splitSubpages(two), [['A'], ['B']]);
  const en100 = splitSubpages(readFileSync(join(SNAP, 'en/100.txt'), 'utf8'));
  assert.equal(en100.length, 2);
  for (const sub of en100) assert.equal(sub.length, ROWS);
});

test('validateGrid: exact 40/24 accepted, 41/25 rejected', () => {
  const forty = 'x'.repeat(COLS);
  const grid = Array.from({ length: ROWS }, () => forty);
  assert.equal(validateGrid([grid]), null);
  assert.equal(validateGrid(splitSubpages(readFileSync(join(SNAP, 'en/300.txt'), 'utf8'))), null);
  assert.equal(validateGrid(splitSubpages(readFileSync(join(SNAP, 'en/300.txt'), 'utf8'))), null);
  const ar300 = validateGrid(splitSubpages(readFileSync(join(SNAP, 'ar/300.txt'), 'utf8')))!;
  assert.deepEqual(ar300, { subpage: 1, row: 6, width: 41 });
  assert.ok(validateGrid(splitSubpages(readFileSync(join(SNAP, 'ar/400.txt'), 'utf8'))));
  assert.ok(validateGrid([['x'.repeat(COLS + 1)]]));
  assert.ok(validateGrid([Array.from({ length: ROWS + 1 }, () => 'x')]));
  assert.ok(validateGrid([['x'], ['x'.repeat(COLS + 1)]]));
});

// ---- success (R16) ----------------------------------------------------------
test('success EN: page 200 (news rendered from BBC fixture)', () => {
  const r = result(1, { page: '200', lang: 'en' });
  assert.equal(r.isError, undefined);
  assert.equal(r.structuredContent.page, '200');
  assert.equal(r.structuredContent.lang, 'en');
  assert.equal(r.structuredContent.title, 'News');
  assert.equal(r.structuredContent.subpages, 1);
  assert.ok(r.structuredContent.text.startsWith('P200'));
  assert.ok(r.structuredContent.text.includes('TELETEXT 666'));
  assert.ok(r.content[0].type === 'text' && r.content[0].text === r.structuredContent.text);
});

test('success AR: page 200, Western digits intact, logical order', () => {
  const r = result(1, { page: '200', lang: 'ar' });
  assert.equal(r.structuredContent.title, 'الأخبار');
  assert.equal(r.structuredContent.subpages, 1);
  const t = r.structuredContent.text;
  assert.ok(t.includes('P200'));
  const digits = (t.match(/\d+/g) || []).join(',');
  const raw = readFileSync(join(SNAP, 'ar/200.txt'), 'utf8');
  assert.equal(digits, (raw.match(/\d+/g) || []).join(','));
  assert.ok(t.includes('P200'));
});

test('success EN: multi-subpage index (en/100, subpages=2)', () => {
  const r = result(1, { page: '100', lang: 'en' });
  assert.equal(r.structuredContent.title, 'Index');
  assert.equal(r.structuredContent.subpages, 2);
  assert.ok(r.structuredContent.text.includes('-'.repeat(40)));
});

test('boundary page en/300 accepted: 40-visible-col row with harakat + digits', () => {
  const r = result(1, { page: '300', lang: 'en' });
  assert.equal(r.isError, undefined);
  const body = r.structuredContent.text.split('\n').filter((l: string) => l.includes('12:45'));
  assert.ok(body.length >= 1);
  for (const l of body) assert.equal(visibleWidth(l), COLS);
});

test('OFF AIR page en/888 is a readable snapshot', () => {
  const r = result(1, { page: '888', lang: 'en' });
  assert.equal(r.isError, undefined);
  assert.ok(r.structuredContent.text.includes('SOURCE OFF AIR'));
});

// ---- repeatability + read-only filesystem (R17) ------------------------------
function hashTree(dir: string): Map<string, string> {
  const out = new Map<string, string>();
  for (const l of readdirSync(dir)) {
    for (const f of readdirSync(join(dir, l))) {
      const p = join(dir, l, f);
      out.set(p, createHash('sha256').update(readFileSync(p)).digest('hex'));
    }
  }
  return out;
}

test('repeated identical requests give identical results; fixture bytes unchanged', () => {
  const before = hashTree(SNAP);
  const args = { page: '200', lang: 'en' };
  const r1 = call(1, args);
  const r2 = call(2, { ...args });
  const r3 = call(3, { ...args });
  assert.deepEqual(r1.result, r2.result);
  assert.deepEqual(r1.result, r3.result);
  // run a burst of mixed calls, then re-hash
  for (const a of [args, { page: '300', lang: 'en' }, { page: '101', lang: 'en' }, { page: '300', lang: 'ar' }, { page: '999x', lang: 'fr' }]) call(4, a);
  const after = hashTree(SNAP);
  assert.deepEqual([...before.entries()].sort(), [...after.entries()].sort());
  assert.equal(after.size, before.size);
});

// ---- JSON-RPC protocol (R2-R5) ----------------------------------------------
test('initialize, ping, tools/list', () => {
  const init = handleMessage({ jsonrpc: '2.0', id: 1, method: 'initialize', params: {} }, ctx) as any;
  assert.equal(init.result.protocolVersion, '2025-06-18');
  assert.equal(init.result.serverInfo.name, 'teletext-mcp');
  assert.equal(init.jsonrpc, '2.0');
  assert.deepEqual(handleMessage({ jsonrpc: '2.0', id: 2, method: 'ping' }, ctx)!.result, {});
});

test('tools/list advertises exactly one tool: get_page', () => {
  const r = handleMessage({ jsonrpc: '2.0', id: 1, method: 'tools/list' }, ctx) as any;
  assert.equal(r.result.tools.length, 1);
  const t = r.result.tools[0];
  assert.equal(t.name, 'get_page');
  assert.deepEqual(t.inputSchema.required, ['page', 'lang']);
  assert.deepEqual(t.inputSchema.properties.lang.enum, ['en', 'ar']);
  assert.match(t.inputSchema.properties.page.pattern, /\\d\{3\}/);
  assert.deepEqual(toolList().map((x) => x.name), ['get_page']);
  // read-only surface: no write/publish/path-taking tool or parameter anywhere
  const blob = JSON.stringify(r.result);
  assert.ok(!/write|publish|delete|filePath|file_path/i.test(blob));
});

test('notifications/initialized produces no response', () => {
  assert.equal(handleMessage({ jsonrpc: '2.0', method: 'notifications/initialized' }, ctx), null);
});

test('unknown method -> -32601', () => {
  const r = handleMessage({ jsonrpc: '2.0', id: 9, method: 'resources/list' }, ctx) as any;
  assert.equal(r.error.code, -32601);
  assert.match(r.error.message, /not found/i);
  assert.equal(r.id, 9);
});

test('unparseable line helper -> -32700 with id null', () => {
  const e = parseError() as any;
  assert.equal(e.error.code, -32700);
  assert.equal(e.id, null);
  assert.equal(e.jsonrpc, '2.0');
});

test('unknown tool in tools/call -> -32602', () => {
  const r = handleMessage({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'publish_page', arguments: {} } }, ctx) as any;
  assert.equal(r.error.code, -32602);
});

// ---- property test (seeded, test/prop.ts rng) --------------------------------
test('property: random page/lang never throw; success or a defined code (1000 cases)', () => {
  const r = rng(666);
  const digits = '0123456789';
  const alpha = 'enarfrdezzARف' + digits + ' .-';
  const genStr = () => {
    const n = Math.floor(r() * 6);
    let s = '';
    for (let i = 0; i < n; i++) s += r() < 0.5 ? digits[Math.floor(r() * 10)] : alpha[Math.floor(r() * alpha.length)];
    return s;
  };
  const seen = new Set<string>();
  for (let i = 0; i < 1000; i++) {
    const page = r() < 0.7 ? genStr() : String(100 + Math.floor(r() * 800));
    const lang = r() < 0.7 ? (r() < 0.5 ? 'en' : 'ar') : genStr();
    const args = { page, lang };
    let res: any;
    assert.doesNotThrow(() => { res = call(i, args); });
    const sc = res.result.structuredContent;
    if (res.result.isError) {
      assert.ok(CODES.includes(sc.code), `unexpected code ${sc.code} for ${JSON.stringify(args)}`);
      assert.ok(typeof sc.message === 'string' && sc.message.length > 0);
      assert.ok(!sc.message.includes(ROOT) && !sc.message.includes('/tmp'), 'path leak');
      seen.add(sc.code);
    } else {
      assert.ok(sc.text && sc.page === String(page) && (sc.lang === 'en' || sc.lang === 'ar'));
      seen.add('OK');
    }
  }
  assert.ok(seen.has('OK'));
});

test('property: deterministic class per input', () => {
  const r = rng(4242);
  for (let i = 0; i < 200; i++) {
    const page = String(Math.floor(r() * 1000)).padStart(3, '0');
    const lang = r() < 0.5 ? 'en' : 'ar';
    const a = call(1, { page, lang });
    const b = call(2, { page, lang });
    assert.deepEqual(a.result, b.result);
  }
});

// ---- validateRequest unit ----------------------------------------------------
test('validateRequest ordering: page before lang', () => {
  assert.deepEqual(validateRequest({ page: '099', lang: 'zz' }).code, 'INVALID_PAGE');
  assert.deepEqual(validateRequest({ page: '200', lang: 'zz' }).code, 'UNSUPPORTED_LANG');
  assert.deepEqual(validateRequest({ page: '200', lang: 'ar' }), { page: '200', lang: 'ar' });
});

// ---- end-to-end over real stdio (R1, R2) -------------------------------------
test('e2e: initialize -> tools/list -> tools/call over stdio', { timeout: 30000 }, async () => {
  const child = spawn(process.execPath, ['src/mcp/server.ts', '--snapshots', 'test/fixtures/snapshots'], {
    cwd: ROOT, stdio: ['pipe', 'pipe', 'pipe'],
  });
  let stderr = '';
  child.stderr!.on('data', (d) => { stderr += d; });
  const waiters: ((v: Record<string, unknown>) => void)[] = [];
  let buf = '';
  child.stdout!.on('data', (d) => {
    buf += d;
    let nl: number;
    while ((nl = buf.indexOf('\n')) !== -1) {
      const line = buf.slice(0, nl); buf = buf.slice(nl + 1);
      if (!line.trim()) continue;
      const obj = JSON.parse(line);
      const resolve = waiters.shift();
      if (resolve) resolve(obj);
    }
  });
  // next output line (response or notification-driven), in order
  const nextLine = () => new Promise<Record<string, unknown>>((resolve) => { waiters.push(resolve as any); });
  const send = (o: unknown) => {
    const p = nextLine();
    child.stdin!.write(JSON.stringify(o) + '\n');
    return p;
  };

  try {
    const init = await send({ jsonrpc: '2.0', id: 1, method: 'initialize', params: {} });
    assert.equal((init as any).result.protocolVersion, '2025-06-18');
    assert.equal((init as any).result.serverInfo.name, 'teletext-mcp');

    child.stdin!.write(JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }) + '\n');

    const list = await send({ jsonrpc: '2.0', id: 2, method: 'tools/list' });
    assert.equal((list as any).result.tools.length, 1);
    assert.equal((list as any).result.tools[0].name, 'get_page');

    const ok = await send({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'get_page', arguments: { page: '200', lang: 'en' } } });
    assert.equal((ok as any).result.structuredContent.title, 'News');
    assert.ok((ok as any).result.structuredContent.text.includes('P200'));

    const bad = await send({ jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'get_page', arguments: { page: '999', lang: 'en' } } });
    assert.equal((bad as any).result.structuredContent.code, 'INVALID_PAGE');
    assert.equal((bad as any).result.isError, true);

    child.stdin!.write('this is not json\n');
    const parseErr = await nextLine();
    assert.equal((parseErr as any).error?.code, -32700);
    assert.equal((parseErr as any).id, null);
    assert.equal((parseErr as any).jsonrpc, '2.0');

    // the loop survived the parse error: a later ping still answers
    const after = await send({ jsonrpc: '2.0', id: 7, method: 'ping' });
    assert.deepEqual((after as any).result, {});
  } finally {
    child.stdin!.end();
    await new Promise((res) => child.on('exit', res));
  }
  assert.ok(stderr.includes('snapshot dir'), 'server logs to stderr');
  assert.equal(waiters.length, 0, 'every output line was accounted for');
});

// ---- readPage direct unit -----------------------------------------------------
test('readPage returns raw text without trailing newline, unchanged otherwise', () => {
  const r = readPage(SNAP, { page: '888', lang: 'en' }, (p) => readFileSync(p, 'utf8')) as any;
  assert.ok(r.ok);
  const raw = readFileSync(join(SNAP, 'en/888.txt'), 'utf8');
  assert.equal(r.text, raw.replace(/\n$/, ''));
});
