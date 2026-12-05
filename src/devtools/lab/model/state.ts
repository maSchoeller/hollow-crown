/**
 * The state of a cell. Pure. The measured win rate decides whether a cell is inside its target band (`verdict.corridor`);
 * "unsicher" applies only when the value is outside the band but its interval reaches back in.
 */
import type { CellResult } from '../../../lab/balanceTypes';
import { BAND_EPSILON, FLAG_ARRIVAL_LOW } from './constants';

export type StateKey = 'passt' | 'zuLeicht' | 'zuSchwer' | 'unsicher' | 'kaumErreicht' | 'keineDaten';
/** The direction a cell is off its band: `easy` = the win rate is above the band, `hard` = below. */
export type Lean = 'easy' | 'hard';

export interface CellState {
  key: StateKey;
  /** set for zuLeicht, zuSchwer, unsicher and kaumErreicht: where the value lies relative to the band */
  lean?: Lean;
  /** keineDaten because the player has no target band on this difficulty (not because nothing arrived) */
  noTarget?: boolean;
}

/** The part of a `CellResult` the state rule reads. */
export interface StateInput {
  stats: { arrived: number; winRate: number; winCI: [number, number] };
  verdict: { corridor: { winMin?: number; winMax?: number }; flags: string[] };
}

export const STATE_KEYS: readonly StateKey[] = ['passt', 'zuLeicht', 'zuSchwer', 'unsicher', 'kaumErreicht', 'keineDaten'];

/** Which side of the band the win rate lies on, or undefined when it is inside (or there is no band). */
export function bandSide(c: StateInput): Lean | undefined {
  const { winMin, winMax } = c.verdict.corridor;
  const w = c.stats.winRate;
  if (winMin !== undefined && w < winMin - BAND_EPSILON) return 'hard';
  if (winMax !== undefined && w > winMax + BAND_EPSILON) return 'easy';
  return undefined;
}

/** How far the win rate lies outside the band (0 when inside), as a fraction (0.12 = 12 percentage points). */
export function bandGap(c: StateInput): number {
  const { winMin, winMax } = c.verdict.corridor;
  const w = c.stats.winRate;
  if (winMin !== undefined && w < winMin) return winMin - w;
  if (winMax !== undefined && w > winMax) return w - winMax;
  return 0;
}

export function cellState(c: StateInput): CellState {
  const { winMin, winMax } = c.verdict.corridor;
  if (c.stats.arrived <= 0) return { key: 'keineDaten' };
  if (winMin === undefined && winMax === undefined) return { key: 'keineDaten', noTarget: true };
  const side = bandSide(c);
  if (!side) return { key: 'passt' };
  // outside the band: with too few arrivals the rate counts only the survivors of earlier missions and says little
  if (c.verdict.flags.includes(FLAG_ARRIVAL_LOW)) return { key: 'kaumErreicht', lean: side };
  const [lo, hi] = c.stats.winCI;
  const reachesBack = side === 'hard' ? winMin !== undefined && hi >= winMin - BAND_EPSILON : winMax !== undefined && lo <= winMax + BAND_EPSILON;
  if (reachesBack) return { key: 'unsicher', lean: side };
  return { key: side === 'hard' ? 'zuSchwer' : 'zuLeicht', lean: side };
}

export const stateOf = (cell: CellResult): CellState => cellState(cell);
