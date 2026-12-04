/** Reading an experiment as a grid: the distinct values of each axis and the cell for a combination. Pure. */
import type { Difficulty } from '../../core';
import type { CellResult, ExperimentResult } from '../../lab/balanceTypes';
import type { LabMeta } from '../../lab/balanceApi';

export interface Axes {
  nodes: string[];
  difficulties: Difficulty[];
  players: string[];
  armies: string[];
  overrides: string[];
}

const DIFF_ORDER: Difficulty[] = ['easy', 'normal', 'hard'];
const unique = <T,>(xs: T[]): T[] => [...new Set(xs)];

export function axesOf(exp: ExperimentResult): Axes {
  const a = exp.cells.map((c) => c.axes);
  return {
    nodes: unique(a.map((x) => x.node)),
    difficulties: DIFF_ORDER.filter((d) => a.some((x) => x.difficulty === d)),
    players: unique(a.map((x) => x.player)),
    armies: unique(a.map((x) => x.army)),
    overrides: unique(a.map((x) => x.overrides ?? '')),
  };
}

export interface Pick {
  node: string;
  difficulty: Difficulty;
  player: string;
  army: string;
  overrides: string;
}

export const findCell = (exp: ExperimentResult, p: Pick): CellResult | undefined =>
  exp.cells.find((c) => c.axes.node === p.node && c.axes.difficulty === p.difficulty && c.axes.player === p.player && c.axes.army === p.army && (c.axes.overrides ?? '') === p.overrides);

/** The player the traffic light follows: the reference profile when the experiment has it, else the first player. */
export const referencePlayer = (axes: Axes, meta: LabMeta | undefined): string => (meta && axes.players.includes(meta.referenceProfile) ? meta.referenceProfile : axes.players[0] ?? '');

/** Missions in the experiment's own order, story missions first as the content lists them (side nodes keep their place). */
export function missionRows(axes: Axes, meta: LabMeta | undefined): Array<{ id: string; name: string; side: boolean; expectedLevel?: number }> {
  return axes.nodes.map((id) => {
    const n = meta?.nodes.find((x) => x.id === id);
    return { id, name: n?.name ?? id, side: n?.kind === 'side', ...(n ? { expectedLevel: n.expectedLevel } : {}) };
  });
}

export const playerLabel = (meta: LabMeta | undefined, id: string): string => meta?.profiles.find((p) => p.id === id)?.label ?? id;

/** Stale: the experiment was simulated with other content or engine code than the server has now. */
export const isStale = (hashes: { contentHash?: string; engineHash?: string }, meta: LabMeta | undefined): boolean =>
  !!meta && !!hashes.contentHash && !!hashes.engineHash && (hashes.contentHash !== meta.hashes.content || hashes.engineHash !== meta.hashes.engine);
