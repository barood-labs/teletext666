// teletext-mcp core — pure logic, no process or filesystem I/O.
// File reads are injected via ctx.read so tests can drive everything in-memory.
import { visibleWidth, ROWS, COLS, type Lang } from '../grid.ts';
import { PAGES } from '../pages/index.ts';

export const PROTOCOL_VERSION = '2025-06-18';
export const SERVER_NAME = 'teletext-mcp';
export const SERVER_VERSION = '0.1.0';

export type Code = 'MISSING_FIELD' | 'INVALID_PAGE' | 'UNSUPPORTED_LANG' | 'UNKNOWN_PAGE' | 'SNAPSHOT_UNAVAILABLE' | 'GRID_INVALID';
export const CODES: readonly Code[] = ['MISSING_FIELD', 'INVALID_PAGE', 'UNSUPPORTED_LANG', 'UNKNOWN_PAGE', 'SNAPSHOT_UNAVAILABLE', 'GRID_INVALID'];

export interface Ctx { dir: string; read(path: string): string }
export interface PageArgs { page?: unknown; lang?: unknown }
export interface ReadResult {
  ok: boolean; code?: Code; message?: string;
  page?: string; lang?: Lang; title?: string; subpages?: number; text?: string;
}

// ---- request validation (R9-R11) -------------------------------------------
export function validateRequest(args: PageArgs): { code?: Code; message?: string; page?: string; lang?: Lang } {
  const { page, lang } = args ?? {};
  if (typeof page !== 'string' || page === '') return { code: 'MISSING_FIELD', message: 'Missing required field: page' };
  if (typeof lang !== 'string') return { code: 'MISSING_FIELD', message: 'Missing required field: lang' };
  if (!/^\d{3}$/.test(page) || Number(page) < 100 || Number(page) > 899) return { code: 'INVALID_PAGE', message: `Invalid page: ${JSON.stringify(page)}` };
  if (lang !== 'en' && lang !== 'ar') return { code: 'UNSUPPORTED_LANG', message: `Unsupported language: ${lang}` };
  return { page, lang };
}

// ---- snapshot parsing + grid validation (R7, R14) --------------------------
export function splitSubpages(text: string): string[][] {
  const body = text.endsWith('\n') ? text.slice(0, -1) : text;
  return body.split(/\n\n-{40}\n\n/).map((sub) => sub.split('\n'));
}

export interface GridIssue { subpage: number; row?: number; width?: number; rows?: number }

export function validateGrid(subpages: string[][]): GridIssue | null {
  for (let s = 0; s < subpages.length; s++) {
    const rows = subpages[s];
    if (rows.length > ROWS) return { subpage: s + 1, rows: rows.length };
    for (let r = 0; r < rows.length; r++) {
      const w = visibleWidth(rows[r]);
      if (w > COLS) return { subpage: s + 1, row: r + 1, width: w };
    }
  }
  return null;
}

// ---- page reading (R12, R13, R16) ------------------------------------------
// `read` receives the full snapshot path `<dir>/<lang>/<num>.txt`, where the
// number and lang are already validated, so only "en/200.txt"-shaped relative
// names ever reach the filesystem.
export function readPage(dir: string, args: PageArgs, read: (p: string) => string): ReadResult {
  const v = validateRequest(args);
  if (v.code) return { ok: false, code: v.code, message: v.message };
  const { page, lang } = v as { page: string; lang: Lang };
  const meta = PAGES[Number(page)];
  if (!meta) return { ok: false, code: 'UNKNOWN_PAGE', message: `Unknown page: ${page}` };
  const rel = `${lang}/${page}.txt`;
  let raw: string;
  try {
    raw = read(`${dir}/${rel}`);
  } catch {    return { ok: false, code: 'SNAPSHOT_UNAVAILABLE', message: `No snapshot for ${page} (${lang})` };
  }
  if (!raw || !raw.trim()) return { ok: false, code: 'SNAPSHOT_UNAVAILABLE', message: `No snapshot for ${page} (${lang})` };
  const subpages = splitSubpages(raw);
  const issue = validateGrid(subpages);
  if (issue) {
    const detail = issue.row !== undefined
      ? `subpage ${issue.subpage} row ${issue.row} is ${issue.width} columns (max ${COLS})`
      : `subpage ${issue.subpage} has ${issue.rows} rows (max ${ROWS})`;
    return { ok: false, code: 'GRID_INVALID', message: `${rel}: ${detail}` };
  }
  const text = raw.endsWith('\n') ? raw.slice(0, -1) : raw;
  return { ok: true, page, lang, title: meta[lang], subpages: subpages.length, text };
}

// ---- tool descriptor (R5) ---------------------------------------------------
export function toolList() {
  return [{
    name: 'get_page',
    description: 'Fetch a pre-rendered read-only teletext page (English or Arabic) from the snapshot directory. 40x24 grid, subpages separated by a 40-dash line.',
    inputSchema: {
      type: 'object',
      properties: {
        page: { type: 'string', pattern: '^\\d{3}$', description: '3-digit page number, 100-899 (e.g. 200 for News)' },
        lang: { type: 'string', enum: ['en', 'ar'], description: 'Language of the snapshot' },
      },
      required: ['page', 'lang'],
    },
  }];
}

// ---- JSON-RPC dispatch (R2-R5, R15-R17) -------------------------------------
export function handleMessage(msg: unknown, ctx: Ctx): Record<string, unknown> | null {
  if (!msg || typeof msg !== 'object' || typeof (msg as any).method !== 'string') return null;
  const { method, id, params } = msg as { method: string; id?: unknown; params?: unknown };
  const reply = (result: unknown) => id === undefined || id === null ? null : { jsonrpc: '2.0', id, result };
  const rpcError = (code: number, message: string) => id === undefined || id === null ? null : { jsonrpc: '2.0', id, error: { code, message } };

  switch (method) {
    case 'initialize':
      return reply({ protocolVersion: PROTOCOL_VERSION, capabilities: { tools: {} }, serverInfo: { name: SERVER_NAME, version: SERVER_VERSION } });
    case 'ping':
      return reply({});
    case 'tools/list':
      return reply({ tools: toolList() });
    case 'tools/call': {
      const name = (params as { name?: unknown } | undefined)?.name;
      if (name !== 'get_page') return rpcError(-32602, `Unknown tool: ${String(name)}`);
      const args = (params as { arguments?: unknown } | undefined)?.arguments;
      const res = readPage(ctx.dir, (typeof args === 'object' && args !== null ? args : {}) as PageArgs, ctx.read);
      if (!res.ok) {
        const { code, message } = res as { code: Code; message: string };
        return reply({ content: [{ type: 'text', text: message! }], structuredContent: { code, message }, isError: true });
      }
      const { page, lang, title, subpages, text } = res as Extract<ReadResult, { ok: true }>;
      return reply({ content: [{ type: 'text', text }], structuredContent: { page, lang, title, subpages, text } });
    }
    default:
      return rpcError(-32601, 'Method not found');
  }
}

// unparseable line -> -32700 with id null (R4); used by server.ts and tests
export function parseError(): Record<string, unknown> {
  return { jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } };
}
