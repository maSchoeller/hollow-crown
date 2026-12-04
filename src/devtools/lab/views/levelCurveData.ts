/** "Stufen-Kurve": reading a level-sweep experiment (synthetic armies at the expected level + offset) as series, and the sentence about it. Pure. */
import type { Difficulty } from '../../../core';
import type { CellResult, ExperimentResult } from '../../../lab/balanceTypes';
import { cellStatus, type StatusKey } from '../status';
import { num } from '../format';
import { T } from '../text';

export interface SweepPoint {
  /** the asked army level relative to the mission's expected level (of the first merged point) */
  offset: number;
  /** where the point sits: the asked level (expected + offset), or the army's real average level when the army was clamped */
  level: number;
  expected: number;
  /** the army could not be built as asked (`level:belowUnit` / `level:aboveCap`): `level` is the real average level */
  clamped: boolean;
  /** offsets of all asked levels this point stands for (clamped points with the same real army are merged into one) */
  offsets: number[];
  cell: CellResult;
  status: StatusKey;
  /** status word with doubt and reason ("vermutlich zu schwer (viele Niedergestreckte)") */
  phrase: string;
}

export interface SweepSeries {
  difficulty: Difficulty;
  /** '' = plain synthetic army, else gear / promotion / override label */
  variant: string;
  points: SweepPoint[];
}

/** Variant label of a synthetic cell: forge levels, promotion, override set. Empty for the plain army. */
export function variantOf(c: CellResult): string {
  const a = c.spec.army;
  const parts: string[] = [];
  if (a.kind === 'synthetic') {
    if (a.gear?.weaponUpgrade) parts.push(`Waffe +${a.gear.weaponUpgrade}`);
    if (a.gear?.armorUpgrade) parts.push(`Rüstung +${a.gear.armorUpgrade}`);
    if (a.promote) parts.push(`befördert (${a.promote})`);
    if (a.patch?.length) parts.push(a.label ?? 'angepasst');
  }
  if (c.axes.overrides) parts.push(c.axes.overrides);
  return parts.join(', ');
}

const isClamped = (c: CellResult): boolean => c.verdict.flags.includes('level:belowUnit') || c.verdict.flags.includes('level:aboveCap');
const round2 = (x: number): number => Math.round(x * 100) / 100;
/** 2 → "2", 1.5 → "1,5" */
export const levelText = (l: number): string => (Number.isInteger(l) ? String(l) : num(l, 1));

/**
 * The synthetic cells of `node`, grouped to series by difficulty and variant, points sorted by level. A clamped army (the asked level could
 * not be built) is placed at its real average level; clamped points with the same real army are one point, never several fake levels.
 */
export function sweepSeries(exp: ExperimentResult, node: string): SweepSeries[] {
  const map = new Map<string, SweepSeries>();
  for (const c of exp.cells) {
    const a = c.spec.army;
    if (c.axes.node !== node || a.kind !== 'synthetic') continue;
    const expected = c.army.expectedLevel;
    const asked = typeof a.level === 'number' ? a.level : expected + a.level.expectedOffset;
    const clamped = isClamped(c);
    const level = clamped ? round2(c.army.levelAvg) : asked;
    const variant = variantOf(c);
    const key = `${c.axes.difficulty}|${variant}`;
    let s = map.get(key);
    if (!s) map.set(key, (s = { difficulty: c.axes.difficulty, variant, points: [] }));
    const st = cellStatus(c);
    s.points.push({ offset: asked - expected, level, expected, clamped, offsets: [asked - expected], cell: c, status: st.key, phrase: st.phrase });
  }
  const list = [...map.values()];
  for (const s of list) {
    s.points.sort((x, y) => x.level - y.level || x.offset - y.offset);
    const merged: SweepPoint[] = [];
    for (const p of s.points) {
      const prev = merged[merged.length - 1];
      if (prev && prev.level === p.level) {
        if (prev.clamped && p.clamped) prev.offsets.push(...p.offsets);
        else if (!prev.clamped && p.clamped) continue; // the real army equals an asked level: that point already shows it
        else if (prev.clamped && !p.clamped) merged[merged.length - 1] = p;
        else merged.push(p);
        continue;
      }
      merged.push(p);
    }
    s.points = merged;
  }
  return list;
}

export interface LevelRow {
  level: number;
  clamped: boolean;
  offsets: number[];
}

/** The distinct x positions over all series (chart ticks and table rows), ascending. */
export function levelRows(series: SweepSeries[]): LevelRow[] {
  const rows = new Map<number, LevelRow>();
  for (const s of series)
    for (const p of s.points) {
      const r = rows.get(p.level);
      if (!r) rows.set(p.level, { level: p.level, clamped: p.clamped, offsets: [...p.offsets] });
      else for (const o of p.offsets) if (!r.offsets.includes(o)) r.offsets.push(o);
    }
  return [...rows.values()].sort((x, y) => x.level - y.level);
}

/** Tick / row label of a level row: "Stufe 1,5 (begrenzt)" or "Stufe 3". */
export const levelRowLabel = (r: LevelRow): string => `Stufe ${levelText(r.level)}${r.clamped ? ' (begrenzt)' : ''}`;
/** "E−2 / E−1" for a merged clamped row, "E+1" otherwise */
export const levelRowSub = (r: LevelRow): string => [...r.offsets].sort((a, b) => a - b).map(offsetLabel).join(' / ');

export const offsetLabel = (o: number): string => (o === 0 ? 'E' : o > 0 ? `E+${o}` : `E−${-o}`);

/**
 * The sentence of the view: from which army level the difficulty is in the corridor, from which it is too easy.
 * `series` = the plain series of one difficulty. Clamped points (not the asked level) never count; every too hard / too easy says
 * what decided it and whether the interval makes it a guess.
 */
export function levelSentence(series: SweepSeries | undefined, difficulty: Difficulty, expected: number): string {
  const name = T.difficulty[difficulty];
  const all = series?.points.filter((p) => p.cell.stats.arrived > 0) ?? [];
  if (!all.length) return `${name}: keine Daten (kein Lauf hat die Mission erreicht).`;
  const clampedPts = all.filter((p) => p.clamped);
  const pts = all.filter((p) => !p.clamped);
  const note = clampedPts.length
    ? ` Nach unten oder oben begrenzt (nicht als Messpunkt gezählt): ${clampedPts.map((p) => `tatsächlich Stufe ${levelText(p.level)}`).join(', ')}.`
    : '';
  if (!pts.length) return `${name}: alle getesteten Stufen sind begrenzt, es gibt keinen Messpunkt auf der gewünschten Stufe.${note}`;
  const inTarget = (p: SweepPoint) => p.status === 'ok' || p.status === 'unsure';
  const firstOk = pts.find(inTarget);
  const firstEasy = pts.find((p) => p.status === 'tooEasy');
  const last = pts[pts.length - 1]!;
  const first = pts[0]!;
  const exp = `erwartet: ${levelText(expected)}`;
  const L = levelText;
  if (!firstOk && !firstEasy) return `${name} ist bis Armee-Stufe ${L(last.level)} nicht im Ziel (${last.phrase}; ${exp}). Selbst bei ${L(last.level)} gewinnt die Armee nur ${Math.round(last.cell.stats.winRate * 100)} %.${note}`;
  if (!firstOk && firstEasy) return `${name} ist ab Armee-Stufe ${L(firstEasy.level)} ${firstEasy.phrase} (${exp}); darunter liegt nichts im Ziel.${note}`;
  const atExpected = pts.find((p) => p.offset === 0);
  let text = `${name} ist ab Armee-Stufe ${L(firstOk!.level)} im Ziel${firstOk!.status === 'unsure' ? ' (unsicher)' : ''} (${exp})${firstOk === first && !clampedPts.length ? ', das ist die niedrigste getestete Stufe' : ''}.`;
  if (firstEasy) text += ` Ab Stufe ${L(firstEasy.level)}: ${firstEasy.phrase}.`;
  const dips = pts.filter((p) => p.level > firstOk!.level && p.status === 'tooHard');
  if (dips.length) text += ` Bei Stufe ${dips.map((p) => L(p.level)).join(', ')} fällt es wieder unter den Korridor (Streuung oder Stufensprung).`;
  if (atExpected) text += ` Bei der erwarteten Stufe: ${atExpected.status === 'unsure' ? 'im Ziel, aber unsicher' : atExpected.status === 'ok' ? 'im Ziel' : atExpected.phrase}.`;
  return text + note;
}

/** Note when the asked level could not be built: a unit is already above it, or the act's level cap clamped it. */
export function clampNote(c: CellResult): string | undefined {
  if (c.verdict.flags.includes('level:belowUnit')) return 'nach unten begrenzt: Figuren haben schon mehr als diese Stufe';
  if (c.verdict.flags.includes('level:aboveCap')) return 'nach oben begrenzt: Stufengrenze des Akts';
  return undefined;
}
