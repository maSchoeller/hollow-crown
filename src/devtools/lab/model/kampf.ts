/**
 * Kampf: which battle is shown (mission, difficulty, player, run), the facts the head and the inspector read from a recorded battle,
 * and the AI's reason as one sentence. Pure.
 */
import type { Difficulty } from '../../../core';
import type { LabMeta } from '../../../lab/balanceApi';
import type { BattleRecord, CellResult, ExperimentResult, Frame, RecordUnit, RunRow } from '../../../lab/balanceTypes';
import { describeDecision } from '../../../lab/describe';
import { recordContext } from '../../../lab/recordRead';
import { axesOf } from '../pivot';
import { KAMPF } from '../strings/kampf';
import { unitState, type UnitState } from './kampfReading';

export interface BattleSelection {
  mission: string;
  difficulty: Difficulty;
  player: string;
}

/** One battle of a cell that reached the mission. `number` is what the owner calls "Lauf" (1 for the first). */
export interface BattleRow {
  seed: number;
  run: number;
  number: number;
  outcome: Exclude<RunRow['outcome'], 'notArrived'>;
  turns: number;
  lost: boolean;
  downs: number;
}

/** The cells the picker offers: the first army and the first override set of the experiment, as the matrix shows them, and only cells whose battles were reached. */
export function battleCells(exp: ExperimentResult): CellResult[] {
  const axes = axesOf(exp);
  const army = axes.armies[0];
  const ov = axes.overrides[0] ?? '';
  return exp.cells.filter((c) => c.axes.army === army && (c.axes.overrides ?? '') === ov && c.runs.some((r) => r.outcome !== 'notArrived'));
}

/** The cell of a selection, or of a cell key from an old address. */
export function findBattleCell(exp: ExperimentResult, sel: Partial<BattleSelection>, cellKey?: string): CellResult | undefined {
  if (cellKey) {
    const byKey = exp.cells.find((c) => c.key === cellKey);
    if (byKey) return byKey;
  }
  return battleCells(exp).find((c) => c.axes.node === sel.mission && c.axes.difficulty === sel.difficulty && c.axes.player === sel.player);
}

/** The cell with the lowest win rate among the reference player's reached cells: where a first look at a battle is worth most. */
export function worstCell(exp: ExperimentResult, reference?: string): BattleSelection | undefined {
  const cells = battleCells(exp).filter((c) => c.stats.arrived > 0);
  const mine = cells.filter((c) => c.axes.player === reference);
  const pool = mine.length ? mine : cells;
  let worst: CellResult | undefined;
  for (const c of pool) if (!worst || c.stats.winRate < worst.stats.winRate) worst = c;
  return worst ? { mission: worst.axes.node, difficulty: worst.axes.difficulty, player: worst.axes.player } : undefined;
}

/** The battles of a cell in run order. */
export function battleRows(cell: CellResult): BattleRow[] {
  return cell.runs
    .filter((r): r is RunRow & { outcome: BattleRow['outcome'] } => r.outcome !== 'notArrived')
    .map((r) => ({ seed: r.seed, run: r.run, number: r.run + 1, outcome: r.outcome, turns: r.turns, lost: r.outcome !== 'victory', downs: r.downs }));
}

/** The battle to open first: the first lost one (that is why one comes here), else the first. */
export const defaultSeed = (rows: readonly BattleRow[]): number | undefined => (rows.find((r) => r.lost) ?? rows[0])?.seed;

/** "verloren in Runde 8" */
export function battleOutcomeText(r: BattleRow): string {
  const P = KAMPF.picker;
  return r.outcome === 'victory' ? P.won(r.turns) : r.outcome === 'defeat' ? P.lost(r.turns) : P.timeout(r.turns);
}

/** "Lauf 9 · verloren in Runde 8" */
export const battleOptionText = (r: BattleRow): string => KAMPF.picker.runOption(r.number, battleOutcomeText(r));

/** "12 von 40 Kämpfen verloren" */
export const lostSummary = (rows: readonly BattleRow[]): string => KAMPF.picker.lostCount(rows.filter((r) => r.lost).length, rows.length);

export interface PickerOptions {
  missions: Array<{ id: string; name: string }>;
  difficulties: Difficulty[];
  players: Array<{ id: string; name: string }>;
}

/** What each picker field offers, given the fields before it (a mission offers the difficulties it has cells for, and so on). */
export function pickerOptions(exp: ExperimentResult, meta: LabMeta | undefined, sel: Partial<BattleSelection>): PickerOptions {
  const cells = battleCells(exp);
  const nameOf = (id: string) => meta?.nodes.find((n) => n.id === id)?.name ?? id;
  const playerName = (id: string) => meta?.profiles.find((p) => p.id === id)?.label ?? id;
  const uniq = <T,>(xs: T[]) => [...new Set(xs)];
  const missions = uniq(cells.map((c) => c.axes.node)).map((id) => ({ id, name: nameOf(id) }));
  const ofMission = cells.filter((c) => c.axes.node === sel.mission);
  const order: Difficulty[] = ['easy', 'normal', 'hard'];
  const difficulties = order.filter((d) => ofMission.some((c) => c.axes.difficulty === d));
  const players = uniq(ofMission.filter((c) => c.axes.difficulty === sel.difficulty).map((c) => c.axes.player)).map((id) => ({ id, name: playerName(id) }));
  return { missions, difficulties, players };
}

/**
 * A complete, valid selection from what is asked for: a field that is missing or not offered falls back to a sensible value
 * (the first mission, normal, the reference player). Undefined when the run has no battle at all.
 */
export function completeSelection(exp: ExperimentResult, meta: LabMeta | undefined, want: Partial<BattleSelection>, reference?: string): BattleSelection | undefined {
  const first = pickerOptions(exp, meta, {});
  const mission = first.missions.find((m) => m.id === want.mission)?.id ?? first.missions[0]?.id;
  if (!mission) return undefined;
  const second = pickerOptions(exp, meta, { mission });
  const difficulty = second.difficulties.find((d) => d === want.difficulty) ?? (second.difficulties.includes('normal') ? 'normal' : second.difficulties[0]);
  if (!difficulty) return undefined;
  const third = pickerOptions(exp, meta, { mission, difficulty });
  const player = third.players.find((p) => p.id === want.player)?.id ?? third.players.find((p) => p.id === reference)?.id ?? third.players[0]?.id;
  return player ? { mission, difficulty, player } : undefined;
}

/** The seed to show after the selection changed: the asked-for seed when the new cell has it, else the default battle of the cell. */
export function seedAfterChange(exp: ExperimentResult, sel: BattleSelection, keepSeed?: number): number | undefined {
  const cell = findBattleCell(exp, sel);
  if (!cell) return undefined;
  const rows = battleRows(cell);
  return rows.some((r) => r.seed === keepSeed) ? keepSeed : defaultSeed(rows);
}

// ---------------------------------------------------------------------------------------------------------------------------------
// What the head and the inspector say about a recorded battle
// ---------------------------------------------------------------------------------------------------------------------------------

/** One sentence for the head: how the battle ended. */
export function outcomeSentence(rec: Pick<BattleRecord, 'outcome' | 'turns' | 'defeatReason'> & { units: ReadonlyArray<Pick<RecordUnit, 'id' | 'name'>> }): string {
  const H = KAMPF.head;
  if (rec.outcome === 'victory') return H.won(rec.turns);
  if (rec.outcome === 'timeout') return H.timeout(rec.turns);
  const reason = defeatLine(rec.defeatReason, rec.units);
  return `${H.lost(rec.turns)}${reason ? `. ${reason}` : ''}`;
}

/** Why a battle was lost, as a short sentence; empty when the record names no reason. */
export function defeatLine(reason: string | undefined, units: ReadonlyArray<Pick<RecordUnit, 'id' | 'name'>>): string {
  if (!reason) return '';
  if (reason === 'turns' || reason === 'timeout') return KAMPF.defeat.turns;
  if (reason === 'company') return KAMPF.defeat.company;
  if (reason === 'defeat') return '';
  const id = reason.replace(/^unit_dies:/, '');
  const name = units.find((u) => u.id === id)?.name ?? id;
  return KAMPF.defeat.unit(name);
}

export interface BattleFacts {
  rounds: number;
  /** every drop to 0 HP of a player unit, as the run row of Ursache counts it (a unit saved and downed again counts again) */
  downs: number;
  /** of those, how many died */
  deaths: number;
  foesAtEnd: number;
}

export function battleFacts(rec: BattleRecord): BattleFacts {
  return { rounds: rec.turns, downs: rec.row.downs, deaths: rec.summary.losses.filter((l) => l.kind === 'died').length, foesAtEnd: rec.summary.foesAliveAtEnd };
}

/** Short badge of a unit token: its first letter, plus the digits a generic unit carries (`Bandit h3` becomes `B3`). */
export function unitBadge(name: string): string {
  const first = name.trim().charAt(0).toUpperCase();
  const digits = /(\d+)\s*$/.exec(name.trim())?.[1];
  return `${first}${digits ?? ''}`;
}

export interface UnitFacts {
  unit: RecordUnit;
  side: string;
  state: UnitState;
  stateWord: string;
  hp: number;
  maxHp: number;
  x: number;
  y: number;
  dealt: number;
  taken: number;
}

/** What the inspector shows of the chosen unit at a frame. Undefined when the unit is not part of the record or the frame. */
export function unitFacts(rec: BattleRecord, frame: Frame, uid: string | undefined): UnitFacts | undefined {
  if (!uid) return undefined;
  const unit = rec.units.find((u) => u.uid === uid);
  const fu = frame.units.find((u) => u[0] === uid);
  if (!unit || !fu) return undefined;
  const summary = rec.summary.perUnit.find((s) => s.uid === uid);
  const state = unitState(fu);
  return { unit, side: KAMPF.board.side[unit.team] ?? unit.team, state, stateWord: KAMPF.board.state[state] ?? '', hp: fu[3], maxHp: fu[4], x: fu[1], y: fu[2], dealt: summary?.damageDealt ?? 0, taken: summary?.damageTaken ?? 0 };
}

/** The AI's reason for one command: the sentence for level two, the rest of the lines and the score parts for level three. */
export interface Reason {
  sentence: string;
  /** the other lines the describer writes (score breakdown, passed-over plans, tags) */
  more: string[];
  parts: PartRow[];
  /** uid and name of the acting unit */
  actor: string;
  actorName: string;
}

/** One line of the describer as a calm sentence: no "Grund:" label, no score number, a capital letter and a full stop. */
export function plainReason(line: string): string {
  const t = line
    .replace(/^Grund:\s*/, '')
    .replace(/,\s*Wert\s+[-−]?[\d.,]+\s*$/, '')
    .trim();
  if (!t) return '';
  const cap = t.charAt(0).toUpperCase() + t.slice(1);
  return /[.!?]$/.test(cap) ? cap : `${cap}.`;
}

/** The AI's reason for a frame. Undefined when the frame is not a command of the player AI. */
export function reasonOf(rec: BattleRecord, frame: Frame): Reason | undefined {
  const d = frame.decision;
  if (!d) return undefined;
  const lines = describeDecision(d, recordContext(rec));
  const sentence = plainReason(lines[0] ?? '');
  if (!sentence) return undefined;
  const actor = d.unit ?? frame.actor ?? '';
  return { sentence, more: lines.slice(1), parts: partRows(d.parts), actor, actorName: rec.units.find((u) => u.uid === actor)?.name ?? '' };
}

export interface PartRow {
  key: string;
  word: string;
  value: number;
}

/** The score parts of a decision, strongest first, tiny ones left out. */
export function partRows(parts: Record<string, number> | undefined): PartRow[] {
  return Object.entries(parts ?? {})
    .filter(([, v]) => Math.abs(v) >= 0.05)
    .sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))
    .map(([key, value]) => ({ key, word: KAMPF.parts[key] ?? key, value }));
}

/** "+1,5" or "−0,3" with the true minus sign. */
export const signed = (v: number): string => `${v >= 0 ? '+' : '−'}${Math.abs(Math.round(v * 10) / 10).toLocaleString('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}`;
