/**
 * Balancing lab: the tasks the experiment runner hands to workers (or runs in-process), and the function that executes one.
 * A task is plain JSON; content with its overrides is built once per override set and kept by the executor.
 */
import { nodeLevel, type CampaignState, type DeathMode, type Difficulty, type GameData, type SimBattleStyle } from '../../src/core';
import type { CellEnemy, CellSpec, Override, RunRow, UnitSummary } from '../../src/lab/balanceTypes';
import { loadContentWithOverrides } from '../simOverrides';
import { campaignAt } from '../simMap';
import { prepareActData, simulateCampaign } from '../simCampaign';
import { syntheticFlags } from './army';
import { enemySummary } from './enemy';
import { playCellRun, resolveNode } from './play';
import { hashOf } from './store';

/** Which campaign a snapshot group plays: a simulated player of `profile` up to the nodes of one act. */
export interface SnapshotSpec {
  profile: string;
  difficulty: Difficulty;
  death: DeathMode;
  act: number;
  start: 'chained' | 'expected';
  /** nodes whose company is wanted (all in `act`) */
  nodes: string[];
  seed: number;
  /** a custom player's style fields over the profile's battle style (part of the snapshot cache key through the spec) */
  style?: Partial<SimBattleStyle>;
  /** tries per mission when not the default (part of the snapshot cache key only then) */
  attempts?: number;
  /** the player plays haunts between missions (part of the snapshot cache key only when on) */
  haunts?: boolean;
}

export type Task =
  | { kind: 'snapshot'; overrides: Override[]; spec: SnapshotSpec }
  | { kind: 'enemy'; overrides: Override[]; cell: CellSpec }
  | { kind: 'run'; overrides: Override[]; cell: CellSpec; run: number; seed: number; snapshot?: CampaignState | null };

export interface EnemyTaskResult {
  enemy: CellEnemy;
  /** what the verdict needs from the (overridden) content */
  simulation: { corridors: GameData['balance']['simulation']['corridors']; winOnly: string[]; levelTolerance: number; lordDownMax: number; arrivalMin: number };
  sideIds: string[];
  /** the node's expected level (act 1 `expectedLevel`, act 2 position P) */
  expectedLevel: number;
  /** extra verdict flags that depend on the army source (`level:aboveCap`, `level:belowUnit`) */
  flags: string[];
}

export type SnapshotTaskResult = Record<string, CampaignState | null>;
export interface RunTaskResult {
  row: RunRow;
  units: UnitSummary[];
  expectedLevel: number;
}

/** Keeps the content of each override set (building it takes about a second). */
export class ContentCache {
  private memo = new Map<string, GameData>();
  get(overrides: Override[]): GameData {
    const key = hashOf(overrides);
    let d = this.memo.get(key);
    if (!d) {
      d = loadContentWithOverrides(overrides).data;
      this.memo.set(key, d);
    }
    return d;
  }
}

/** The campaign sim of a snapshot group: one run (the seed), the company is copied right before each wanted node. */
export function takeSnapshots(data: GameData, s: SnapshotSpec): SnapshotTaskResult {
  const out: SnapshotTaskResult = Object.fromEntries(s.nodes.map((n) => [n, null]));
  const sideNodes = s.nodes.filter((n) => resolveNode(data, n).kind !== 'story');
  const d = prepareActData(data, { act: s.act, difficulty: s.difficulty, deathMode: s.death });
  simulateCampaign(d, {
    runs: 1,
    seed: s.seed,
    difficulty: s.difficulty,
    deathMode: s.death,
    act: s.act,
    start: s.act > 1 ? s.start : 'chained',
    profile: s.profile,
    ...(s.style ? { battleStyle: s.style } : {}),
    ...(s.attempts ? { maxAttempts: s.attempts } : {}),
    ...(s.haunts ? { haunts: true } : {}),
    ...(sideNodes.length ? { order: sideNodes } : {}),
    stopAfter: s.nodes,
    onMission: (id, c) => {
      if (s.nodes.includes(id)) out[id] = structuredClone(c);
    },
  });
  return out;
}

export function executeTask(cache: ContentCache, t: Task): EnemyTaskResult | SnapshotTaskResult | RunTaskResult {
  const data = cache.get(t.overrides);
  switch (t.kind) {
    case 'snapshot':
      return takeSnapshots(data, t.spec);
    case 'enemy': {
      const node = resolveNode(data, t.cell.node);
      const sim = data.balance.simulation;
      const company = campaignAt(data, 1, node.id, t.cell.difficulty, t.cell.death ?? 'standard');
      return {
        enemy: enemySummary(data, node.id, t.cell.difficulty, t.cell.death),
        simulation: { corridors: sim.corridors, winOnly: sim.winOnly, levelTolerance: sim.levelTolerance, lordDownMax: sim.lordDownMax, arrivalMin: sim.arrivalMin },
        sideIds: data.maps[node.map]!.objectives.side.map((s) => s.id),
        expectedLevel: nodeLevel(data, company, node),
        flags: t.cell.army.kind === 'synthetic' && company ? syntheticFlags(data, company, node.id, t.cell.army) : [],
      };
    }
    case 'run': {
      const r = playCellRun(data, t.cell, t.run, t.seed, t.snapshot);
      return { row: r.row, units: r.units, expectedLevel: r.expectedLevel };
    }
  }
}
