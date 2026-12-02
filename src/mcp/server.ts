// teletext-mcp stdio server — entry point (R1, R4, R6).
// Snapshot dir: --snapshots <dir> > env TELETEXT_SNAPSHOTS > "site" at repo root.
// stdout carries only newline-delimited JSON-RPC 2.0 responses; logging to stderr.
import { createInterface } from 'node:readline';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { handleMessage, parseError, type Ctx } from './core.ts';

function resolveSnapshotDir(): string {
  const argv = process.argv.slice(2);
  const idx = argv.indexOf('--snapshots');
  if (idx !== -1 && argv[idx + 1]) return argv[idx + 1];
  if (process.env.TELETEXT_SNAPSHOTS) return process.env.TELETEXT_SNAPSHOTS;
  // default: "site" at the repo root, two levels above src/mcp/
  return join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'site');
}

const snapshotDir = resolveSnapshotDir();
process.stderr.write(`teletext-mcp: snapshot dir = ${snapshotDir}\n`);

const ctx: Ctx = {
  dir: snapshotDir,
  read(path: string): string {
    return readFileSync(path, 'utf8');
  },
};

const rl = createInterface({ input: process.stdin, crlfDelay: Infinity });
rl.on('line', (line) => {
  if (!line.trim()) return;
  let msg: unknown;
  try {
    msg = JSON.parse(line);
  } catch {
    process.stdout.write(JSON.stringify(parseError()) + '\n');
    return;
  }
  const resp = handleMessage(msg, ctx);
  if (resp !== null) process.stdout.write(JSON.stringify(resp) + '\n');
});
rl.on('close', () => process.exit(0));
