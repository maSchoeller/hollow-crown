/**
 * SUPPORT TRACK of the simulated player (knobs `staves`, `staffHealBelow`, `spells`, `aim`, `support`, `hitAndRun`, `items`,
 * `allyHeal`; design research/ai-realism-design.md section 2). Stage 1 only provides the hook points the dispatcher
 * (`autoCommand` in autoplay.ts) calls; every hook returns "no decision" until the support track fills it in.
 * "No decision" = `null` (no command) or an empty list: the dispatcher then goes on exactly as before the hook existed.
 * Rules for every branch: build commands from `availableActions` only (legal by construction); never call the mistakes stream;
 * explain each decision with a trace kind of this track (`staff`, `cast`, `aim`, `rally`, `command`, `cheer`, `pursue`, `give`, `item`).
 */
import type { Command } from '../battle/commands';
import type { Pos } from '../defs';
import type { GameData } from '../gameData';
import type { BattleState } from '../state';
import type { Plan } from './ai';
import type { ResolvedStyle, UnitCtx } from './autoCtx';
import type { AiExplain } from './trace';

const NO_PLANS: readonly Plan[] = Object.freeze([]);

/**
 * Hook 0, called once at the top of `autoCommand`, before any unit is evaluated: the hit-and-run follow-up (`pursue` command) of a
 * player unit whose attack opened `s.pursue`. `danger` is the dispatcher's count map for all units.
 */
export function pursueStep(_data: GameData, _s: BattleState, _style: ResolvedStyle, _danger: Map<string, number>, _explain?: AiExplain): Command | null {
  return null;
}

/**
 * Hook 1, called for every unit after the self-potion check and before the attack plans: in this order the potion hand-over
 * (`trade`, free), staff heal, cure item, fire spell, thrown item. A returned command ends this `autoCommand` call.
 */
export function supportBeforeAttack(_c: UnitCtx): Command | null {
  return null;
}

/**
 * Hook 2, called for every unit when the attack plans are built: extra plans that join the normal list and compete on score
 * (for example `aim` from the unit's own tile). They must have the unit's tile as `to` and use `planScore`-compatible scores.
 */
export function supportPlans(_c: UnitCtx): readonly Plan[] {
  return NO_PLANS;
}

/**
 * Hook 3, called at the end of the movement fallback, after the unit chose the tile `to` and no trap was laid: a support action to
 * play from there instead of `wait` (rally, cheer, command). `null` = plain `wait`.
 */
export function supportAtEnd(_c: UnitCtx, _to: Pos): Command | null {
  return null;
}
