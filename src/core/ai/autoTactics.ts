/**
 * TACTICS TRACK of the simulated player (knobs `focusFire`, `dangerModel`, `terrain`; design research/ai-realism-design.md
 * sections 4, 5 and 2.6). Stage 1 only provides the hook points the dispatcher (`autoCommand`, `autoplay` in autoplay.ts) calls;
 * every hook returns its input unchanged / "no decision" until the tactics track fills it in. At the default knobs the hooks must
 * return the very same objects they were given (the dispatcher relies on that to stay bit-identical).
 * Trace: tag decisions with `focus`, `terrain`, `danger:damage` (see `AiDecision.tags`); the phase plan may announce itself with kind `phase`.
 */
import type { GameEvent } from '../events';
import type { GameData } from '../gameData';
import type { BattleState, BattleUnit } from '../state';
import type { Pos } from '../defs';
import type { Plan } from './ai';
import type { AutoPhase, AutoStyle, ResolvedStyle, UnitCtx } from './autoCtx';

/**
 * Hook A, called in `autoplay()` before every `autoCommand` of a run: the phase plan to pass on as `style.phase`. `previous` is the
 * plan used for the last command, `events` the events of that command (a kill, down or flight is the reason to replan; undefined at the
 * first command). `undefined` = no plan (focusFire 0): the dispatcher then plays without one.
 */
export function updatePhase(_data: GameData, _s: BattleState, _style: AutoStyle, _previous: AutoPhase | undefined, _events: readonly GameEvent[] | undefined): AutoPhase | undefined {
  return undefined;
}

/**
 * Hook B, called at the top of `autoCommand`: the units in the order they are evaluated (the first unacted one acts). Default is
 * `s.units` itself (the same array).
 */
export function rosterFor(_data: GameData, s: BattleState, _style: ResolvedStyle): readonly BattleUnit[] {
  return s.units;
}

/**
 * Hook C, called for each unit before it is evaluated: the tile danger map to use for it. `all` is the count map of the whole
 * company (`dangerCounts`). Default returns `all` itself.
 */
export function unitDanger(_data: GameData, _s: BattleState, _u: BattleUnit, _style: ResolvedStyle, all: Map<string, number>): Map<string, number> {
  return all;
}

/**
 * Hook D, called with the unit's finished attack plans (filtered, threat applied, not yet sorted): may add score parts such as the
 * focus bonus. Default returns `plans` itself.
 */
export function adjustPlans<T extends Plan>(_c: UnitCtx, plans: T[]): T[] {
  return plans;
}

/**
 * Hook E, called in the movement fallback: a bonus (higher is better, below one path step = 10) per tile that breaks ties between
 * equally near tiles (terrain, chokepoints). `undefined` = no tie-break (the old `near * 10 + danger`).
 */
export function tileBonus(_c: UnitCtx): ((p: Pos) => number) | undefined {
  return undefined;
}
