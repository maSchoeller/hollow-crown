/** Reading the matrix of one player: every (mission, difficulty) cell with its state. Pure. */
import type { Difficulty } from '../../../core';
import type { CellResult, ExperimentResult } from '../../../lab/balanceTypes';
import { axesOf } from '../pivot';
import { attritionMarker } from './attrition';
import { bandGap, cellState, type CellState } from './state';

export interface CellInfo {
  mission: string;
  difficulty: Difficulty;
  player: string;
  cell: CellResult;
  state: CellState;
  /** heavy attrition although the win rate fits */
  attrition: boolean;
  /** distance of the win rate from the band as a fraction, 0 inside */
  gap: number;
}

export function describeCell(cell: CellResult): CellInfo {
  const state = cellState(cell);
  return { mission: cell.axes.node, difficulty: cell.axes.difficulty, player: cell.axes.player, cell, state, attrition: attritionMarker(state, cell), gap: bandGap(cell) };
}

/**
 * The cells of one player (first army, first override set, as the old overview picked them), in the experiment's order.
 * Missing combinations are simply absent.
 */
export function matrixOf(exp: ExperimentResult, player: string): CellInfo[] {
  const axes = axesOf(exp);
  const army = axes.armies[0];
  const ov = axes.overrides[0] ?? '';
  return exp.cells.filter((c) => c.axes.player === player && c.axes.army === army && (c.axes.overrides ?? '') === ov).map(describeCell);
}
