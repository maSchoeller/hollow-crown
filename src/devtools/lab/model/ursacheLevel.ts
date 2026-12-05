/**
 * The Stufen-Kurve of the Ursache view: reads a level-sweep experiment (synthetic squads) for one mission and difficulty, in the new
 * state words. Pure, and independent of the old views (the reading of the sweep is the old `sweepSeries`, trimmed to the plain squad).
 */
import type { Difficulty } from '../../../core';
import type { CellResult, ExperimentResult } from '../../../lab/balanceTypes';
import { num, pct } from '../format';
import { DIFFICULTY_LABEL, STATE_WORD } from '../strings/shared';
import { LEVEL } from '../strings/ursache';
import { cellState, type CellState } from './state';

/** The id of the measurement that holds the curve of a mission. */
export const sweepId = (mission: string): string => `level-sweep-${mission}`;

/** 2 -> "2", 1.5 -> "1,5" */
export const levelText = (l: number): string => (Number.isInteger(l) ? String(l) : num(l, 1));
/** "E", "E+1", "E−2": the asked level relative to the expected one */
export const offsetLabel = (o: number): string => (o === 0 ? 'E' : o > 0 ? `E+${o}` : `E−${-o}`);
const round2 = (x: number): number => Math.round(x * 100) / 100;

export interface LevelPoint {
  /** where the point sits (the asked level, or the real level when the squad was limited) */
  level: number;
  /** "E−1 / E−2" */
  sub: string;
  /** the squad could not be built as asked (a unit already has more, or the act's level cap): `level` is the real level */
  clamped: boolean;
  win: number;
  lo: number;
  hi: number;
  arrived: number;
  state: CellState;
  /** the asked offsets this point stands for */
  offsets: number[];
}

export interface LevelCurve {
  expected: number;
  points: LevelPoint[];
  corridor: { winMin?: number; winMax?: number };
  sentence: string;
}

const isClamped = (c: CellResult): boolean => c.verdict.flags.includes('level:belowUnit') || c.verdict.flags.includes('level:aboveCap');
const isPlain = (c: CellResult): boolean => {
  const a = c.spec.army;
  return a.kind === 'synthetic' && !a.gear?.weaponUpgrade && !a.gear?.armorUpgrade && !a.promote && !a.patch?.length && !c.axes.overrides;
};

interface Raw {
  cell: CellResult;
  level: number;
  offset: number;
  clamped: boolean;
}

/** The curve of one difficulty (the plain synthetic squad, no variants). undefined when the run has no such cell for this mission. */
export function levelCurve(exp: ExperimentResult, mission: string, difficulty: Difficulty): LevelCurve | undefined {
  const raws: Raw[] = [];
  for (const c of exp.cells) {
    const a = c.spec.army;
    if (c.axes.node !== mission || c.axes.difficulty !== difficulty || a.kind !== 'synthetic' || !isPlain(c)) continue;
    const expected = c.army.expectedLevel;
    const asked = typeof a.level === 'number' ? a.level : expected + a.level.expectedOffset;
    const clamped = isClamped(c);
    raws.push({ cell: c, level: clamped ? round2(c.army.levelAvg) : asked, offset: asked - expected, clamped });
  }
  if (!raws.length) return undefined;
  raws.sort((x, y) => x.level - y.level || x.offset - y.offset);
  // clamped points with the same real squad are one point, never several fake levels
  const merged: Array<Raw & { offsets: number[] }> = [];
  for (const r of raws) {
    const prev = merged[merged.length - 1];
    if (prev && prev.level === r.level) {
      if (prev.clamped && r.clamped) prev.offsets.push(r.offset);
      else if (!prev.clamped && r.clamped) continue;
      else if (prev.clamped && !r.clamped) merged[merged.length - 1] = { ...r, offsets: [r.offset] };
      else merged.push({ ...r, offsets: [r.offset] });
      continue;
    }
    merged.push({ ...r, offsets: [r.offset] });
  }
  const expected = raws[0]!.cell.army.expectedLevel;
  const points: LevelPoint[] = merged
    .filter((m) => m.cell.stats.arrived > 0)
    .map((m) => ({
      level: m.level,
      sub: [...m.offsets].sort((a, b) => a - b).map(offsetLabel).join(' / '),
      clamped: m.clamped,
      win: m.cell.stats.winRate,
      lo: m.cell.stats.winCI[0],
      hi: m.cell.stats.winCI[1],
      arrived: m.cell.stats.arrived,
      state: cellState(m.cell),
      offsets: m.offsets,
    }));
  const first = raws[0]!.cell.verdict.corridor;
  const corridor = { ...(first.winMin !== undefined ? { winMin: first.winMin } : {}), ...(first.winMax !== undefined ? { winMax: first.winMax } : {}) };
  return { expected, points, corridor, sentence: levelSentence(points, difficulty, expected) };
}

/** From which squad level the difficulty is in the target, from which it is too easy. Limited points never count as measuring points. */
export function levelSentence(all: LevelPoint[], difficulty: Difficulty, expected: number): string {
  const name = DIFFICULTY_LABEL[difficulty];
  const pts = all.filter((p) => !p.clamped);
  if (!pts.length) return LEVEL.noData(name);
  const L = levelText;
  const firstOk = pts.find((p) => p.state.key === 'passt');
  const firstEasy = pts.find((p) => p.state.key === 'zuLeicht');
  const last = pts[pts.length - 1]!;
  if (!firstOk && !firstEasy) return LEVEL.nothingInTarget(name, L(last.level), pct(last.win));
  if (!firstOk && firstEasy) return LEVEL.onlyEasy(name, L(firstEasy.level), STATE_WORD.zuLeicht);
  const ok = firstOk!;
  const parts = [LEVEL.fromLevel(name, L(ok.level), ok === pts[0] && pts.length === all.length)];
  if (firstEasy && firstEasy.level > ok.level) parts.push(LEVEL.tooEasyFrom(L(firstEasy.level)));
  const dips = pts.filter((p) => p.level > ok.level && p.state.key === 'zuSchwer');
  if (dips.length) parts.push(LEVEL.dips(dips.map((p) => L(p.level)).join(', ')));
  const atExpected = pts.find((p) => p.level === expected);
  if (atExpected) parts.push(LEVEL.atExpected(STATE_WORD[atExpected.state.key]));
  return parts.join(' ');
}

/** The range of levels the measurement runs, for the "not measured yet" text: the preset spans expected minus two to plus three. */
export const sweepRange = (expected: number): { from: number; to: number } => ({ from: Math.max(1, expected - 2), to: expected + 3 });
