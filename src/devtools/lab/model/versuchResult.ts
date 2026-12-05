/** The result of an Versuch: base and variant cells paired, their states before and after, the answer sentence, the matrix. Pure. */
import type { Difficulty } from '../../../core';
import { diffCell } from '../../../lab/balanceDiff';
import { overrideToString } from '../../../lab/balanceOverrides';
import { armyLabel } from '../../../lab/balanceSpec';
import type { CellResult, ExperimentResult } from '../../../lab/balanceTypes';
import { num } from '../format';
import { axesOf } from '../pivot';
import { armyName, STATE_WORD } from '../strings/shared';
import { VERSUCH } from '../strings/versuch';
import { describeCell, type CellInfo } from './cells';
import { DIFFICULTY_ORDER } from './answer';

/** A win rate moved by at least this much (5 percentage points) counts as moved in the answer sentence. */
export const MOVE_MIN = 0.05;

export interface PairRow {
  mission: string;
  difficulty: Difficulty;
  before: CellInfo;
  after: CellInfo;
  /** after minus before, as a fraction */
  delta: number;
  /** the delta in whole percentage points */
  points: number;
  moved: boolean;
  /** the two win-rate intervals do not overlap: a clear effect, not luck of the draw */
  clear: boolean;
  /** the state word changed */
  stateChanged: boolean;
  /** runs (arrived in both) won only after / won only before, and the runs both arrived */
  gained: number;
  lost: number;
  paired: number;
}

export interface Pairing {
  rows: PairRow[];
  /** cells of the base without a partner in the variant, and the other way round */
  onlyBase: number;
  onlyVariant: number;
}

export function pairRow(a: CellResult, b: CellResult): PairRow {
  const d = diffCell(a, b);
  const before = describeCell(a);
  const after = describeCell(b);
  const delta = b.stats.winRate - a.stats.winRate;
  const bothArrived = a.stats.arrived > 0 && b.stats.arrived > 0;
  return {
    mission: b.axes.node,
    difficulty: b.axes.difficulty,
    before,
    after,
    delta,
    points: Math.round(delta * 100),
    moved: bothArrived && Math.abs(delta) >= MOVE_MIN,
    clear: bothArrived && (a.stats.winCI[1] < b.stats.winCI[0] || b.stats.winCI[1] < a.stats.winCI[0]),
    stateChanged: before.state.key !== after.state.key,
    gained: d.gained,
    lost: d.lost,
    paired: d.paired,
  };
}

/** Variant against base, cells paired by label (the variant keeps the base's labels), else by mission, difficulty and army. */
export function pairExperiments(base: ExperimentResult, variant: ExperimentResult): Pairing {
  const byLabel = new Map(base.cells.map((c) => [c.label, c]));
  const used = new Set<CellResult>();
  const rows: PairRow[] = [];
  let onlyVariant = 0;
  for (const v of variant.cells) {
    const a = byLabel.get(v.label) ?? base.cells.find((c) => !used.has(c) && c.axes.node === v.axes.node && c.axes.difficulty === v.axes.difficulty && c.axes.army === v.axes.army);
    if (!a || used.has(a)) {
      onlyVariant++;
      continue;
    }
    used.add(a);
    rows.push(pairRow(a, v));
  }
  return { rows, onlyBase: base.cells.filter((c) => !used.has(c)).length, onlyVariant };
}

/** Two players of the same run side by side: `from` is "before", `to` is "after"; cells paired by mission, difficulty, army and override set. */
export function pairPlayers(exp: ExperimentResult, from: string, to: string, filter?: { missions: string[]; difficulties: Difficulty[] }): Pairing {
  const axes = axesOf(exp);
  const army = axes.armies[0];
  const ov = axes.overrides[0] ?? '';
  const pick = (player: string) => exp.cells.filter((c) => c.axes.player === player && c.axes.army === army && (c.axes.overrides ?? '') === ov && (!filter || (filter.missions.includes(c.axes.node) && filter.difficulties.includes(c.axes.difficulty))));
  const as = pick(from);
  const bs = pick(to);
  const rows: PairRow[] = [];
  let onlyBase = 0;
  for (const a of as) {
    const b = bs.find((x) => x.axes.node === a.axes.node && x.axes.difficulty === a.axes.difficulty);
    if (b) rows.push(pairRow(a, b));
    else onlyBase++;
  }
  return { rows, onlyBase, onlyVariant: bs.length - rows.length };
}

/**
 * The rows of one player and one army. A variant measured here has exactly one; older or hand-made runs may hold several, and a matrix
 * shows one of them: the preferred player when there is one, else the first.
 */
export function focusRows(rows: readonly PairRow[], preferred: string | undefined): PairRow[] {
  const players = [...new Set(rows.map((r) => r.after.player))];
  const player = preferred && players.includes(preferred) ? preferred : players[0];
  const ofPlayer = rows.filter((r) => r.after.player === player);
  const army = ofPlayer[0]?.after.cell.axes.army;
  return ofPlayer.filter((r) => r.after.cell.axes.army === army && (r.after.cell.axes.overrides ?? '') === (ofPlayer[0]?.after.cell.axes.overrides ?? ''));
}

/** Does the run have this player on its first army? Then a player comparison needs no new measurement. */
export const runHasPlayer = (exp: ExperimentResult, player: string): boolean => exp.cells.some((c) => c.axes.player === player);

const passes = (r: CellInfo): boolean => r.state.key === 'passt';

/** One sentence: what the change did to the cells that matter. */
export function answerOf(rows: readonly PairRow[]): string {
  const A = VERSUCH.answer;
  if (!rows.length) return A.none;
  const into = rows.filter((r) => !passes(r.before) && passes(r.after)).length;
  const out = rows.filter((r) => passes(r.before) && !passes(r.after)).length;
  const maxPts = Math.max(...rows.map((r) => Math.abs(r.points)));
  const movedRows = rows.filter((r) => r.moved);
  const unsure = movedRows.filter((r) => !r.clear).length;
  const parts: string[] = [];
  if (!into && !out) parts.push(movedRows.length ? A.movedNoSwitch(maxPts) : A.barely);
  else {
    const head = into ? `${A.into(into)}${out ? ` und ${A.intoThenOut(out)}` : ''}.` : `${A.out(out)}.`;
    parts.push(head, A.after(rows.filter((r) => passes(r.after)).length, rows.length));
  }
  if (unsure) parts.push(A.unsure(unsure));
  return parts.join(' ');
}

export interface MatrixLayout {
  missions: string[];
  difficulties: Difficulty[];
  at: (mission: string, difficulty: Difficulty) => PairRow | undefined;
}

/** Rows to a matrix: missions down in the run's order, difficulties across in the game's order. */
export function layoutOf(rows: readonly PairRow[], missionOrder: readonly string[]): MatrixLayout {
  const present = new Set(rows.map((r) => r.mission));
  const missions = [...missionOrder.filter((m) => present.has(m)), ...[...present].filter((m) => !missionOrder.includes(m))];
  const difficulties = DIFFICULTY_ORDER.filter((d) => rows.some((r) => r.difficulty === d));
  const index = new Map(rows.map((r) => [`${r.mission}|${r.difficulty}`, r]));
  return { missions, difficulties: [...difficulties], at: (m, d) => index.get(`${m}|${d}`) };
}

/** The rows sorted by the size of the effect (level 3 table). */
export const byEffect = (rows: readonly PairRow[]): PairRow[] => [...rows].sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta) || b.gained + b.lost - (a.gained + a.lost));

export interface BeforeAfter {
  label: string;
  before: string;
  after: string;
}

/** The four numbers of the inspector, before and after: Siege, Ausfälle, Tote, Runden. */
export function detailMetrics(row: PairRow, words: { wins: string; downs: string; deaths: string; rounds: string }): BeforeAfter[] {
  const a = row.before.cell.stats;
  const b = row.after.cell.stats;
  const none = '–';
  const rounds = (s: typeof a): string => (s.turns.p50 === null ? none : String(s.turns.p50));
  return [
    { label: words.wins, before: a.arrived ? `${Math.round(a.winRate * 100)} %` : none, after: b.arrived ? `${Math.round(b.winRate * 100)} %` : none },
    { label: words.downs, before: a.arrived ? num(a.downsAvg, 1) : none, after: b.arrived ? num(b.downsAvg, 1) : none },
    { label: words.deaths, before: a.arrived ? num(a.deathsAvg ?? 0, 1) : none, after: b.arrived ? num(b.deathsAvg ?? 0, 1) : none },
    { label: words.rounds, before: rounds(a), after: rounds(b) },
  ];
}

export interface VariantChanges {
  /** override lines the variant has and the base has not, over all paired cells */
  lines: string[];
  /** the army change in words */
  army: string[];
  /** the player change in words */
  player: string[];
}

/** What a stored variant changed against its base, read from the cell specs (works on an address alone, without the draft). */
export function variantChanges(base: ExperimentResult, variant: ExperimentResult): VariantChanges {
  const byLabel = new Map(base.cells.map((c) => [c.label, c]));
  const lines = new Set<string>();
  const army = new Set<string>();
  const player = new Set<string>();
  for (const v of variant.cells) {
    const a = byLabel.get(v.label);
    if (!a) continue;
    const have = new Set((a.spec.overrides ?? []).map(overrideToString));
    for (const o of v.spec.overrides ?? []) {
      const s = overrideToString(o);
      if (!have.has(s)) lines.add(s);
    }
    if (JSON.stringify(a.spec.player) !== JSON.stringify(v.spec.player)) player.add(`${a.axes.player} → ${v.axes.player}`);
    else if (JSON.stringify(a.spec.army) !== JSON.stringify(v.spec.army)) army.add(`${armyName(armyLabel(a.spec.army, a.spec.player.profile))} → ${armyName(armyLabel(v.spec.army, v.spec.player.profile))}`);
  }
  return { lines: [...lines], army: [...army], player: [...player] };
}

/** True when two experiments were simulated with the same content and engine (otherwise some of the difference is not the change). */
export const sameState = (a: ExperimentResult, b: ExperimentResult): boolean => a.contentHash === b.contentHash && a.engineHash === b.engineHash;

/** The text "Änderung kopieren" puts on the clipboard: the override lines, then the other changes as comment lines. */
export function copyText(changes: VariantChanges, descriptions: readonly string[]): string {
  const comments = [...changes.army, ...changes.player].map((c) => `// ${c}`);
  const rest = changes.lines.length ? [] : descriptions.map((d) => `// ${d}`);
  return [...changes.lines, ...comments, ...rest].join('\n');
}

/** One sentence for the inspector: how the win rate moved and what that made of the cell. */
export function reasonOf(row: PairRow): string {
  const R = VERSUCH.reason;
  const a = row.before.cell.stats;
  const b = row.after.cell.stats;
  if (!a.arrived || !b.arrived) return R.noData;
  const rate = (x: number): string => `${Math.round(x * 100)} %`;
  const parts = [row.moved ? R.moved(row.delta > 0, rate(a.winRate), rate(b.winRate)) : R.steady(rate(b.winRate))];
  if (row.stateChanged) parts.push(R.nowState(STATE_WORD[row.after.state.key]));
  if (row.moved && !row.clear) parts.push(R.unsure);
  return parts.join(' ');
}
