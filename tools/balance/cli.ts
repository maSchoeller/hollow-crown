/**
 * Balancing lab (`pnpm balance`): experiments over mission × difficulty × player × army, each cell played `runs` times with the same seeds.
 *
 * pnpm balance run <spec.yaml|preset> [--runs n] [--seed n] [--set file#path=value]... [--node id] [--var name=value]...
 *                  [--out file] [--progress] [--no-cache] [--workers n]
 *     Runs an experiment spec (a YAML/JSON file, or a preset of tools/balance/presets: early, level-sweep, profiles, act1), prints one
 *     row per cell (n = arrived/scheduled runs, win % with the Wilson 95 % interval, downs per run, lord-down %, rounds p50, side
 *     objectives, verdict) and writes .sim/lab/experiments/<id>.json (the contract of src/lab/balanceTypes.ts). Cells that did not
 *     change since an earlier run (same content, engine, overrides, cell, seed and runs) come from .sim/lab/cache; --no-cache simulates all.
 *     --set changes a content file for the whole experiment: `file#path=value` (e.g. `core/balance#experience.killBase=38`,
 *     `acts/act1/maps/m1_1#units[id=h9].level=2`, `core/classes#soldier.base.hp+=3`); without `file#` it is core/balance, as in `pnpm sim`.
 *     --node / --var fill `$node` / `$name` in a spec (presets: `pnpm balance run level-sweep --node m1_1`).
 *     --progress: stdout holds only JSON lines ({type:'progress',done,total,cellsDone,cellsTotal,cell,phase} and a final {type:'result'}).
 *     --workers n: threads (default: cores − 1); 1 = in this process.
 * pnpm balance list                      stored experiments
 * pnpm balance diff <idA> <idB>          paired comparison of two stored experiments (ids or file paths), cell by cell, run by run (same seeds)
 * pnpm balance enemy <node> [--difficulty easy|normal|hard]   the enemy roster of a mission (level, power, reinforcements, difficulty tags)
 *
 * Army sources, patches and overrides are documented in src/lab/balanceTypes.ts; the output store is .sim/lab/ (git-ignored).
 */
import { availableParallelism } from 'node:os';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';
import type { Difficulty } from '../../src/core';
import { diffExperiments } from '../../src/lab/balanceDiff';
import { parseExperiment, resolveExperiment } from '../../src/lab/balanceSpec';
import type { CellResult, ExperimentResult, ExperimentSpec } from '../../src/lab/balanceTypes';
import { loadContentWithOverrides } from '../simOverrides';
import { campaignAt } from '../simMap';
import { enemySummary } from './enemy';
import { resolveNode } from './play';
import { runExperiment, saveExperiment } from './run';
import { dirs, readJson } from './store';

const PRESETS = join(dirname(fileURLToPath(import.meta.url)), 'presets');

/** `--name value` options; repeatable ones come back as a list. */
function options(args: string[]) {
  const all = (name: string) => args.flatMap((a, i) => (a === `--${name}` ? [args[i + 1] ?? ''] : []));
  return {
    one: (name: string): string | undefined => all(name)[0],
    all,
    has: (name: string) => args.includes(`--${name}`),
  };
}

/** The spec of `arg`: a file, or a preset name; `$name` variables are filled from `vars`. */
export function loadSpecDoc(arg: string, vars: Record<string, string>): unknown {
  const file = existsSync(arg) ? arg : join(PRESETS, `${arg}.yaml`);
  if (!existsSync(file)) throw new Error(`no spec file or preset "${arg}" (presets: ${readdirSync(PRESETS).map((f) => f.replace(/\.yaml$/, '')).join(', ')})`);
  let text = readFileSync(file, 'utf8');
  for (const [k, v] of Object.entries(vars)) text = text.replaceAll(`$${k}`, v);
  const left = /\$(?!player\b|remove\b)[A-Za-z_]\w*/.exec(text.replace(/^\s*#.*$/gm, ''));
  if (left) throw new Error(`spec ${arg} needs ${left[0]} (give it with ${left[0] === '$node' ? '--node <id>' : `--var ${left[0].slice(1)}=<value>`})`);
  return parse(text);
}

const pct = (x: number) => `${Math.round(x * 100)}`;
const pad = (s: string, n: number, right = false) => (right ? s.padStart(n) : s.padEnd(n));

function cellRow(c: CellResult): string[] {
  const s = c.stats;
  const side = Object.entries(s.side).map(([id, r]) => `${id.replace(/^s_/, '')} ${pct(r)}`).join(' ');
  const flags = c.verdict.flags.filter((f) => f !== 'win:uncertain' && !f.startsWith('level:'));
  return [
    c.label,
    `${s.arrived}/${s.n}`,
    s.arrived ? `${pct(s.winRate)} [${pct(s.winCI[0])}-${pct(s.winCI[1])}]` : '-',
    s.arrived ? s.downsAvg.toFixed(2) : '-',
    s.arrived ? pct(s.lordDownRate) : '-',
    s.turns.p50?.toString() ?? '-',
    `${c.army.levelAvg.toFixed(1)}/${c.army.expectedLevel}`,
    side || '-',
    `${c.verdict.status}${flags.length ? ` (${flags.join(',')})` : ''}${c.cached ? ' *' : ''}`,
  ];
}

const HEAD = ['cell', 'arr/n', 'win % [95% CI]', 'downs', 'lord%', 't p50', 'lvl/exp', 'side %', 'verdict'];

function printTable(cells: CellResult[]): void {
  const rows = [HEAD, ...cells.map(cellRow)];
  const w = HEAD.map((_, i) => Math.max(...rows.map((r) => r[i]!.length)));
  rows.forEach((r, ri) => {
    console.log(r.map((x, i) => pad(x, w[i]!, i >= 1 && i <= 6)).join('  ').trimEnd());
    if (ri === 0) console.log(w.map((n) => '-'.repeat(n)).join('  '));
  });
  if (cells.some((c) => c.cached)) console.log('* from the cache');
}

async function run(args: string[]): Promise<void> {
  const o = options(args);
  const positional = args[0] && !args[0].startsWith('--') ? args[0] : undefined;
  if (!positional) throw new Error('usage: pnpm balance run <spec.yaml|preset> [options]');
  const vars: Record<string, string> = {};
  const node = o.one('node');
  if (node) vars.node = node;
  for (const v of o.all('var')) {
    const eq = v.indexOf('=');
    if (eq <= 0) throw new Error(`--var needs name=value, got "${v}"`);
    vars[v.slice(0, eq)] = v.slice(eq + 1);
  }
  const num = (name: string) => (o.has(name) ? Number(o.one(name)) : undefined);
  const runs = num('runs');
  const seed = num('seed');
  const spec: ExperimentSpec = resolveExperiment(parseExperiment(loadSpecDoc(positional, vars)), { ...(runs !== undefined ? { runs } : {}), ...(seed !== undefined ? { seed } : {}), extra: o.all('set') });
  const progress = o.has('progress');
  const workers = o.has('workers') ? Number(o.one('workers')) : Math.max(1, availableParallelism() - 1);
  if (!Number.isInteger(workers) || workers < 1) throw new Error(`--workers needs a whole number ≥ 1`);
  if (!progress) console.log(`${spec.id}: ${spec.title} – ${spec.cells.length} cells × ${spec.runs} runs (seeds ${spec.seed}..${spec.seed + spec.runs - 1}), ${workers} worker${workers === 1 ? '' : 's'}`);
  const t0 = performance.now();
  const result = await runExperiment(spec, {
    workers,
    cache: !o.has('no-cache'),
    ...(progress ? { onProgress: (l) => console.log(JSON.stringify(l)) } : {}),
  });
  const file = saveExperiment(result, o.one('out'));
  if (progress) {
    console.log(JSON.stringify({ type: 'result', file, id: spec.id }));
    return;
  }
  printTable(result.cells);
  const cached = result.cells.filter((c) => c.cached).length;
  console.log(`${((performance.now() - t0) / 1000).toFixed(1)} s, ${cached}/${result.cells.length} cells from the cache → ${file}`);
}

function list(): void {
  const dir = dirs.experiments;
  const files = existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.json')) : [];
  if (!files.length) return void console.log(`no experiments in ${dir}`);
  for (const f of files) {
    const r = readJson<ExperimentResult>(join(dir, f))!;
    console.log(`${pad(r.spec.id, 28)} ${pad(`${r.cells.length} cells × ${r.spec.runs} runs`, 22)} ${r.finishedAt}  ${r.spec.title}`);
  }
}

const loadResult = (idOrFile: string): ExperimentResult => {
  const file = existsSync(idOrFile) ? idOrFile : join(dirs.experiments, `${idOrFile}.json`);
  const r = readJson<ExperimentResult>(file);
  if (!r) throw new Error(`no stored experiment "${idOrFile}" (pnpm balance list)`);
  return r;
};

function diff(args: string[]): void {
  const [a, b] = args.filter((x) => !x.startsWith('--'));
  if (!a || !b) throw new Error('usage: pnpm balance diff <idA> <idB>');
  const { rows, onlyA, onlyB } = diffExperiments(loadResult(a), loadResult(b));
  const f = (x: number) => pct(x);
  const t: string[][] = [['cell', 'win % A→B', 'Δ', 'won/lost', 'downs A→B', 'lord% A→B', 't p50 A→B', 'verdict A→B']];
  for (const r of rows)
    t.push([
      r.label,
      `${f(r.winA)}→${f(r.winB)}`,
      `${r.winDelta >= 0 ? '+' : ''}${Math.round(r.winDelta * 100)}`,
      `+${r.gained}/-${r.lost} of ${r.paired}`,
      `${r.downsA.toFixed(2)}→${r.downsB.toFixed(2)}`,
      `${f(r.lordDownA)}→${f(r.lordDownB)}`,
      `${r.turnsP50A ?? '-'}→${r.turnsP50B ?? '-'}`,
      r.statusA === r.statusB ? r.statusA : `${r.statusA}→${r.statusB}`,
    ]);
  const w = t[0]!.map((_, i) => Math.max(...t.map((r) => r[i]!.length)));
  t.forEach((r, ri) => {
    console.log(r.map((x, i) => pad(x, w[i]!)).join('  ').trimEnd());
    if (ri === 0) console.log(w.map((n) => '-'.repeat(n)).join('  '));
  });
  if (onlyA.length) console.log(`only in ${a}: ${onlyA.join(', ')}`);
  if (onlyB.length) console.log(`only in ${b}: ${onlyB.join(', ')}`);
}

function enemy(args: string[]): void {
  const o = options(args);
  const token = args.find((x, i) => !x.startsWith('--') && !(args[i - 1] ?? '').startsWith('--'));
  if (!token) throw new Error('usage: pnpm balance enemy <node|map> [--difficulty easy|normal|hard]');
  const data = loadContentWithOverrides([]).data;
  const node = resolveNode(data, token);
  const diffs: Difficulty[] = o.has('difficulty') ? [o.one('difficulty') as Difficulty] : ['easy', 'normal', 'hard'];
  console.log(`${node.id} (${node.map}), expected level ${node.expectedLevel ?? 'by position'}`);
  for (const d of diffs) {
    const e = enemySummary(data, node.id, d);
    const fresh = campaignAt(data, 1, node.id, d, 'standard').roster.length;
    const group = (us: typeof e.units) => {
      const m = new Map<string, number>();
      for (const u of us) m.set(`${u.classId} L${u.level}${u.boss ? ' boss' : ''}${u.lieutenant ? ` lt:${u.lieutenant}` : ''}`, (m.get(`${u.classId} L${u.level}${u.boss ? ' boss' : ''}${u.lieutenant ? ` lt:${u.lieutenant}` : ''}`) ?? 0) + 1);
      return [...m].map(([k, n]) => `${n}× ${k}`).join(', ');
    };
    console.log(`\n${d}: ${e.count} units, level ${e.levelAvg.toFixed(1)}, power ${e.power} (company at the node: ${fresh} units)`);
    console.log(`  ${group(e.units)}`);
    const r = e.reinforcements;
    if (r.count)
      console.log(`  reinforcements: ${r.count} units, level ${r.levelAvg.toFixed(1)}, power ${r.power}; waves ${r.waves.map((w) => `${w.source === 'trigger' ? 'trigger' : `turn ${w.turn}`}: ${w.count}`).join(', ')}`);
    console.log(`  difficulty tags (all difficulties): ${Object.entries(e.byDifficultyTag).map(([k, n]) => `${k} ${n}`).join(', ')}`);
  }
}

const [cmd, ...rest] = process.argv.slice(2);
try {
  if (cmd === 'run') await run(rest);
  else if (cmd === 'list') list();
  else if (cmd === 'diff') diff(rest);
  else if (cmd === 'enemy') enemy(rest);
  else console.log('usage: pnpm balance run <spec|preset> | list | diff <a> <b> | enemy <node> (see the header of tools/balance/cli.ts)');
  process.exit(0);
} catch (e) {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
}
