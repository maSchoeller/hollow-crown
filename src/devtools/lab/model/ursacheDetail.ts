/** Level 3 of the Ursache view as pure functions: rounds, side objectives, army against enemy, all runs, all numbers, the "who falls" sentences. */
import type { WhyAggregate } from '../../../lab/whyAggregate';
import type { CellResult } from '../../../lab/balanceTypes';
import { corridorDowns, corridorWin, num, pct } from '../format';
import { ARMY, BATTLE, FLAG_SENTENCE, NUMBERS, ROUNDS, SIDE, WHY } from '../strings/ursache';

// ---------------------------------------------------------------------------------------------------------------------------------
// Runden
// ---------------------------------------------------------------------------------------------------------------------------------

export function roundsSentence(cell: CellResult): string {
  const { p10, p50, p90 } = cell.stats.turns;
  if (p50 === null || p10 === null || p90 === null) return ROUNDS.none;
  return p10 === p90 ? ROUNDS.same(p50) : ROUNDS.typical(p10, p50, p90);
}

/** The middle round of the won battles, for the closed row's summary. */
export const roundsMiddle = (cell: CellResult): number | undefined => cell.stats.turns.p50 ?? undefined;

// ---------------------------------------------------------------------------------------------------------------------------------
// Nebenziele
// ---------------------------------------------------------------------------------------------------------------------------------

export const sideName = (id: string): string => SIDE.names[id] ?? SIDE.fallback(id);

export interface SideRow {
  id: string;
  label: string;
  share: number;
  value: string;
  /** the "versucht ... aufgegeben" sentence, when the run recorded it */
  note?: string;
}

export function sideRows(cell: CellResult): SideRow[] {
  const s = cell.stats;
  return Object.entries(s.side).map(([id, share]) => {
    const tried = s.sideTried?.[id];
    const gaveUp = s.sideGaveUp?.[id];
    return { id, label: sideName(id), share, value: pct(share), ...(tried !== undefined ? { note: SIDE.tried(sideName(id), pct(share), pct(gaveUp ?? 0)) } : {}) };
  });
}

// ---------------------------------------------------------------------------------------------------------------------------------
// Armee und Gegner
// ---------------------------------------------------------------------------------------------------------------------------------

export interface ArmyRow {
  label: string;
  army: string;
  enemy: string;
}

export function armyRows(cell: CellResult): ArmyRow[] {
  const { army, enemy } = cell;
  const re = enemy.reinforcements;
  return [
    { label: ARMY.unitsRow, army: ARMY.deployed(army.deployedAvg), enemy: ARMY.enemyCount(enemy.count, re.count) },
    { label: ARMY.levelRow, army: ARMY.level(army.levelAvg, army.expectedLevel), enemy: num(enemy.levelAvg, 1) },
    { label: ARMY.powerRow, army: String(Math.round(army.powerAvg)), enemy: ARMY.enemyPower(enemy.power, re.count, re.power) },
  ];
}

// ---------------------------------------------------------------------------------------------------------------------------------
// Alle Läufe
// ---------------------------------------------------------------------------------------------------------------------------------

export interface RunRowView {
  run: number;
  seed: number;
  result: string;
  lost: boolean;
  /** undefined for runs that never arrived: nothing to watch */
  rounds: string;
  downs: string;
  canOpen: boolean;
}

const OUTCOME: Record<string, string> = { victory: BATTLE.won, defeat: BATTLE.lost, timeout: BATTLE.timeout, notArrived: BATTLE.notArrived };

export function runRows(cell: CellResult): RunRowView[] {
  return cell.runs.map((r) => {
    const arrived = r.outcome !== 'notArrived';
    return { run: r.run + 1, seed: r.seed, result: OUTCOME[r.outcome] ?? r.outcome, lost: r.outcome === 'defeat' || r.outcome === 'timeout', rounds: arrived ? String(r.turns) : '–', downs: arrived ? String(r.downs) : '–', canOpen: arrived };
  });
}

// ---------------------------------------------------------------------------------------------------------------------------------
// Alle Zahlen
// ---------------------------------------------------------------------------------------------------------------------------------

export interface NumberRow {
  label: string;
  value: string;
}

/** The facts of a cell as label/value pairs; the interval reads "sicher zwischen 79 und 98 %". */
export function numberRows(cell: CellResult, lordDownMax: number): NumberRow[] {
  const { stats, verdict } = cell;
  const has = stats.arrived > 0;
  const wins = Math.round(stats.winRate * stats.arrived);
  const rows: NumberRow[] = [{ label: NUMBERS.wins, value: has ? NUMBERS.winsValue(wins, stats.arrived, pct(stats.winRate)) : '–' }];
  if (has) rows.push({ label: NUMBERS.interval, value: NUMBERS.intervalValue(stats.winCI[0], stats.winCI[1]) });
  rows.push({ label: NUMBERS.target, value: corridorWin(verdict.corridor) });
  if (has) {
    rows.push({ label: NUMBERS.downs, value: NUMBERS.downsValue(stats.downsAvg, verdict.corridor.downsChecked && (verdict.corridor.downsMin !== undefined || verdict.corridor.downsMax !== undefined) ? corridorDowns(verdict.corridor) : undefined) });
    if (stats.deathsAvg !== undefined) rows.push({ label: NUMBERS.deaths, value: NUMBERS.deathsValue(stats.deathsAvg) });
    rows.push({ label: NUMBERS.mainFigureDown, value: NUMBERS.mainFigureDownValue(stats.lordDownSurvivedRate, lordDownMax) });
    if (stats.lastStandRate !== undefined) rows.push({ label: NUMBERS.lastStand, value: NUMBERS.lastStandValue(stats.lastStandRate) });
    const { p10, p50, p90 } = stats.turns;
    if (p10 !== null && p50 !== null && p90 !== null) rows.push({ label: NUMBERS.rounds, value: NUMBERS.roundsValue(p10, p50, p90) });
    rows.push({ label: NUMBERS.timeouts, value: NUMBERS.timeoutsValue(stats.timeoutRate) });
  }
  rows.push({ label: NUMBERS.arrived, value: NUMBERS.arrivedValue(stats.arrived, stats.n) });
  return rows;
}

/** The verdict's flags as sentences; flags the lab has no sentence for are left out (no raw keys on screen). */
export const flagSentences = (flags: string[]): string[] => flags.map((f) => FLAG_SENTENCE[f]).filter((s): s is string => !!s);

// ---------------------------------------------------------------------------------------------------------------------------------
// Wer fällt und wann
// ---------------------------------------------------------------------------------------------------------------------------------

/** The reading of the lost battles in a few sentences, from the aggregate. */
export function whyLines(a: WhyAggregate): string[] {
  if (!a.losses) return [WHY.noLosses];
  const lines: string[] = [];
  const who = a.whoFell[0];
  if (who) lines.push(WHY.who(who.key, who.n, a.losses));
  const round = [...a.byRound].sort((x, y) => y.n - x.n)[0];
  if (round) lines.push(WHY.round(round.key));
  const foes = a.byFoeClass.filter((c) => c.key !== '–');
  const foe = foes[0];
  if (foe) lines.push(WHY.foe(foe.key, foe.n, a.losses, foe.n * 2 > a.losses));
  lines.push(WHY.foesLeft(a.foesAtLossAvg));
  return lines;
}

/** Rounds of the falls as a distribution for the bar chart. */
export const fallsByRound = (a: WhyAggregate): Record<string, number> => Object.fromEntries(a.byRound.map((r) => [r.key, r.n]));

/** The units below half of the squad's average damage: the weak links. */
export const isWeak = (dealt: number, mean: number): boolean => dealt < mean / 2;

export const lostCount = (cell: CellResult): number => cell.runs.filter((r) => r.outcome === 'defeat' || r.outcome === 'timeout').length;
