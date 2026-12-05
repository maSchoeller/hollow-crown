/** The reason of one cell in a sentence or two (inspector), and its four metrics. Pure; the words are in `strings/lage.ts`. */
import { corridorWin, num, pct } from '../format';
import { LAGE, REASON } from '../strings/lage';
import { DIFFICULTY_LABEL, WORD } from '../strings/shared';
import type { MetricItem } from '../ui/Metric';
import type { CellInfo } from './cells';

/** "85–100 %", "ab 85 %", "bis 60 %"; undefined when the cell has no target. */
export function bandText(info: CellInfo): string | undefined {
  const { winMin, winMax } = info.cell.verdict.corridor;
  return winMin === undefined && winMax === undefined ? undefined : corridorWin({ ...(winMin !== undefined ? { winMin } : {}), ...(winMax !== undefined ? { winMax } : {}) });
}

export function reasonSentence(info: CellInfo): string {
  const { stats, verdict, army } = info.cell;
  const win = pct(stats.winRate);
  const band = bandText(info) ?? '';
  const flags = verdict.flags;
  const level = flags.includes('level:high') ? REASON.levelHigh(num(army.levelAvg), num(army.expectedLevel, 0)) : flags.includes('level:low') ? REASON.levelLow(num(army.levelAvg), num(army.expectedLevel, 0)) : '';
  switch (info.state.key) {
    case 'passt':
      return info.attrition ? REASON.passtBleeds(win, num(stats.downsAvg)) : REASON.passt(win, band);
    case 'zuLeicht':
      return `${REASON.tooEasy(win, band)}${level}${flags.includes('downs:high') ? REASON.downsHigh(num(stats.downsAvg)) : ''}.`;
    case 'zuSchwer':
      return `${REASON.tooHard(win, band)}${level}.`;
    case 'unsicher':
      return info.state.lean === 'easy' ? REASON.unsureEasy(win, band) : REASON.unsureHard(win, band);
    case 'kaumErreicht':
      return REASON.hardlyReached(stats.arrived, stats.n);
    case 'keineDaten':
      return info.state.noTarget ? REASON.noTarget(DIFFICULTY_LABEL[info.difficulty]) : REASON.noneArrived;
  }
}

/** The four numbers of level two: Siege (with the target), Ausfälle, Tote, Runden. A missing value is a dash, never a zero. */
export function cellMetrics(info: CellInfo): MetricItem[] {
  const { stats } = info.cell;
  const band = bandText(info);
  const nothing = stats.arrived <= 0;
  const dash = LAGE.noRate;
  return [
    { value: nothing ? dash : pct(stats.winRate), label: WORD.wins, ...(band ? { note: LAGE.targetWord(band) } : {}) },
    { value: nothing ? dash : num(stats.downsAvg), label: WORD.downs, note: LAGE.perBattle },
    { value: nothing || stats.deathsAvg === undefined ? dash : num(stats.deathsAvg), label: WORD.deaths, note: LAGE.perBattle },
    { value: nothing || stats.turns.p50 === null ? dash : String(stats.turns.p50), label: WORD.rounds },
  ];
}
