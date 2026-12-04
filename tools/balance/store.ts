/** Balancing lab: the output store `.sim/lab/` (git-ignored), hashes for the cache keys, small JSON helpers. */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { canonicalJson } from '../../src/lab/balanceSpec';

export const LAB_DIR = join('.sim', 'lab');
export const dirs = {
  experiments: join(LAB_DIR, 'experiments'),
  cache: join(LAB_DIR, 'cache'),
  records: join(LAB_DIR, 'records'),
};

/** Short hash (16 hex) of any JSON value, independent of key order. */
export const hashOf = (x: unknown): string => createHash('sha1').update(canonicalJson(x)).digest('hex').slice(0, 16);

export function readJson<T>(file: string): T | undefined {
  return existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as T) : undefined;
}

export function writeJson(file: string, value: unknown, pretty = false): void {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, pretty ? `${JSON.stringify(value, null, 2)}\n` : JSON.stringify(value));
}

function walk(dir: string, accept: (f: string) => boolean, out: string[] = []): string[] {
  if (!existsSync(dir)) return out;
  for (const f of readdirSync(dir).sort()) {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) walk(p, accept, out);
    else if (accept(p)) out.push(p);
  }
  return out;
}

function hashFiles(files: string[], root: string): string {
  const h = createHash('sha1');
  for (const f of files) h.update(relative(root, f).replaceAll(sep, '/')).update('\0').update(readFileSync(f)).update('\0');
  return h.digest('hex').slice(0, 16);
}

const fwd = (f: string) => f.replaceAll(sep, '/');

/** The dev server lives for hours: it forgets the memoised hashes to see edits of the content and the engine. */
export function resetHashMemo(): void {
  contentHashMemo = engineHashMemo = recorderHashMemo = undefined;
}

let contentHashMemo: string | undefined;
let engineHashMemo: string | undefined;

/** Hash of every content YAML (bytes), before overrides. */
export function contentHash(root = process.cwd()): string {
  return (contentHashMemo ??= hashFiles(walk(join(root, 'content'), (f) => /\.ya?ml$/.test(f)), root));
}

/** Hash of the code that decides a simulation's result: the rules core, the content loader, the sim tools and the lab engine (not the CLI and the record/why readers). */
export function engineHash(root = process.cwd()): string {
  return (engineHashMemo ??= hashFiles(
    [
      ...walk(join(root, 'src', 'core'), (f) => f.endsWith('.ts')),
      ...walk(join(root, 'src', 'content'), (f) => f.endsWith('.ts')),
      ...walk(join(root, 'src', 'lab'), (f) => /balance(?!Api)\w*\.ts$/.test(f)),
      ...walk(join(root, 'tools'), (f) => /\/(sim\w*|enemyPhase)\.ts$/.test(fwd(f)) || /\/balance\/(?!cli|record|why|api|meta|vitePlugin)[^/]+\.ts$/.test(fwd(f))),
    ],
    root,
  ));
}

let recorderHashMemo: string | undefined;

/**
 * Hash of the code that shapes a battle record without changing the simulation: the recorder, the German sentences and the types.
 * A stored record is only reused when it matches (the cell cache key ignores these files, the numbers do not depend on them).
 */
export function recorderHash(root = process.cwd()): string {
  return (recorderHashMemo ??= hashFiles(
    [...walk(join(root, 'src', 'lab'), (f) => /\/(describe|record\w*|balance\w*Types)\.ts$/.test(fwd(f))), ...walk(join(root, 'tools', 'balance'), (f) => /\/record\.ts$/.test(fwd(f)))],
    root,
  ));
}
