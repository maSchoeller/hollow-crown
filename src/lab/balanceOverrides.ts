/**
 * Balancing lab: content overrides. `file#path=value` changes any content YAML for one experiment cell, before the schema checks the
 * result (the old `--set path=value` of `pnpm sim` is the same thing for `core/balance`). Pure: works on parsed documents, so the Node
 * tools and a browser worker can share it. Syntax and semantics are documented on `Override` in balanceTypes.ts.
 */
import { parse } from 'yaml';
import type { Override, OverrideOp } from './balanceTypes';

export class OverrideError extends Error {}

const BALANCE_FILE = 'core/balance';

/** Operators in the order they are tried (two-character ones first). */
const OPS: Array<[string, OverrideOp]> = [
  ['<<', 'append'],
  ['+=', 'add'],
  ['-=', 'sub'],
  ['*=', 'mul'],
  ['=', 'set'],
];

/** Parses `file#path<op>value`; without `file#` the file is `core/balance` (the `--set` form). */
export function parseOverride(spec: string): Override {
  // `#` separates the file only when what stands before it looks like a content file (core/balance, acts/act1/maps/m1_1); in
  // `ui.color="#ff0000"` the `#` belongs to the value
  const at = spec.indexOf('#');
  const hash = at > 0 && /^[\w/-]+$/.test(spec.slice(0, at).trim()) ? at : -1;
  const file = hash > 0 ? spec.slice(0, hash).trim() : BALANCE_FILE;
  const rest = hash > 0 ? spec.slice(hash + 1) : spec;
  if (rest.endsWith('$remove')) return { file, path: rest.slice(0, -'$remove'.length).trim(), op: 'remove' };
  let depth = 0;
  for (let i = 0; i < rest.length; i++) {
    const ch = rest[i];
    if (ch === '[') depth++;
    else if (ch === ']') depth--;
    else if (depth === 0) {
      for (const [token, op] of OPS) {
        if (rest.startsWith(token, i)) {
          const path = rest.slice(0, i).trim();
          if (!path) throw new OverrideError(`override "${spec}": the path is empty`);
          return { file, path, op, value: parse(rest.slice(i + token.length)) };
        }
      }
    }
  }
  throw new OverrideError(`override "${spec}": needs [file#]path=value (or +=, -=, *=, <<, $remove); a # counts as the file separator only after a plain file name like core/balance`);
}

/** The string form of an override, for labels and hashes (`parseOverride(overrideToString(o))` gives `o` back). */
export function overrideToString(o: Override): string {
  const v = (x: unknown) => JSON.stringify(x);
  const op = o.op === 'remove' ? '$remove' : `${o.op === 'set' ? '=' : o.op === 'add' ? '+=' : o.op === 'sub' ? '-=' : o.op === 'mul' ? '*=' : '<<'}${v(o.value)}`;
  return `${o.file}#${o.path}${op}`;
}

export const toOverride = (o: Override | string): Override => (typeof o === 'string' ? parseOverride(o) : o);

type Step = { key: string } | { index: number } | { match: [string, string] };

/** `units[id=h9].level` → key units, match id=h9, key level. */
export function parsePath(path: string): Step[] {
  const steps: Step[] = [];
  let i = 0;
  const n = path.length;
  while (i < n) {
    if (path[i] === '.') {
      i++;
      continue;
    }
    if (path[i] === '[') {
      const close = path.indexOf(']', i);
      if (close < 0) throw new OverrideError(`path "${path}": missing ]`);
      const inner = path.slice(i + 1, close);
      const eq = inner.indexOf('=');
      if (eq > 0) steps.push({ match: [inner.slice(0, eq), inner.slice(eq + 1)] });
      else if (/^\d+$/.test(inner)) steps.push({ index: Number(inner) });
      else throw new OverrideError(`path "${path}": [${inner}] is neither an index nor key=value`);
      i = close + 1;
      continue;
    }
    let j = i;
    while (j < n && path[j] !== '.' && path[j] !== '[') j++;
    steps.push({ key: path.slice(i, j) });
    i = j;
  }
  if (!steps.length) throw new OverrideError('empty path');
  return steps;
}

const isObj = (x: unknown): x is Record<string, unknown> => x !== null && typeof x === 'object' && !Array.isArray(x);

/** The content file a token names: exact path, path without `.yaml`, bare file name, or a unique prefix (`m1_1` → `acts/act1/maps/m1_1_steckbriefe.yaml`). */
export function resolveFile(files: Record<string, unknown>, token: string): string {
  const norm = token.replace(/^content\//, '').replace(/\.ya?ml$/, '');
  const all = Object.keys(files).map((k) => ({ key: k, id: k.replace(/^content\//, '').replace(/\.ya?ml$/, '') }));
  const base = (id: string) => id.slice(id.lastIndexOf('/') + 1);
  const tiers: Array<(f: { id: string }) => boolean> = [
    (f) => f.id === norm,
    (f) => !norm.includes('/') && base(f.id) === norm,
    (f) => f.id.startsWith(`${norm}_`) || (!norm.includes('/') && base(f.id).startsWith(`${norm}_`)),
  ];
  for (const t of tiers) {
    const hit = all.filter(t);
    if (hit.length === 1) return hit[0]!.key;
    if (hit.length > 1) throw new OverrideError(`override file "${token}" is ambiguous: ${hit.map((h) => h.id).join(', ')}`);
  }
  throw new OverrideError(`override file "${token}": no such content file`);
}

/** Finds the child a step names; `create` is not allowed, a missing one is an error naming the path walked so far. */
function child(cur: unknown, step: Step, walked: string, spec: string): { container: unknown; at: string | number; value: unknown } {
  const fail = (what: string): never => {
    throw new OverrideError(`override ${spec}: ${what} at "${walked}"`);
  };
  if ('key' in step) {
    if (isObj(cur)) {
      if (!(step.key in cur)) fail(`no key "${step.key}"`);
      return { container: cur, at: step.key, value: cur[step.key] };
    }
    if (Array.isArray(cur)) {
      // `levelCurve.4` as the old `--set` wrote it: a number addresses the index
      if (/^\d+$/.test(step.key) && Number(step.key) < cur.length) return { container: cur, at: Number(step.key), value: cur[Number(step.key)] };
      // a root or nested list is addressed by the `id` of its elements, else by an old id (`legacyIds`), else by `role` (heritage.yaml)
      const by = (test: (e: Record<string, unknown>) => boolean) => cur.findIndex((e) => isObj(e) && test(e));
      let i = by((e) => e.id === step.key);
      if (i < 0) i = by((e) => Array.isArray(e.legacyIds) && e.legacyIds.includes(step.key));
      if (i < 0) i = by((e) => e.role === step.key);
      if (i < 0) fail(`no list element with id "${step.key}"`);
      return { container: cur, at: i, value: cur[i] };
    }
    return fail(`"${step.key}" is not inside an object or list`);
  }
  if (!Array.isArray(cur)) return fail('[...] needs a list');
  if ('index' in step) {
    if (step.index >= cur.length) fail(`index ${step.index} is out of range (${cur.length} elements)`);
    return { container: cur, at: step.index, value: cur[step.index] };
  }
  const [k, v] = step.match;
  const i = cur.findIndex((e) => isObj(e) && String(e[k]) === v);
  if (i < 0) fail(`no list element with ${k}=${v}`);
  return { container: cur, at: i, value: cur[i] };
}

/** Applies one override to the parsed files (mutates). Errors name the override and where the path breaks. */
export function applyOverride(files: Record<string, unknown>, o: Override): void {
  const spec = overrideToString(o);
  const key = resolveFile(files, o.file);
  const steps = parsePath(o.path);
  let cur: unknown = files[key];
  let walked = key;
  let last = { container: files as unknown, at: key as string | number, value: cur };
  for (const step of steps) {
    last = child(cur, step, walked, spec);
    cur = last.value;
    walked += 'key' in step ? `.${step.key}` : 'index' in step ? `[${step.index}]` : `[${step.match[0]}=${step.match[1]}]`;
  }
  const holder = last.container as Record<string | number, unknown>;
  switch (o.op) {
    case 'set':
      holder[last.at] = o.value;
      return;
    case 'add':
    case 'sub':
    case 'mul': {
      if (typeof cur !== 'number' || typeof o.value !== 'number') throw new OverrideError(`override ${spec}: ${o.op} needs a number at "${walked}" and a number value`);
      const next = o.op === 'add' ? cur + o.value : o.op === 'sub' ? cur - o.value : cur * o.value;
      holder[last.at] = Math.round(next * 10000) / 10000;
      return;
    }
    case 'append':
      if (!Array.isArray(cur)) throw new OverrideError(`override ${spec}: << needs a list at "${walked}"`);
      cur.push(o.value);
      return;
    case 'remove':
      if (!Array.isArray(holder)) throw new OverrideError(`override ${spec}: $remove needs a list element (use [index] or [key=value]) at "${walked}"`);
      holder.splice(last.at as number, 1);
      return;
  }
}

export function applyOverrides(files: Record<string, unknown>, overrides: Array<Override | string>): void {
  for (const o of overrides) applyOverride(files, toOverride(o));
}
