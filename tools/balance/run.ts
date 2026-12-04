/**
 * Balancing lab: the experiment runner. Expands nothing (the spec is resolved already), checks the cells, serves unchanged cells from
 * the cache, plays the others on the worker pool: campaign snapshots first (shared between cells), then per cell the enemy summary
 * and one battle per seed. Every cell sees the same seeds (`spec.seed + run`), so cells can be compared pair by pair.
 */
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { cellKeyInput } from '../../src/lab/balanceSpec';
import { cellVerdict, summarizeRuns } from '../../src/lab/balanceStats';
import type { CampaignState, GameData } from '../../src/core';
import type { CellArmy, CellResult, CellSpec, ExperimentResult, Override, ExperimentSpec, ProgressLine, RunRow, UnitSummary } from '../../src/lab/balanceTypes';
import { loadContentWithOverrides } from '../simOverrides';
import { simProfile } from '../simCampaign';
import { executeTask, type EnemyTaskResult, type RunTaskResult, type SnapshotSpec, type SnapshotTaskResult, type Task } from './exec';
import { actOfNode, deathOf, notArrived, resolveNode } from './play';
import { LabPool } from './pool';
import { contentHash, dirs, engineHash, hashOf, readJson, writeJson } from './store';

export interface RunOptions {
  /** worker threads; 1 = in this process */
  workers: number;
  /** false = `--no-cache`: simulate everything (the results are still written to the cache) */
  cache?: boolean;
  onProgress?: (line: ProgressLine) => void;
  /** called when a cell is complete (simulated or cached), in completion order */
  onCell?: (cell: CellResult, index: number) => void;
}

export interface CellKeys {
  key: string;
  specKey: string;
}

/** Cache key of a cell: content, engine, overrides, the cell without label, seed and runs. */
export function cellKeys(cell: CellSpec, seed: number, runs: number, content = contentHash(), engine = engineHash()): CellKeys {
  const input = cellKeyInput(cell);
  return { key: hashOf({ cell: input, seed, runs, content, engine }), specKey: hashOf(input) };
}

/** The campaign snapshot group a cell with army source `campaign` plays from (undefined for the other sources). */
export function snapshotSpecOf(base: GameData, cell: CellSpec): { spec: SnapshotGroup['spec']; overrides: Override[] } | undefined {
  const a = cell.army;
  if (a.kind !== 'campaign') return undefined;
  const act = actOfNode(base, cell.node);
  return {
    spec: { profile: a.profile, difficulty: a.difficulty ?? cell.difficulty, death: deathOf(cell), act, start: a.start ?? (act > 1 ? 'expected' : 'chained') },
    overrides: cell.overrides ?? [],
  };
}

/** The cache file of a snapshot group's campaign for `seed`. */
export const snapshotFile = (spec: SnapshotGroup['spec'], overrides: Override[], seed: number, content = contentHash(), engine = engineHash()): string =>
  join(dirs.cache, `snap-${hashOf({ spec, overrides, seed, content, engine })}.json`);

const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);

interface SnapshotGroup {
  spec: Omit<SnapshotSpec, 'nodes' | 'seed'>;
  overrides: CellSpec['overrides'];
  nodes: Set<string>;
  /** seed → promise of the snapshots taken in that seed's campaign */
  seeds: Map<number, Promise<SnapshotTaskResult>>;
}

/** Assembles the result of a cell from its run results and the enemy task result. */
export function assembleCell(spec: CellSpec, nodeId: string, keys: CellKeys, rows: RunRow[], units: UnitSummary[], info: EnemyTaskResult): CellResult {
  const sorted = [...rows].sort((a, b) => a.run - b.run);
  const stats = summarizeRuns(sorted, info.sideIds);
  const arrived = sorted.filter((r) => r.outcome !== 'notArrived');
  const army: CellArmy = {
    levelAvg: mean(arrived.map((r) => r.armyLevel)),
    expectedLevel: info.expectedLevel,
    powerAvg: mean(arrived.map((r) => r.armyPower)),
    deployedAvg: mean(arrived.map((r) => r.deployed)),
    units,
  };
  return {
    key: keys.key,
    specKey: keys.specKey,
    spec,
    label: spec.label ?? spec.node,
    runs: sorted,
    stats,
    army,
    enemy: info.enemy,
    verdict: cellVerdict(stats, {
      node: nodeId,
      difficulty: spec.difficulty,
      simulation: info.simulation,
      ...(arrived.length ? { armyLevel: army.levelAvg, expectedLevel: army.expectedLevel } : {}),
    }),
    ms: sorted.reduce((a, r) => a + r.ms, 0),
  };
}

export async function runExperiment(spec: ExperimentSpec, opts: RunOptions): Promise<ExperimentResult> {
  const startedAt = new Date().toISOString();
  const base = loadContentWithOverrides([]).data;
  const content = contentHash();
  const engine = engineHash();
  // check every cell before anything is simulated: node, profile
  const nodeIds = spec.cells.map((c) => {
    const node = resolveNode(base, c.node);
    if (!base.maps[node.map]) throw new Error(`cell ${c.label}: node ${node.id} has no map yet`);
    simProfile(base, c.player.profile);
    if (c.army.kind === 'campaign') simProfile(base, c.army.profile);
    return node.id;
  });
  const keyed = spec.cells.map((cell, i) => ({ cell: { ...cell, node: nodeIds[i]! }, keys: cellKeys({ ...cell, node: nodeIds[i]! }, spec.seed, spec.runs, content, engine), index: i }));
  const results: CellResult[] = new Array(spec.cells.length);
  const todo: typeof keyed = [];
  let cellsDone = 0;
  const cellsTotal = spec.cells.length;
  let done = 0;
  let total = 0;
  const emit = (cell: string, phase: Extract<ProgressLine, { type: 'progress' }>['phase']) => opts.onProgress?.({ type: 'progress', done, total, cellsDone, cellsTotal, cell, phase });
  const finish = (r: CellResult, index: number) => {
    results[index] = r;
    cellsDone++;
    opts.onCell?.(r, index);
  };
  for (const k of keyed) {
    const hit = opts.cache === false ? undefined : readJson<CellResult>(join(dirs.cache, `${k.keys.key}.json`));
    if (hit) {
      finish({ ...hit, spec: spec.cells[k.index]!, label: spec.cells[k.index]!.label ?? hit.label, cached: true }, k.index);
      emit(spec.cells[k.index]!.label ?? '', 'cached');
    } else todo.push(k);
  }

  if (todo.length) {
    const pool = new LabPool(opts.workers);
    try {
      // campaign snapshot groups: one campaign sim per (group, seed) gives the company before every wanted node
      const groups = new Map<string, SnapshotGroup>();
      const groupOf = (cell: CellSpec): SnapshotGroup | undefined => {
        const sg = snapshotSpecOf(base, cell);
        if (!sg) return undefined;
        const gk = hashOf({ gspec: sg.spec, overrides: sg.overrides });
        let g = groups.get(gk);
        if (!g) groups.set(gk, (g = { spec: sg.spec, overrides: sg.overrides, nodes: new Set(), seeds: new Map() }));
        g.nodes.add(cell.node);
        return g;
      };
      for (const k of todo) groupOf(k.cell);

      const snapshots = (g: SnapshotGroup, seed: number): Promise<SnapshotTaskResult> => {
        let p = g.seeds.get(seed);
        if (p) return p;
        const nodes = [...g.nodes].sort();
        const file = snapshotFile(g.spec, g.overrides ?? [], seed, content, engine);
        const stored = opts.cache === false || !existsSync(file) ? undefined : readJson<SnapshotTaskResult>(file);
        if (stored && nodes.every((n) => n in stored)) p = Promise.resolve(stored);
        else {
          const wanted = [...new Set([...nodes, ...Object.keys(stored ?? {})])].sort();
          total++;
          const task: Task = { kind: 'snapshot', overrides: g.overrides ?? [], spec: { ...g.spec, nodes: wanted, seed } };
          p = pool.submit(task).then((r) => {
            writeJson(file, r);
            done++;
            emit(`snapshot ${g.spec.profile}/${g.spec.difficulty} seed ${seed}`, 'snapshot');
            return r;
          });
        }
        g.seeds.set(seed, p);
        return p;
      };

      const work = todo.map(async (k) => {
        const { cell, keys, index } = k;
        const label = spec.cells[index]!.label ?? cell.node;
        const group = groupOf(cell);
        total += 1 + spec.runs;
        const infoP = pool.submit({ kind: 'enemy', overrides: cell.overrides ?? [], cell }).then((r) => {
          done++;
          emit(label, 'enemy');
          return r as EnemyTaskResult;
        });
        const runs = await Promise.all(
          Array.from({ length: spec.runs }, async (_, run): Promise<RunTaskResult> => {
            const seed = spec.seed + run;
            let snapshot: CampaignState | null | undefined;
            if (group) {
              snapshot = (await snapshots(group, seed))[cell.node] ?? null;
              if (!snapshot) {
                done++;
                emit(label, 'run');
                return { row: notArrived(run, seed), units: [], expectedLevel: 0 };
              }
            }
            try {
              const r = (await pool.submit({ kind: 'run', overrides: cell.overrides ?? [], cell, run, seed, ...(group ? { snapshot } : {}) })) as RunTaskResult;
              done++;
              emit(label, 'run');
              return r;
            } catch (e) {
              throw new Error(`cell ${label}, seed ${seed}: ${e instanceof Error ? e.message : e}`, { cause: e });
            }
          }),
        );
        const info = await infoP;
        const units = runs.find((r) => r.row.outcome !== 'notArrived')?.units ?? [];
        const result = assembleCell(spec.cells[index]!, cell.node, keys, runs.map((r) => r.row), units, info);
        result.label = label;
        writeJson(join(dirs.cache, `${keys.key}.json`), result);
        finish(result, index);
        emit(label, 'done');
      });
      await Promise.all(work);
    } finally {
      await pool.close();
    }
  }

  const finishedAt = new Date().toISOString();
  return {
    spec,
    contentHash: content,
    engineHash: engine,
    overridesHash: hashOf(spec.cells.map((c) => c.overrides ?? [])),
    startedAt,
    finishedAt,
    cells: results,
  };
}

/** Writes `.sim/lab/experiments/<id>.json` (or `file`) and returns the path. */
export function saveExperiment(result: ExperimentResult, file?: string): string {
  const path = file ?? join(dirs.experiments, `${result.spec.id}.json`);
  writeJson(path, result, false);
  return path;
}

export { executeTask };
