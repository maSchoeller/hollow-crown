/**
 * The findings of the Lage view: what is worth a look, ranked, at most `MAX_FINDINGS`. Pure; the sentences are made from the
 * structured result in `strings/lage.ts`.
 */
import type { Difficulty } from '../../../core';
import { DIFFICULTY_ORDER } from './answer';
import type { CellInfo } from './cells';
import { ATTRITION_CAMPAIGN_MIN_CELLS, GROUP_MIN_CELLS, MAX_FINDINGS, SEVERITY, SEVERITY_GROUP_BONUS, SEVERITY_SPREAD } from './constants';
import type { Lean, StateKey } from './state';

export type FindingKind = 'offTarget' | 'attrition' | 'uncertain' | 'hardlyReached' | 'stale';

export interface CellRef {
  mission: string;
  difficulty: Difficulty;
}

/** What the glyph of a finding row shows. */
export interface FindingGlyph {
  state: StateKey;
  lean?: Lean;
  attrition?: boolean;
}

/** The one number of a row; `unit` says what it counts, the strings module words it. */
export interface FindingValue {
  amount: number;
  unit: 'winRate' | 'cells' | 'days';
}

export interface Finding {
  kind: FindingKind;
  severity: number;
  glyph: FindingGlyph;
  /** offTarget only: set when the row stands for a group (more than three cells of one difficulty and direction) */
  group?: { difficulty: Difficulty; direction: Lean; count: number };
  /** the affected cells, worst first; `cells[0]` is what a click opens. Empty for `stale` (opens Läufe). */
  cells: CellRef[];
  value: FindingValue;
}

export interface FindingsInput {
  /** the cells of the reference player */
  cells: CellInfo[];
  stale: boolean;
  /** age of the run in days, shown for a stale run */
  ageDays?: number;
}

const ref = (c: CellInfo): CellRef => ({ mission: c.mission, difficulty: c.difficulty });
const byGap = (a: CellInfo, b: CellInfo): number => b.gap - a.gap;

export function buildFindings({ cells, stale, ageDays }: FindingsInput): Finding[] {
  const out: Finding[] = [];

  // cells off target: grouped per difficulty and direction when more than three, else one row each
  const off = cells.filter((c) => c.state.key === 'zuSchwer' || c.state.key === 'zuLeicht');
  for (const d of DIFFICULTY_ORDER) {
    for (const lean of ['hard', 'easy'] as const) {
      const key: StateKey = lean === 'hard' ? 'zuSchwer' : 'zuLeicht';
      const sev = lean === 'hard' ? SEVERITY.tooHard : SEVERITY.tooEasy;
      const mine = off.filter((c) => c.difficulty === d && c.state.key === key).sort(byGap);
      if (mine.length >= GROUP_MIN_CELLS) {
        out.push({ kind: 'offTarget', severity: sev + SEVERITY_GROUP_BONUS, glyph: { state: key, lean }, group: { difficulty: d, direction: lean, count: mine.length }, cells: mine.map(ref), value: { amount: mine.length, unit: 'cells' } });
      } else {
        for (const c of mine) out.push({ kind: 'offTarget', severity: sev + Math.min(c.gap, 1) * SEVERITY_SPREAD, glyph: { state: key, lean }, cells: [ref(c)], value: { amount: c.cell.stats.winRate, unit: 'winRate' } });
      }
    }
  }

  const heavy = cells.filter((c) => c.attrition).sort((a, b) => (b.cell.stats.deathsAvg ?? 0) - (a.cell.stats.deathsAvg ?? 0) || b.cell.stats.downsAvg - a.cell.stats.downsAvg);
  const attrition: Finding | undefined = heavy.length ? { kind: 'attrition', severity: SEVERITY.attrition, glyph: { state: 'passt', attrition: true }, cells: heavy.map(ref), value: { amount: heavy.length, unit: 'cells' } } : undefined;
  if (attrition && heavy.length >= ATTRITION_CAMPAIGN_MIN_CELLS) out.push(attrition);

  const unsure = cells.filter((c) => c.state.key === 'unsicher').sort(byGap);
  if (unsure.length) out.push({ kind: 'uncertain', severity: SEVERITY.uncertain, glyph: { state: 'unsicher', ...(unsure.every((c) => c.state.lean === unsure[0]!.state.lean) && unsure[0]!.state.lean ? { lean: unsure[0]!.state.lean } : {}) }, cells: unsure.map(ref), value: { amount: unsure.length, unit: 'cells' } });

  const few = cells.filter((c) => c.state.key === 'kaumErreicht');
  if (few.length) out.push({ kind: 'hardlyReached', severity: SEVERITY.hardlyReached, glyph: { state: 'kaumErreicht' }, cells: few.map(ref), value: { amount: few.length, unit: 'cells' } });

  if (stale) out.push({ kind: 'stale', severity: SEVERITY.stale, glyph: { state: 'keineDaten' }, cells: [], value: { amount: Math.max(0, Math.round(ageDays ?? 0)), unit: 'days' } });

  // a free slot shows attrition from the first marked cell on
  if (attrition && !out.includes(attrition) && out.length < MAX_FINDINGS) out.push(attrition);

  return out.sort((a, b) => b.severity - a.severity).slice(0, MAX_FINDINGS);
}
