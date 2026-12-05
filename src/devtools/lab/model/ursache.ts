/** The Ursache view as pure functions: which cell is selected, the sentence and metrics of the head, the line on the losses, the lost battles, the inspector rows. */
import type { Difficulty } from '../../../core';
import type { CellResult, ExperimentResult } from '../../../lab/balanceTypes';
import { corridorWin, num, pct, plural } from '../format';
import type { Axes } from '../pivot';
import { DIFFICULTY_LABEL, STATE_WORD, WORD } from '../strings/shared';
import { BATTLE, HEAD, LOSS, METRIC, REASON, upperFirst, URSACHE } from '../strings/ursache';
import type { MetricItem } from '../ui/Metric';
import { DIFFICULTY_ORDER } from './answer';
import { matrixOf, type CellInfo } from './cells';
import type { LabRoute, RoutePatch } from './route';
import type { StateKey } from './state';

/** The id the engine uses for the main figure in `defeatReason` (the avatar). */
export const MAIN_FIGURE_ID = 'avatar';
/** Lost battles shown on level two before the rest folds away. */
export const LOST_SHOWN = 5;

export interface Selection {
  mission: string;
  difficulty: Difficulty;
  player: string;
}

export interface Resolved {
  /** undefined when the run has no cell at all */
  selection: Selection | undefined;
  info: CellInfo | undefined;
  /** missions that have cells for the player, in the run's order */
  missions: string[];
  difficulties: Difficulty[];
  /** the players of the run, reference first */
  players: string[];
  /** the cells of the selected player */
  cells: CellInfo[];
  prev?: string;
  next?: string;
}

const RANK: Partial<Record<StateKey, number>> = { zuSchwer: 5, zuLeicht: 4, unsicher: 3, kaumErreicht: 2 };
const rank = (c: CellInfo): number => RANK[c.state.key] ?? (c.attrition ? 1 : 0);

/** The cell worth looking at first: the most off one, else the first. */
export function worstCell(cells: CellInfo[]): CellInfo | undefined {
  let best: CellInfo | undefined;
  for (const c of cells) if (!best || rank(c) > rank(best) || (rank(c) === rank(best) && c.gap > best.gap)) best = c;
  return best;
}

export const orderPlayers = (players: string[], reference: string): string[] => [...players].sort((a, b) => Number(b === reference) - Number(a === reference));

/** Reads the route against the run: invalid or missing parts fall back (player: the reference; cell: the one that is most off). */
export function resolveSelection(exp: ExperimentResult, axes: Axes, reference: string, route: Pick<LabRoute, 'mission' | 'difficulty' | 'player'>): Resolved {
  const players = orderPlayers(axes.players, reference);
  const player = route.player && players.includes(route.player) ? route.player : (players[0] ?? '');
  const cells = player ? matrixOf(exp, player) : [];
  const empty: Resolved = { selection: undefined, info: undefined, missions: [], difficulties: [], players, cells };
  if (!cells.length) return empty;
  const missions = [...new Set(cells.map((c) => c.mission))];
  const exact = cells.find((c) => c.mission === route.mission && c.difficulty === route.difficulty);
  const ofMission = route.mission ? cells.find((c) => c.mission === route.mission) : undefined;
  const info = exact ?? ofMission ?? worstCell(cells)!;
  const at = missions.indexOf(info.mission);
  return {
    selection: { mission: info.mission, difficulty: info.difficulty, player },
    info,
    missions,
    difficulties: DIFFICULTY_ORDER.filter((d) => cells.some((c) => c.difficulty === d)),
    players,
    cells,
    ...(at > 0 ? { prev: missions[at - 1]! } : {}),
    ...(at >= 0 && at < missions.length - 1 ? { next: missions[at + 1]! } : {}),
  };
}

/** The patch that writes the resolved selection into the address, or undefined when the address already says it (every selection is a route). */
export function canonicalPatch(r: Resolved, route: Pick<LabRoute, 'mission' | 'difficulty' | 'player'>): RoutePatch | undefined {
  const s = r.selection;
  if (!s) return undefined;
  return route.mission === s.mission && route.difficulty === s.difficulty && route.player === s.player ? undefined : { mission: s.mission, difficulty: s.difficulty, player: s.player };
}

/** Where the Kampf view opens for one battle of the selected cell. */
export const battlePatch = (s: Selection, seed: number): RoutePatch => ({ view: 'kampf', mission: s.mission, difficulty: s.difficulty, player: s.player, seed, from: 'ursache' });
/** The Ursache view for another cell. */
export const cellPatch = (s: Selection, over: Partial<Selection>): RoutePatch => ({ view: 'ursache', ...s, ...over });

// ---------------------------------------------------------------------------------------------------------------------------------
// The head
// ---------------------------------------------------------------------------------------------------------------------------------

const hasData = (c: CellInfo): boolean => c.cell.stats.arrived > 0;
export const winText = (c: CellInfo): string => (hasData(c) ? pct(c.cell.stats.winRate) : HEAD.none);

/** One sentence: what is off, in numbers. The state decides the wording; a level flag adds what the squad looks like. */
export function headSentence(c: CellInfo): string {
  const { stats, verdict } = c.cell;
  const win = pct(stats.winRate);
  const range = corridorWin(verdict.corridor);
  const { winMin, winMax } = verdict.corridor;
  const level = verdict.flags.includes('level:high') ? ` ${HEAD.levelHigh}` : verdict.flags.includes('level:low') ? ` ${HEAD.levelLow}` : '';
  switch (c.state.key) {
    case 'passt':
      return c.attrition ? HEAD.passtAttrition(win) : HEAD.passt(win, range);
    case 'zuLeicht':
      return HEAD.zuLeicht(win, winMax !== undefined ? pct(winMax) : range) + level;
    case 'zuSchwer':
      return HEAD.zuSchwer(win, winMin !== undefined ? pct(winMin) : range) + level;
    case 'unsicher':
      return (c.state.lean === 'easy' ? HEAD.unsicherEasy(win, range) : HEAD.unsicherHard(win, range)) + level;
    case 'kaumErreicht':
      return HEAD.kaumErreicht(stats.arrived, stats.n);
    case 'keineDaten':
      return c.state.noTarget ? HEAD.noTarget : HEAD.nothingArrived;
  }
}

/** The four metrics of the head: Siege with target, Ausfälle, Tote, Truppenstufe with "erwartet N". */
export function headMetrics(c: CellInfo): MetricItem[] {
  const { stats, army, verdict } = c.cell;
  const has = hasData(c);
  return [
    { value: winText(c), label: WORD.wins, note: HEAD.targetWord(corridorWin(verdict.corridor)) },
    { value: has ? num(stats.downsAvg, 1) : HEAD.none, label: WORD.downs, note: METRIC.perBattle },
    { value: has && stats.deathsAvg !== undefined ? num(stats.deathsAvg, 1) : HEAD.none, label: WORD.deaths, note: METRIC.perBattle },
    { value: has ? num(army.levelAvg, 1) : HEAD.none, label: WORD.squadLevel, note: METRIC.expected(army.expectedLevel) },
  ];
}

// ---------------------------------------------------------------------------------------------------------------------------------
// Losses
// ---------------------------------------------------------------------------------------------------------------------------------

/** Who is named for a `defeatReason` of the engine: the avatar is the main figure, other ids are units of the mission, `timeout`/`turns` the clock. */
export type LossKind = { kind: 'main' } | { kind: 'unit'; name: string } | { kind: 'timeout' } | { kind: 'company' } | { kind: 'other' };

export function lossKind(outcome: string, reason: string | undefined): LossKind {
  if (outcome === 'timeout' || reason === 'turns' || reason === 'timeout') return { kind: 'timeout' };
  if (reason === 'company') return { kind: 'company' };
  if (!reason || reason === 'defeat') return { kind: 'other' };
  const id = reason.replace(/^unit_dies:/, '');
  return id === MAIN_FIGURE_ID ? { kind: 'main' } : { kind: 'unit', name: upperFirst(id) };
}

const lossKey = (k: LossKind): string => (k.kind === 'unit' ? `unit:${k.name}` : k.kind);

export interface LostRun {
  run: number;
  seed: number;
  round: number;
  downs: number;
  loss: LossKind;
  timeout: boolean;
}

/** The lost battles of the cell, from its real runs (defeat and timeout, not the runs that never arrived). */
export function lostRuns(cell: CellResult): LostRun[] {
  return cell.runs
    .filter((r) => r.outcome === 'defeat' || r.outcome === 'timeout')
    .map((r) => ({ run: r.run + 1, seed: r.seed, round: r.turns, downs: r.downs, loss: lossKind(r.outcome, r.defeatReason), timeout: r.outcome === 'timeout' }));
}

/** "14 von 40 Kämpfen verloren, 9 Mal fiel die Hauptfigur." */
export function lossLine(cell: CellResult): string {
  const runs = cell.runs;
  const notArrived = runs.filter((r) => r.outcome === 'notArrived').length;
  const lost = lostRuns(cell);
  const arrived = runs.length ? runs.length - notArrived : cell.stats.arrived;
  const tail = notArrived ? ` ${upperFirst(LOSS.notArrived(notArrived))}.` : '';
  if (!lost.length) return `${LOSS.none(arrived)}${tail}`;
  const groups = new Map<string, { kind: LossKind; n: number }>();
  for (const l of lost) {
    const k = lossKey(l.loss);
    const g = groups.get(k);
    if (g) g.n += 1;
    else groups.set(k, { kind: l.loss, n: 1 });
  }
  const phrase = (g: { kind: LossKind; n: number }): string | undefined => {
    const who = g.kind.kind === 'main' ? URSACHE.mainFigure : g.kind.kind === 'unit' ? g.kind.name : undefined;
    if (who) return g.n === lost.length ? LOSS.every(who) : LOSS.fell(g.n, who);
    if (g.kind.kind === 'timeout') return LOSS.timeout(g.n);
    if (g.kind.kind === 'company') return LOSS.company(g.n);
    return undefined;
  };
  const reasons = [...groups.values()]
    .sort((a, b) => b.n - a.n)
    .map(phrase)
    .filter((p): p is string => !!p)
    .slice(0, 2);
  return `${[LOSS.lost(lost.length, arrived), ...reasons].join(', ')}.${tail}`;
}

export const reasonText = (k: LossKind): string =>
  k.kind === 'main' ? REASON.mainFigure : k.kind === 'unit' ? REASON.fell(k.name) : k.kind === 'timeout' ? REASON.timeout : k.kind === 'company' ? REASON.company : REASON.defeat;

export interface BattleRow {
  key: number;
  seed: number;
  title: string;
  subtitle: string;
}

/** The rows of the lost-battles list: "Lauf 9, verloren in Runde 8" and why. */
export function battleRows(cell: CellResult): BattleRow[] {
  return lostRuns(cell).map((l) => ({
    key: l.run,
    seed: l.seed,
    title: l.timeout ? BATTLE.timeoutIn(l.run, l.round) : BATTLE.lostIn(l.run, l.round),
    subtitle: `${reasonText(l.loss)} · ${plural(l.downs, 'Ausfall', WORD.downs)}`,
  }));
}

// ---------------------------------------------------------------------------------------------------------------------------------
// Inspector rows
// ---------------------------------------------------------------------------------------------------------------------------------

export interface CompareRow {
  /** difficulty id or player id */
  id: string;
  title: string;
  /** state word, or for player rows the downs */
  subtitle: string;
  win: string;
  info: CellInfo;
  current: boolean;
}

/** The other difficulties of the selected mission for the selected player ("Nachbarn"). */
export function neighbourRows(cells: CellInfo[], sel: Selection): CompareRow[] {
  return DIFFICULTY_ORDER.map((d) => cells.find((c) => c.mission === sel.mission && c.difficulty === d))
    .filter((c): c is CellInfo => !!c && c.difficulty !== sel.difficulty)
    .map((c) => ({ id: c.difficulty, title: DIFFICULTY_LABEL[c.difficulty], subtitle: STATE_WORD[c.state.key], win: winText(c), info: c, current: false }));
}

/** The selected cell for every player of the run ("Spielertypen"): glyph, win rate, Ausfälle. */
export function playerRows(exp: ExperimentResult, players: string[], sel: Selection, name: (id: string) => string): CompareRow[] {
  const rows: CompareRow[] = [];
  for (const p of players) {
    const info = matrixOf(exp, p).find((c) => c.mission === sel.mission && c.difficulty === sel.difficulty);
    if (!info) continue;
    rows.push({ id: p, title: name(p), subtitle: hasData(info) ? URSACHE.downsPerBattle(info.cell.stats.downsAvg) : STATE_WORD[info.state.key], win: winText(info), info, current: p === sel.player });
  }
  return rows;
}
