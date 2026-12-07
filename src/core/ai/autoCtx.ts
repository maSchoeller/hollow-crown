/**
 * Shared types of the simulated player (`autoCommand` in autoplay.ts) and its three ability tracks, so that the track modules
 * (autoSupport.ts, autoTactics.ts, autoSide.ts) and the dispatcher never import each other (design: research/ai-realism-design.md).
 */
import type { Pos } from '../defs';
import type { GameData } from '../gameData';
import type { BattleState, BattleUnit } from '../state';
import type { SimBattleStyle } from '../balanceDefs';
import type { RngState } from '../rng';
import type { AiExplain } from './trace';
import type { SideLog } from './autoSide';

/** Today's player: what `autoCommand` plays without a profile (`simulation.profiles` in balance.yaml only changes these). */
export const STANDARD_STYLE: SimBattleStyle = {
  healBelow: 50,
  lowHp: 60,
  dangerWeight: 1,
  dangerShift: 0,
  errandDanger: 2,
  chests: false,
  mistakes: 0,
  // finishDowned and dangerAware stay out: undefined = the difficulty's flags, as before
  // every new knob defaults to "off" = the old behaviour (hard rule 1 of the AI realism work)
  staves: false,
  staffHealBelow: 70,
  spells: false,
  aim: false,
  support: false,
  hitAndRun: false,
  items: false,
  allyHeal: false,
  focusFire: 0,
  dangerModel: 'count',
  terrain: 0,
  sideObjectives: false,
  guardWard: 0,
};

/**
 * The shared plan of one player phase (focus targets, activation order), built by the tactics track in `autoplay()` and passed to
 * `autoCommand` through `AutoStyle.phase`. Runtime only: never in YAML or the zod schema. Owned by autoTactics.ts.
 */
export interface AutoPhase {
  /** unit uids in the order they should act */
  order: string[];
  /** unit uid -> the foe uid it is meant to hit */
  focus: Record<string, string>;
  /** the turn the plan was made for (a plan of an earlier turn is never used) */
  turn: number;
  /** foe uid -> the units assigned to it in the order they act; the last one is the finisher */
  groups: Record<string, string[]>;
  /** units that can kill their foe alone (they act first) */
  solo: string[];
}

/**
 * A simulated player profile for `autoCommand` (`pnpm sim --profile`): values left out play as today. `rng` is the profile's own
 * stream for the mistakes (never the battle's RNG, so the combat rolls stay as they are); without it no mistakes are made.
 * `phase` is the runtime-only phase plan of the tactics track.
 */
export type AutoStyle = Partial<SimBattleStyle> & { rng?: RngState; phase?: AutoPhase; sideLog?: SideLog };

/** `AutoStyle` with the defaults filled in (what `autoCommand` works with). `finishDowned` and `dangerAware` stay optional (undefined = the difficulty). */
export type ResolvedStyle = SimBattleStyle & { rng?: RngState; phase?: AutoPhase; sideLog?: SideLog };

/**
 * What the track hooks see of the unit being evaluated now. Built once per unit at the top of the unit loop; the hooks must not
 * mutate any of it. `danger` is the tile danger the dispatcher uses for this unit (the tactics track may swap the model per unit).
 */
export interface UnitCtx {
  data: GameData;
  s: BattleState;
  u: BattleUnit;
  style: ResolvedStyle;
  explain?: AiExplain;
  /** tiles the unit can stop on this turn */
  dests: Pos[];
  danger: Map<string, number>;
  /** share of max HP, 0..100 */
  hpPct: number;
  /** a unit that must survive (lord) */
  vip: boolean;
  /** active foes on the board */
  enemies: BattleUnit[];
}
