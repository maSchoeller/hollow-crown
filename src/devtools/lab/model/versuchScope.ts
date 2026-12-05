/** The scope of an Versuch: which cells of the base run are measured again with the change. Pure. */
import type { Difficulty } from '../../../core';
import type { CellResult, ExperimentResult } from '../../../lab/balanceTypes';
import { axesOf, type Axes } from '../pivot';
import type { ScopeChoice } from './versuchDraft';

export type Scope = ScopeChoice;

export interface ScopeSeed {
  difficulty?: Difficulty;
  player?: string;
}

/**
 * The scope without the user's hand: every mission, the difficulty the route has selected (else all), and the player of the route
 * (else the reference player). A selected cell in Lage or Ursache thus leads to its whole difficulty column.
 */
export function defaultScope(axes: Axes, reference: string, seed: ScopeSeed): Scope {
  return {
    missions: [...axes.nodes],
    difficulties: seed.difficulty && axes.difficulties.includes(seed.difficulty) ? [seed.difficulty] : [...axes.difficulties],
    player: seed.player && axes.players.includes(seed.player) ? seed.player : reference,
  };
}

/** The user's choice cut down to what the run has; an empty choice of one axis stays empty (it measures nothing). */
export function effectiveScope(choice: ScopeChoice | undefined, fallback: Scope, axes: Axes): Scope {
  if (!choice) return fallback;
  return {
    missions: axes.nodes.filter((n) => choice.missions.includes(n)),
    difficulties: axes.difficulties.filter((d) => choice.difficulties.includes(d)),
    player: axes.players.includes(choice.player) ? choice.player : fallback.player,
  };
}

/** The cells of the base run inside the scope: the run's first army and first override set, as the matrix of Lage picks them. */
export function scopeCells(exp: ExperimentResult, scope: Scope): CellResult[] {
  const axes = axesOf(exp);
  const army = axes.armies[0];
  const ov = axes.overrides[0] ?? '';
  return exp.cells.filter((c) => scope.missions.includes(c.axes.node) && scope.difficulties.includes(c.axes.difficulty) && c.axes.player === scope.player && c.axes.army === army && (c.axes.overrides ?? '') === ov);
}

export interface ScopeCost {
  cells: number;
  battles: number;
}

export const scopeCost = (cells: readonly unknown[], runs: number): ScopeCost => ({ cells: cells.length, battles: cells.length * runs });

/** Why the scope cannot be measured, or undefined. `limits` are the server's (`LabMeta.limits`). */
export type ScopeProblem = { kind: 'noCells' } | { kind: 'tooMany'; battles: number; max: number };
export function scopeProblem(cost: ScopeCost, limits: { maxBattles: number; maxCells: number }): ScopeProblem | undefined {
  if (cost.cells === 0) return { kind: 'noCells' };
  if (cost.battles > limits.maxBattles || cost.cells > limits.maxCells) return { kind: 'tooMany', battles: cost.battles, max: limits.maxBattles };
  return undefined;
}

/** True when the scope covers every mission and difficulty of the run. */
export const isFullScope = (scope: Scope, axes: Axes): boolean => scope.missions.length === axes.nodes.length && scope.difficulties.length === axes.difficulties.length;

/** Toggle one value in a list, keeping the order of `all`. */
export function toggled<T>(list: readonly T[], value: T, all: readonly T[]): T[] {
  const next = list.includes(value) ? list.filter((x) => x !== value) : [...list, value];
  return all.filter((x) => next.includes(x));
}
