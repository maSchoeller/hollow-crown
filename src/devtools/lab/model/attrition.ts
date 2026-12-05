/** The attrition marker: a cell whose win rate fits but whose squad pays for it (many downs or real deaths). Pure. */
import { ATTRITION_DEATHS_PER_RUN } from './constants';
import type { CellState } from './state';

export interface AttritionInput {
  stats: { downsAvg: number; deathsAvg?: number };
  verdict: { corridor: { downsMax?: number; downsChecked: boolean } };
}

/** Heavy attrition: the squad loses at least `ATTRITION_DEATHS_PER_RUN` units for good per battle, or more downs than the corridor allows. */
export function heavyAttrition(c: AttritionInput): boolean {
  const { downsMax, downsChecked } = c.verdict.corridor;
  if ((c.stats.deathsAvg ?? 0) >= ATTRITION_DEATHS_PER_RUN) return true;
  return downsChecked && downsMax !== undefined && c.stats.downsAvg > downsMax;
}

/** The marker on a cell: only where the win rate fits ("passt"), since an off cell already says more. */
export const attritionMarker = (state: CellState, c: AttritionInput): boolean => state.key === 'passt' && heavyAttrition(c);
