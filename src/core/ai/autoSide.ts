/**
 * SIDE-OBJECTIVE TRACK of the simulated player (knob `sideObjectives`, `simulation.player` numbers; design
 * research/ai-realism-design.md section 6). Stage 1 only provides the hook point the dispatcher (`autoCommand` in autoplay.ts) calls;
 * it returns the neutral steering until the side track fills it in. The steering never issues commands: the dispatcher merges its
 * numbers into the values it already uses (errand targets, danger tolerance, retreat thresholds).
 * Trace: tag decisions with `side:<objective id>`; a step taken only because of a side objective may use kind `side`.
 */
import type { Pos } from '../defs';
import type { GameData } from '../gameData';
import type { BattleState, BattleUnit } from '../state';
import type { ResolvedStyle } from './autoCtx';

/** What the side objectives change for one unit this call. All zero / empty / false = no effect. */
export interface SideSteering {
  /** extra tiles the unit may head for as errands (villages, chests, a recruitable foe) */
  errands: Pos[];
  /** the unit runs its errands although a defended ward is under attack (`guarding` is ignored) */
  ignoreGuard: boolean;
  /** added to the unit's errand danger tolerance */
  errandDanger: number;
  /** added to the HP share (percent) below which the unit plays safe */
  lowHp: number;
  /** added to the HP share (percent) below which the unit drinks a potion */
  healBelow: number;
  /** added to the unit's movement danger limit (negative = more careful, positive = bolder) */
  dangerShift: number;
}

/** The neutral steering, shared: the dispatcher compares nothing by identity, but keep it frozen. */
export const NO_STEERING: SideSteering = Object.freeze({ errands: [], ignoreGuard: false, errandDanger: 0, lowHp: 0, healBelow: 0, dangerShift: 0 }) as SideSteering;

/** Hook, called for every unit at the top of its evaluation. Default returns `NO_STEERING`. */
export function sideSteering(_data: GameData, _s: BattleState, _u: BattleUnit, _style: ResolvedStyle): SideSteering {
  return NO_STEERING;
}
