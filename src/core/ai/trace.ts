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
  | 'endPhase'; // nobody left to move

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
}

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
