/**
 * Balancing lab (`pnpm balance`): experiments over mission × difficulty × player × army, each cell played `runs` times with the same seeds.
 *
 * pnpm balance run <spec.yaml|preset> [--runs n] [--seed n] [--set file#path=value]... [--node id] [--var name=value]...
 *                  [--name id] [--out file] [--force] [--progress] [--no-cache] [--workers n] [--attempts n] [--haunts]
 *     Runs an experiment spec (a YAML/JSON file, or a preset of tools/balance/presets: early, level-sweep, profiles, act1), prints one
 *     row per cell (n = arrived/scheduled runs, win % with the Wilson 95 % interval, downs per run, lord-down %, rounds p50, side
 *     objectives, verdict) and writes .sim/lab/experiments/<id>.json (the contract of src/lab/balanceTypes.ts). Cells that did not
 *     change since an earlier run (same content, engine, overrides, cell, seed and runs) come from .sim/lab/cache; --no-cache simulates all.
 *     --set changes a content file for the whole experiment: `file#path=value` (e.g. `core/balance#experience.killBase=38`,
 *     `acts/act1/maps/m1_1#units[id=h9].level=2`, `core/classes#soldier.base.hp+=3`); without `file#` it is core/balance, as in `pnpm sim`.
 *     With --set the stored id is `<id>.s<hash of the sets>` (so a variant never replaces its baseline), --name <id> chooses it. A stored
 *     experiment of the same id with another spec (--runs, --seed, cells) is not overwritten unless --force (or --out <file>) is given.
 *     --node / --var fill `$node` / `$name` in a spec (presets: `pnpm balance run level-sweep --node m1_1`).
 *     --progress: stdout holds only JSON lines ({type:'progress',done,total,cellsDone,cellsTotal,cell,phase} and a final {type:'result'}).
 *     --workers n: threads (default: cores − 1); 1 = in this process.
 *     --attempts n: tries per mission of every campaign army (spec: `army.attempts`), default 4 = first try plus 3 restarts. A run whose
 *     tries all fail never reaches later nodes; with a high cap (hard act 1: 12) practically every seed arrives with the army of a
 *     player who retries until won. The cell's win % is always the FIRST try at the node with that army. Cache keys change only for n != 4.
 *     --haunts: every campaign army plays the haunts (optional fights of the home map) between missions as its profile says (`average`: home.haunts 0.6,
 *     about 60 % of them; spec: `army.haunts: true`). Default off: the lab's armies never played haunts, so they are weaker than the profile's
 *     player. Cache keys, snapshot files and labels change only when on (label suffix `(h)`, with attempts `(t12,h)`).
 * pnpm balance list [--json]            stored experiments (--json: ExperimentIndexEntry[], the content of .sim/lab/experiments/index.json)
 * pnpm balance diff <idA> <idB>          paired comparison of two stored experiments (ids or file paths), cell by cell, run by run (same seeds)
 * pnpm balance enemy <node> [--difficulty easy|normal|hard]   the enemy roster of a mission (level, power, reinforcements, difficulty tags)
 * pnpm balance record <experimentId> --cell <index|label> (--seed <n> | --lost) [--print] [--turns a-b] [--unit id] [--brief]
 * pnpm balance record --node m1_1 --difficulty normal --profile standard --army chain|fresh|campaign --seed 3 [--set file#path=value]... [--verify] [--print]
 *     Plays one (cell, seed) again with autoplay's trace on and writes the battle record (BattleRecord of src/lab/balanceTypes.ts) to
 *     .sim/lab/records/<cellKey>-<seed>.json. From an experiment the record must reproduce the stored bulk row (else it fails and says
 *     what differs); a direct record has the cell's spec key as its key, --verify also plays the untraced bulk run and compares.
 *     --lost picks the first run of the cell that was not won. --print writes the protocol as German text lines grouped by round
 *     (--turns 1-3 cuts rounds, --unit rhen shows the frames of one unit, --brief leaves out the player AI's reasons).
 * pnpm balance why <experimentId> --cell <index|label> [--limit n] [--json]
 *     Records the cell's lost runs (default at most 20, reusing stored records) and says what ended them: who went down in which round,
 *     by which foe and damage, how many foes were left, which player units dealt little damage.
 *
 * pnpm balance meta                      the content as the UI needs it (missions, profiles, style sliders, presets), JSON on stdout
 * `enemy <node> --json` and `record ... --json` print JSON ({node, difficulties} / {file}) for the dev API.
 *
 * The graphical UI (dev only, nothing of it is in the build): `pnpm dev`, then open http://localhost:5173/lab.html (page lab.html,
 * code src/devtools/lab). The serve-only Vite plugin tools/balance/vitePlugin.ts answers /__lab/api/* and runs this CLI as a child
 * process (one run at a time, specs of the "Neuer Lauf" dialog go to .sim/lab/specs/). The UI never writes content files; it shows the
 * `--set` lines to copy. Single page: `#/uebersicht`, `#/protokoll/<experiment>/<cellKey>/<seed>`, ...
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
import { parseExperiment, resolveExperiment, withAttempts, withHaunts } from '../../src/lab/balanceSpec';
import { parseOverride } from '../../src/lab/balanceOverrides';
import type { ArmySource, BattleRecord, CellResult, CellSpec, ExperimentResult, ExperimentSpec, ProgressLine } from '../../src/lab/balanceTypes';
import { loadContentWithOverrides } from '../simOverrides';
import { campaignAt } from '../simMap';
import { enemySummary } from './enemy';
import { playCellRun, resolveNode } from './play';
import { protocolLines } from '../../src/lab/recordRead';
import { recordRun, saveRecord } from './record';
import { assertCanSave, listExperiments, runExperiment, saveExperiment } from './run';
import { dirs, hashOf, readJson } from './store';
import { aggregateWhy } from '../../src/lab/whyAggregate';
import { recordLostRuns, whyLines } from './why';
import { contentMeta } from './meta';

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
  const side = Object.entries(s.side).map(([id, r]) => `${id.replace(/^s_/, '')} ${pct(r)}${s.sideTried ? `/${pct(s.sideTried[id] ?? 0)}` : ''}`).join(' ');
  const flags = c.verdict.flags.filter((f) => f !== 'win:uncertain' && f !== 'level:low' && f !== 'level:high');
  const uncertain = c.verdict.flags.includes('win:uncertain');
  return [
    c.label,
    `${s.arrived}/${s.n}`,
    s.arrived ? `${pct(s.winRate)} [${pct(s.winCI[0])}-${pct(s.winCI[1])}]` : '-',
    s.arrived ? s.downsAvg.toFixed(2) : '-',
    s.arrived && s.deathsAvg !== undefined ? s.deathsAvg.toFixed(2) : '-',
    s.arrived ? pct(s.lordDownRate) : '-',
    s.arrived ? pct(s.lastStandRate ?? 0) : '-',
    s.turns.p50?.toString() ?? '-',
    `${c.army.levelAvg.toFixed(1)}/${c.army.expectedLevel}`,
    side || '-',
    `${c.verdict.status}${uncertain ? '?' : ''}${flags.length ? ` (${flags.join(',')})` : ''}${c.cached ? ' *' : ''}`,
  ];
}

const HEAD = ['cell', 'arr/n', 'win % [95% CI]', 'downs', 'dead', 'lord%', 'stand%', 't p50', 'lvl/exp', 'side % (done/tried)', 'verdict'];

function printTable(cells: CellResult[]): void {
  const rows = [HEAD, ...cells.map(cellRow)];
  const w = HEAD.map((_, i) => Math.max(...rows.map((r) => r[i]!.length)));
  rows.forEach((r, ri) => {
    console.log(r.map((x, i) => pad(x, w[i]!, i >= 1 && i <= 7)).join('  ').trimEnd());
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
  const sets = o.all('set');
  const attempts = num('attempts');
  const parsed = parseExperiment(loadSpecDoc(positional, vars));
  const input = o.has('haunts') ? withHaunts(parsed) : parsed;
  const resolved = resolveExperiment(attempts !== undefined ? withAttempts(input, attempts) : input, { ...(runs !== undefined ? { runs } : {}), ...(seed !== undefined ? { seed } : {}), extra: sets });
  // a variant run (--set) gets its own id, so it never replaces the baseline; --name chooses the id
  const name = o.one('name');
  if (o.has('name') && !name?.match(/^[A-Za-z0-9_.-]+$/)) throw new Error('--name needs an id of letters, digits, _ . - (it is the file name)');
  const spec: ExperimentSpec = { ...resolved, id: name ?? (sets.length ? `${resolved.id}.s${hashOf(sets).slice(0, 6)}` : resolved.id) };
  const progress = o.has('progress');
  if (!o.has('out') && !o.has('force')) assertCanSave(spec);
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

function list(args: string[]): void {
  const entries = listExperiments();
  if (args.includes('--json')) return void console.log(JSON.stringify(entries));
  if (!entries.length) return void console.log(`no experiments in ${dirs.experiments}`);
  for (const e of entries) console.log(`${pad(e.id, 28)} ${pad(`${e.cells} cells × ${e.runs} runs`, 22)} ${e.finishedAt}  ${e.title}${e.attempts ? ` [campaign: up to ${e.attempts} tries per mission]` : ''}${e.haunts ? ' [campaign: plays haunts]' : ''}`);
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
  const t: string[][] = [['cell', 'win % A→B', 'Δ', 'won/lost', 'downs A→B', 'lord% A→B', 'stand% A→B', 't p50 A→B', 'verdict A→B']];
  for (const r of rows)
    t.push([
      r.label,
      `${f(r.winA)}→${f(r.winB)}`,
      `${r.winDelta >= 0 ? '+' : ''}${Math.round(r.winDelta * 100)}`,
      `+${r.gained}/-${r.lost} of ${r.paired}`,
      `${r.downsA.toFixed(2)}→${r.downsB.toFixed(2)}`,
      `${f(r.lordDownA)}→${f(r.lordDownB)}`,
      `${f(r.lastStandA)}→${f(r.lastStandB)}`,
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
  if (o.has('json')) return void console.log(JSON.stringify({ node: node.id, difficulties: Object.fromEntries(diffs.map((d) => [d, enemySummary(data, node.id, d)])) }));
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

/** The cell of a stored experiment `--cell` names: an index, an exact label, or a label part that fits one cell. */
function pickCell(result: ExperimentResult, token: string | undefined): CellResult {
  if (token === undefined) {
    if (result.cells.length === 1) return result.cells[0]!;
    throw new Error(`--cell needed (an index or a label): ${result.cells.map((c, i) => `${i}: ${c.label}`).join(' | ')}`);
  }
  if (/^\d+$/.test(token) && result.cells[Number(token)]) return result.cells[Number(token)]!;
  const exact = result.cells.filter((c) => c.label === token);
  const part = result.cells.filter((c) => c.label.includes(token));
  const hit = exact.length === 1 ? exact : part;
  if (hit.length !== 1) throw new Error(`--cell "${token}" ${hit.length ? 'fits several cells' : 'fits no cell'}: ${result.cells.map((c, i) => `${i}: ${c.label}`).join(' | ')}`);
  return hit[0]!;
}

function printRecord(rec: BattleRecord, o: ReturnType<typeof options>): void {
  const turns = o.one('turns');
  let range: [number, number] | undefined;
  if (turns) {
    const m = /^(\d+)(?:-(\d+))?$/.exec(turns);
    if (!m) throw new Error('--turns needs a-b (e.g. 1-3) or a single round');
    range = [Number(m[1]), Number(m[2] ?? m[1])];
  }
  const unit = o.one('unit');
  for (const l of protocolLines(rec, { ...(range ? { turns: range } : {}), ...(unit ? { unit } : {}), reasons: !o.has('brief') })) console.log(l);
}

function recordCmd(args: string[]): void {
  const o = options(args);
  const positional = args.find((x, i) => !x.startsWith('--') && !(args[i - 1] ?? '').startsWith('--'));
  const t0 = performance.now();
  let rec: BattleRecord;
  if (positional) {
    const result = loadResult(positional);
    const cell = pickCell(result, o.one('cell'));
    let seed: number;
    if (o.has('lost')) {
      const row = cell.runs.find((r) => r.outcome !== 'victory' && r.outcome !== 'notArrived');
      if (!row) throw new Error(`cell ${cell.label}: no run was lost, nothing to pick with --lost`);
      seed = row.seed;
    } else if (o.has('seed')) seed = Number(o.one('seed'));
    else throw new Error('--seed <n> or --lost needed');
    const row = cell.runs.find((r) => r.seed === seed);
    if (!row) throw new Error(`cell ${cell.label} has seeds ${cell.runs[0]?.seed}..${cell.runs.at(-1)?.seed}, not ${seed}`);
    if (row.outcome === 'notArrived') throw new Error(`cell ${cell.label}, seed ${seed}: the simulated campaign never reached the node`);
    rec = recordRun({ ...cell.spec, label: cell.label }, seed, { run: row.run, expected: row, cellKey: cell.key });
  } else {
    const node = o.one('node');
    if (!node) throw new Error('usage: pnpm balance record <experimentId> --cell <..> --seed <n>, or --node <id> --difficulty <d> --profile <p> --army chain|fresh|campaign --seed <n>');
    const profile = o.one('profile') ?? 'standard';
    const kind = o.one('army') ?? 'chain';
    const army: ArmySource = kind === 'chain' ? { kind: 'chain' } : kind === 'fresh' ? { kind: 'fresh' } : kind === 'campaign' ? { kind: 'campaign', profile } : (() => { throw new Error(`--army: chain, fresh or campaign (synthetic armies need an experiment spec), not "${kind}"`); })();
    const difficulty = (o.one('difficulty') ?? 'normal') as Difficulty;
    const overrides = o.all('set').map(parseOverride);
    const cell: CellSpec = {
      node,
      difficulty,
      player: { label: profile, ...(profile !== 'standard' ? { profile } : {}) },
      army,
      ...(overrides.length ? { overrides } : {}),
      label: `${node}/${difficulty}/${profile}/${kind}`,
    };
    const seed = o.has('seed') ? Number(o.one('seed')) : 1;
    let expected;
    if (o.has('verify')) {
      const data = loadContentWithOverrides(overrides).data;
      expected = playCellRun(data, { ...cell, node: resolveNode(data, node).id }, 0, seed).row;
    }
    rec = recordRun(cell, seed, expected ? { expected } : {});
  }
  const file = saveRecord(rec);
  if (o.has('json')) return void console.log(JSON.stringify({ file }));
  const s = rec.summary;
  console.log(`${rec.cell.label}: seed ${rec.seed} ${rec.outcome} in round ${rec.turns}, ${rec.frames.length} frames, ${s.losses.length} player unit(s) out, ${((performance.now() - t0) / 1000).toFixed(1)} s → ${file}`);
  if (o.has('print')) printRecord(rec, o);
}

function whyCmd(args: string[]): void {
  const o = options(args);
  const positional = args.find((x, i) => !x.startsWith('--') && !(args[i - 1] ?? '').startsWith('--'));
  if (!positional) throw new Error('usage: pnpm balance why <experimentId> --cell <index|label> [--limit n]');
  const result = loadResult(positional);
  const cell = pickCell(result, o.one('cell'));
  const limit = o.has('limit') ? Number(o.one('limit')) : 20;
  const { records, lost } = recordLostRuns(cell, limit, (done, total, seed) => process.stderr.write(`recorded ${done}/${total} (seed ${seed})\r`));
  process.stderr.write('\n');
  const arrived = cell.runs.filter((r) => r.outcome !== 'notArrived').length;
  const lines = whyLines(cell.label, arrived, lost, records);
  if (o.has('json')) return void console.log(JSON.stringify({ lines, aggregate: records.length ? aggregateWhy(records) : undefined, lost, arrived }));
  for (const l of lines) console.log(l);
}

const [cmd, ...rest] = process.argv.slice(2);
try {
  if (cmd === 'run') await run(rest);
  else if (cmd === 'list') list(rest);
  else if (cmd === 'diff') diff(rest);
  else if (cmd === 'enemy') enemy(rest);
  else if (cmd === 'record') recordCmd(rest);
  else if (cmd === 'why') whyCmd(rest);
  else if (cmd === 'meta') console.log(JSON.stringify(contentMeta()));
  else {
    console.error(`${cmd ? `unknown command "${cmd}"; ` : ''}usage: pnpm balance run <spec|preset> | list [--json] | diff <a> <b> | enemy <node> | record <exp> | why <exp> | meta (see the header of tools/balance/cli.ts)`);
    process.exit(cmd ? 1 : 0);
  }
  process.exit(0);
} catch (e) {
  const message = e instanceof Error ? e.message : String(e);
  // with --progress stdout is a JSON-lines stream: the failure is one more line there, for a UI that reads only stdout
  if (rest.includes('--progress')) console.log(JSON.stringify({ type: 'error', message } satisfies ProgressLine));
  console.error(message);
  process.exit(1);
}
