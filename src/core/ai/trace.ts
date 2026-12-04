import type { Action, Command } from '../battle/commands';
import type { Pos } from '../defs';
import type { GameEvent } from '../events';
import type { BattleState } from '../state';

/**
 * What the player autoplay (`autoCommand`) decided and why. Plain JSON, safe to store in a battle record.
 * Only produced when a caller passes an explain sink / a trace, never in bulk simulation.
 */
export type AiDecisionKind =
  | 'goal' // a goal unit stands on its reach / seize / escape tile
  | 'rescue' // carries a downed ally off
  | 'errand' // visit, talk, open a chest or a door of a treasure hunt (`note` holds the action kind)
  | 'lever' // pulls a lever (gate errand or a lever that opens the door in the way)
  | 'door' // opens a door that bars the way
  | 'heal' // drinks a healing item
  | 'attack' // best attack plan (`attack` or `ballista` action)
  | 'approach' // walks towards its targets without acting (`note` names the targets and the danger limit)
  | 'wait' // holds the line, escorts, or ends the move on the best tile
  | 'trap' // lays a trap next to the tile it ends on
  | 'endPhase' // nobody left to move
  // --- support track (src/core/ai/autoSupport.ts): staves, spells, class actions, items, potion hand-over
  | 'staff' // heals a hurt ally with a staff (`target`, `note` holds the hp share)
  | 'cast' // casts a fire spell on a cluster of foes (`to` the origin, `note` the net targets)
  | 'aim' // marksman aims from where it stands (`target`)
  | 'rally' // captain rallies allies around the tile
  | 'command' // tactician gives a spent ally another action (`target`)
  | 'cheer' // minstrel cheers an ally (`target`)
  | 'pursue' // hit and run: follows up after an attack onto a safer tile
  | 'give' // hands a healing potion to an adjacent hurt ally (`target`)
  | 'item' // throws a damage item or drinks a cure item (`note` names the use)
  // --- tactics track (src/core/ai/autoTactics.ts): focus fire, activation order, danger by damage, terrain
  | 'phase' // the phase plan of the group (focus target, order); optional announcement, the effects ride on tags of the decisions
  // --- side track (src/core/ai/autoSide.ts): side objectives
  | 'side'; // a step taken because of a side objective (`note` names the objective)

/** One alternative plan that lost against the chosen one. */
export interface AiCandidate {
  to: Pos;
  action: Action;
  score: number;
}

export interface AiDecision {
  /** Unit uid; absent for `endPhase`. */
  unit?: string;
  kind: AiDecisionKind;
  /** Target unit uid, where the decision has one. */
  target?: string;
  /** Tile the unit ends its move on. */
  to?: Pos;
  /** Final (danger adjusted) score of the chosen attack plan. */
  score?: number;
  /**
   * The named terms of an attack's score: dealt, kill, counter, healer, lowestHp, objective, grudge, downed, terrain,
   * highGround, dangerAware (difficulty) and `threat` (the player AI's own tile-danger penalty, negative). They add up to `score`.
   */
  parts?: Record<string, number>;
  /** Up to three next-best attack plans. */
  rejected?: AiCandidate[];
  /** Free text key facts (reason, targets, limits), English. */
  note?: string;
  /**
   * Machine-readable labels of why the decision came out as it did, shown by the protocol viewer: `mistake` (a novice's deliberate
   * worse choice; on an attack `rejected` then lists the better plans it passed over), `focus` (a hit on the phase's shared target),
   * `terrain` (the terrain tie-break decided the tile), `danger:damage` (the damage model changed the choice), `side:<objective id>`.
   */
  tags?: string[];
}

/** A novice's deliberate mistake: the `mistake` tag (older records carry the note `mistake` on an attack instead). */
export const isMistake = (d: Pick<AiDecision, 'note' | 'tags'>): boolean => !!d.tags?.includes('mistake') || d.note === 'mistake';

export type AiExplain = (decision: AiDecision) => void;

/** Why `autoplay` returned. */
export type AutoStopped = 'outcome' | 'turnLimit' | 'commandLimit';

export interface AutoStep {
  /** Index in the command log. */
  index: number;
  command: Command;
  /** Turn and phase the command was issued in (before it ran). */
  turn: number;
  phase: BattleState['phase'];
  /** The events of exactly this command. */
  events: GameEvent[];
  /** State after the command. A reference, not a copy: clone it if you keep it past `onStep`. */
  state: BattleState;
  /** Why the player AI chose the command (always set for commands made by `autoCommand`). */
  decision?: AiDecision;
}

export interface AutoTrace {
  /** Called once before the first command with the start state (not copied). */
  onStart?(state: BattleState): void;
  onStep?(step: AutoStep): void;
}
