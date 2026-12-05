/** The grid of the Lage view: missions down, difficulties across; keyboard movement, neighbours, players, campaign strip. Pure. */
import type { Difficulty } from '../../../core';
import type { LabMeta } from '../../../lab/balanceApi';
import type { ExperimentResult } from '../../../lab/balanceTypes';
import type { Axes } from '../pivot';
import { answerSentence } from './answer';
import type { CellInfo } from './cells';
import { matrixOf } from './cells';
import { buildFindings, type Finding } from './findings';
import { ageInDays } from './run';

export interface GridRow {
  mission: string;
  cells: Array<CellInfo | undefined>;
}

export interface Grid {
  difficulties: Difficulty[];
  rows: GridRow[];
}

export interface CellPos {
  mission: string;
  difficulty: Difficulty;
}

export type MoveKey = 'ArrowUp' | 'ArrowDown' | 'ArrowLeft' | 'ArrowRight' | 'Home' | 'End';
export const MOVE_KEYS: readonly string[] = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End'];
export const isMoveKey = (k: string): k is MoveKey => MOVE_KEYS.includes(k);

export function buildGrid(cells: CellInfo[], missions: string[], difficulties: Difficulty[]): Grid {
  return {
    difficulties,
    rows: missions.map((mission) => ({ mission, cells: difficulties.map((d) => cells.find((c) => c.mission === mission && c.difficulty === d)) })),
  };
}

export const gridCell = (grid: Grid, p: CellPos): CellInfo | undefined => {
  const col = grid.difficulties.indexOf(p.difficulty);
  return col < 0 ? undefined : grid.rows.find((r) => r.mission === p.mission)?.cells[col];
};

/** The first cell that exists, in reading order. */
export function firstCell(grid: Grid): CellPos | undefined {
  for (const r of grid.rows) {
    const col = r.cells.findIndex(Boolean);
    if (col >= 0) return { mission: r.mission, difficulty: grid.difficulties[col]! };
  }
  return undefined;
}

/**
 * Where an arrow key leads from `from`: the nearest existing cell in that direction (gaps are skipped), `Home` and `End` go to the
 * first and last cell of the row. Undefined when there is nowhere to go.
 */
export function moveInGrid(grid: Grid, from: CellPos, key: MoveKey): CellPos | undefined {
  const r0 = grid.rows.findIndex((r) => r.mission === from.mission);
  const c0 = grid.difficulties.indexOf(from.difficulty);
  if (r0 < 0 || c0 < 0) return undefined;
  const at = (r: number, c: number): CellPos | undefined => (grid.rows[r]?.cells[c] ? { mission: grid.rows[r]!.mission, difficulty: grid.difficulties[c]! } : undefined);
  if (key === 'Home' || key === 'End') {
    const cols = grid.rows[r0]!.cells.map((c, i) => (c ? i : -1)).filter((i) => i >= 0);
    const target = key === 'Home' ? cols[0] : cols[cols.length - 1];
    return target === undefined || target === c0 ? undefined : at(r0, target);
  }
  const dr = key === 'ArrowUp' ? -1 : key === 'ArrowDown' ? 1 : 0;
  const dc = key === 'ArrowLeft' ? -1 : key === 'ArrowRight' ? 1 : 0;
  for (let r = r0 + dr, c = c0 + dc; r >= 0 && r < grid.rows.length && c >= 0 && c < grid.difficulties.length; r += dr, c += dc) {
    const hit = at(r, c);
    if (hit) return hit;
  }
  return undefined;
}

/** The other difficulties of one mission, in the grid's order: the "Nachbarn" of the inspector. */
export function neighboursOf(grid: Grid, p: CellPos): CellInfo[] {
  const row = grid.rows.find((r) => r.mission === p.mission);
  return (row?.cells ?? []).filter((c): c is CellInfo => !!c && c.difficulty !== p.difficulty);
}

/** The players of a run, the reference first, the rest in the run's order. */
export function playersOf(axes: Axes, reference: string): string[] {
  return [...axes.players.filter((p) => p === reference), ...axes.players.filter((p) => p !== reference)];
}

export type LageMode = 'matrix' | 'kampagne';
export const MODE_KEY = 'mode';
export const modeOf = (extra: Record<string, string>): LageMode => (extra[MODE_KEY] === 'kampagne' ? 'kampagne' : 'matrix');
/** The `extra` of a route for a mode (the matrix is the default and leaves the address clean). */
export const extraForMode = (mode: LageMode): Record<string, string> => (mode === 'kampagne' ? { [MODE_KEY]: 'kampagne' } : {});

// ---------------------------------------------------------------------------------------------------------------------------------
// Campaign strip: how the squad arrives per difficulty along the missions
// ---------------------------------------------------------------------------------------------------------------------------------

export interface StripCell {
  info: CellInfo;
  /** mean level of the army before the mission */
  level: number;
  expected: number;
  /** level off the expected one by more than the lab's tolerance */
  levelOff: boolean;
  /** share of the runs that are still in the campaign when they reach this mission */
  alive: number;
  /** mean deaths of the missions before this one added up; undefined when one of them has no count */
  deathsSoFar: number | undefined;
}

/** Whether the cells come from campaign armies (a chained way through the missions); fixed-level armies have no such way. */
export const hasCampaign = (cells: CellInfo[]): boolean => cells.some((c) => c.cell.spec.army.kind === 'campaign' && c.cell.stats.arrived > 0);

/** One strip cell per grid cell with arrivals; deaths are added up down each difficulty column in mission order. */
export function campaignStrip(grid: Grid, tolerance: number): Array<Array<StripCell | undefined>> {
  const sums: Array<number | undefined> = grid.difficulties.map(() => 0);
  return grid.rows.map((row) =>
    row.cells.map((info, col) => {
      const before = sums[col];
      if (!info) {
        sums[col] = undefined;
        return undefined;
      }
      const d = info.cell.stats.deathsAvg;
      sums[col] = before === undefined || d === undefined ? undefined : before + (info.cell.stats.arrived > 0 ? d : 0);
      if (info.cell.stats.arrived <= 0) return undefined;
      const { levelAvg, expectedLevel } = info.cell.army;
      return { info, level: levelAvg, expected: expectedLevel, levelOff: Math.abs(levelAvg - expectedLevel) > tolerance, alive: info.cell.stats.arrivalRate, deathsSoFar: before };
    }),
  );
}

// ---------------------------------------------------------------------------------------------------------------------------------
// The whole view as data
// ---------------------------------------------------------------------------------------------------------------------------------

/** The same cell for every player of the run (the inspector's "Spielertypen"); `info` is missing where a player has no such cell. */
export function playerRows(exp: ExperimentResult, players: string[], at: CellPos): Array<{ player: string; info: CellInfo | undefined }> {
  return players.map((player) => ({ player, info: matrixOf(exp, player).find((c) => c.mission === at.mission && c.difficulty === at.difficulty) }));
}

export interface LageInput {
  exp: ExperimentResult;
  axes: Axes;
  reference: string;
  stale: boolean;
  finishedAt: string;
  now: number;
  meta: Pick<LabMeta, 'levelTolerance'>;
  /** the route's selections */
  sel: { player?: string | undefined; mission?: string | undefined; difficulty?: Difficulty | undefined; extra: Record<string, string> };
}

export interface LageModel {
  players: string[];
  player: string;
  mode: LageMode;
  cells: CellInfo[];
  grid: Grid;
  answer: string;
  findings: Finding[];
  /** the selected cell, when the route names one that exists for this player */
  selected: CellInfo | undefined;
  /** the route names a cell this run does not have */
  selectionMissing: boolean;
  campaign: Array<Array<StripCell | undefined>> | undefined;
  campaignAvailable: boolean;
}

export function lageModel(input: LageInput): LageModel {
  const { exp, axes, reference, sel } = input;
  const players = playersOf(axes, reference);
  const player = sel.player && players.includes(sel.player) ? sel.player : (players[0] ?? reference);
  const cells = matrixOf(exp, player);
  const grid = buildGrid(cells, axes.nodes, axes.difficulties);
  const mode = modeOf(sel.extra);
  const asked = sel.mission !== undefined && sel.difficulty !== undefined ? { mission: sel.mission, difficulty: sel.difficulty } : undefined;
  const selected = asked ? gridCell(grid, asked) : undefined;
  const campaignAvailable = hasCampaign(cells);
  return {
    players,
    player,
    mode,
    cells,
    grid,
    answer: answerSentence(cells.map((c) => ({ difficulty: c.difficulty, state: c.state }))),
    findings: buildFindings({ cells, stale: input.stale, ageDays: ageInDays(input.finishedAt, input.now) }),
    selected,
    selectionMissing: !!asked && !selected,
    campaign: mode === 'kampagne' && campaignAvailable ? campaignStrip(grid, input.meta.levelTolerance) : undefined,
    campaignAvailable,
  };
}
