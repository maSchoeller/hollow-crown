/** "Strategien": players compared on the same seeds. Pure: picks the cells, pools several missions, pairs runs against the reference. */
import type { Difficulty } from '../../../core';
import { diffCell } from '../../../lab/balanceDiff';
import { summarizeRuns } from '../../../lab/balanceStats';
import type { CellResult, CellStats, ExperimentResult } from '../../../lab/balanceTypes';

export interface PlayerRow {
  player: string;
  /** the cells of this player (one per mission) */
  cells: CellResult[];
  stats: CellStats;
  /** runs where this player won and the reference lost / lost and the reference won; `paired` = runs both arrived (reference row: absent) */
  paired?: { gained: number; lost: number; paired: number };
}

export interface StrategyQuery {
  /** missions pooled into the comparison */
  nodes: string[];
  difficulty: Difficulty;
  army: string;
  overrides: string;
}

export function cellsOf(exp: ExperimentResult, q: StrategyQuery, player: string): CellResult[] {
  return q.nodes.flatMap((node) => exp.cells.filter((c) => c.axes.node === node && c.axes.difficulty === q.difficulty && c.axes.player === player && c.axes.army === q.army && (c.axes.overrides ?? '') === q.overrides));
}

/** One row per player that has cells for all asked missions; stats pooled over the missions. The reference row comes first, the others by win rate. */
export function playerRows(exp: ExperimentResult, q: StrategyQuery, players: string[], reference: string): PlayerRow[] {
  const refCells = cellsOf(exp, q, reference);
  const rows: PlayerRow[] = [];
  for (const player of players) {
    const cells = cellsOf(exp, q, player);
    if (cells.length !== q.nodes.length || !cells.length) continue;
    const runs = cells.flatMap((c) => c.runs);
    const stats = cells.length === 1 ? cells[0]!.stats : summarizeRuns(runs, [...new Set(cells.flatMap((c) => Object.keys(c.stats.side)))]);
    const row: PlayerRow = { player, cells, stats };
    if (player !== reference && refCells.length === q.nodes.length) {
      const sum = { gained: 0, lost: 0, paired: 0 };
      for (const c of cells) {
        const ref = refCells.find((r) => r.axes.node === c.axes.node);
        if (!ref) continue;
        const d = diffCell(ref, c);
        sum.gained += d.gained;
        sum.lost += d.lost;
        sum.paired += d.paired;
      }
      row.paired = sum;
    }
    rows.push(row);
  }
  return rows.sort((a, b) => (a.player === reference ? -1 : b.player === reference ? 1 : b.stats.winRate - a.stats.winRate));
}

/** Players, difficulties and armies the experiment has, restricted to what the chosen missions all have. */
export function strategyChoices(exp: ExperimentResult): { players: string[]; difficulties: Difficulty[]; armies: string[]; overrides: string[]; nodes: string[] } {
  const u = <T,>(xs: T[]) => [...new Set(xs)];
  const a = exp.cells.map((c) => c.axes);
  const order: Difficulty[] = ['easy', 'normal', 'hard'];
  return {
    players: u(a.map((x) => x.player)),
    difficulties: order.filter((d) => a.some((x) => x.difficulty === d)),
    armies: u(a.map((x) => x.army)),
    overrides: u(a.map((x) => x.overrides ?? '')),
    nodes: u(a.map((x) => x.node)),
  };
}

/** `Seeds 1–12` with how many runs the pairing can use at most. */
export const pairText = (p: { gained: number; lost: number; paired: number }): string => `+${p.gained} / −${p.lost} von ${p.paired}`;
