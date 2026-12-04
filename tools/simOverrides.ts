/**
 * `--set path=value` for the simulation (Testlabor S2): changes values of `content/core/balance.yaml` for one run of the tool,
 * without touching the file. The change goes into the parsed YAML before `buildContent`, so the schema checks it like a real edit.
 */
import { parse } from 'yaml';
import { buildContent, type LoadedContent } from '../src/content/load';
import { applyOverrides } from '../src/lab/balanceOverrides';
import type { Override } from '../src/lab/balanceTypes';
import { readContentFiles } from '../src/content/node';

const BALANCE = 'content/core/balance.yaml';

/** `--set a.b=1 --set c=[1,2]` → `{ 'a.b': 1, c: [1, 2] }`; the value is read as YAML (number, boolean, list, text). */
export function parseSets(args: string[]): Record<string, unknown> {
  const sets: Record<string, unknown> = {};
  args.forEach((a, i) => {
    if (a !== '--set') return;
    const spec = args[i + 1] ?? '';
    const eq = spec.indexOf('=');
    if (eq <= 0) throw new Error(`--set needs path=value, got "${spec}"`);
    sets[spec.slice(0, eq)] = parse(spec.slice(eq + 1));
  });
  return sets;
}

/** Writes the values into a parsed balance document; a path that does not exist there is an error (a typo would change nothing). */
export function applySets(balance: unknown, sets: Record<string, unknown>): void {
  for (const [path, value] of Object.entries(sets)) {
    const keys = path.split('.');
    let node = balance as Record<string, unknown>;
    for (const [i, k] of keys.entries()) {
      if (node === null || typeof node !== 'object' || !(k in node)) throw new Error(`--set ${path}: balance.yaml has no "${keys.slice(0, i + 1).join('.')}"`);
      if (i === keys.length - 1) node[k] = value;
      else node = node[k] as Record<string, unknown>;
    }
  }
}

/** Loads the content from disk with the `--set` values in balance.yaml; fails if the changed balance does not pass the schema. */
export function loadContentWithSets(sets: Record<string, unknown>, root = process.cwd()): LoadedContent {
  const files = readContentFiles(root);
  if (!Object.keys(sets).length) return buildContent(files);
  applySets(files[BALANCE], sets);
  const loaded = buildContent(files);
  const bad = loaded.issues.filter((i) => i.file.includes('balance'));
  if (bad.length) throw new Error(`--set breaks balance.yaml: ${bad.map((i) => i.message).join('; ')}`);
  return loaded;
}

/**
 * Balancing lab: loads the content with overrides on ANY content file (`file#path=value`, see src/lab/balanceOverrides.ts); the
 * old `--set path=value` is the same thing for `core/balance`. The schema checks the changed content like a real edit: every issue that
 * the unchanged content does not have is an error.
 */
export function loadContentWithOverrides(overrides: Array<Override | string>, root = process.cwd()): LoadedContent {
  const files = readContentFiles(root);
  if (!overrides.length) return buildContent(files);
  applyOverrides(files, overrides);
  const loaded = buildContent(files);
  if (!loaded.issues.length) return loaded;
  const known = new Set(buildContent(readContentFiles(root)).issues.map((i) => `${i.file}|${i.message}`));
  const bad = loaded.issues.filter((i) => !known.has(`${i.file}|${i.message}`));
  if (bad.length) throw new Error(`overrides break the content: ${bad.slice(0, 5).map((i) => `${i.file}: ${i.message}`).join('; ')}`);
  return loaded;
}
