/** "Stufen-Kurve": reading a level-sweep experiment (synthetic armies at the expected level + offset) as series, and the sentence about it. Pure. */
import type { Difficulty } from '../../../core';
import type { CellResult, ExperimentResult } from '../../../lab/balanceTypes';
import { cellStatus, type StatusKey } from '../status';
import { T } from '../text';

export interface SweepPoint {
  /** army level relative to the mission's expected level */
  offset: number;
  /** absolute army level asked for (expected + offset) */
  level: number;
  expected: number;
  cell: CellResult;
  status: StatusKey;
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

/** The synthetic cells of `node`, grouped to series by difficulty and variant, points sorted by level. */
export function sweepSeries(exp: ExperimentResult, node: string): SweepSeries[] {
  const map = new Map<string, SweepSeries>();
  for (const c of exp.cells) {
    const a = c.spec.army;
    if (c.axes.node !== node || a.kind !== 'synthetic') continue;
    const expected = c.army.expectedLevel;
    const level = typeof a.level === 'number' ? a.level : expected + a.level.expectedOffset;
    const variant = variantOf(c);
    const key = `${c.axes.difficulty}|${variant}`;
    let s = map.get(key);
    if (!s) map.set(key, (s = { difficulty: c.axes.difficulty, variant, points: [] }));
    s.points.push({ offset: level - expected, level, expected, cell: c, status: cellStatus(c).key });
  }
  const list = [...map.values()];
  for (const s of list) s.points.sort((x, y) => x.level - y.level);
  return list;
}

export const offsetLabel = (o: number): string => (o === 0 ? 'E' : o > 0 ? `E+${o}` : `E−${-o}`);

/**
 * The sentence of the view: from which army level the difficulty is in the corridor, from which it is too easy.
 * `series` = the plain series of one difficulty. All numbers come from the points.
 */
export function levelSentence(series: SweepSeries | undefined, difficulty: Difficulty, expected: number): string {
  const name = T.difficulty[difficulty];
  const pts = series?.points.filter((p) => p.cell.stats.arrived > 0) ?? [];
  if (!pts.length) return `${name}: keine Daten (kein Lauf hat die Mission erreicht).`;
  const inTarget = (p: SweepPoint) => p.status === 'ok' || p.status === 'unsure';
  const firstOk = pts.find(inTarget);
  const firstEasy = pts.find((p) => p.status === 'tooEasy');
  const last = pts[pts.length - 1]!;
  const first = pts[0]!;
  const exp = `erwartet: ${expected}`;
  if (!firstOk && !firstEasy) return `${name} ist bis Armee-Stufe ${last.level} nicht im Ziel (zu schwer; ${exp}). Selbst bei ${last.level} gewinnt die Armee nur ${Math.round(last.cell.stats.winRate * 100)} %.`;
  if (!firstOk && firstEasy) return `${name} ist ab Armee-Stufe ${firstEasy.level} zu leicht (${exp}); darunter liegt nichts im Ziel.`;
  const atExpected = pts.find((p) => p.offset === 0);
  let text = `${name} ist ab Armee-Stufe ${firstOk!.level} im Ziel (${exp})${firstOk === first ? ', das ist die niedrigste getestete Stufe' : ''}.`;
  if (firstEasy) text += ` Ab Stufe ${firstEasy.level} ist es zu leicht.`;
  const dips = pts.filter((p) => p.level > firstOk!.level && p.status === 'tooHard');
  if (dips.length) text += ` Bei Stufe ${dips.map((p) => p.level).join(', ')} fällt es wieder unter den Korridor (Streuung oder Stufensprung).`;
  if (atExpected) text += ` Bei der erwarteten Stufe: ${atExpected.status === 'tooHard' ? 'zu schwer' : atExpected.status === 'tooEasy' ? 'zu leicht' : atExpected.status === 'unsure' ? 'im Ziel, aber unsicher' : 'im Ziel'}.`;
  return text;
}

/** Note when the asked level could not be built: a unit is already above it, or the act's level cap clamped it. */
export function clampNote(c: CellResult): string | undefined {
  if (c.verdict.flags.includes('level:belowUnit')) return 'nach unten begrenzt: Figuren haben schon mehr als diese Stufe';
  if (c.verdict.flags.includes('level:aboveCap')) return 'nach oben begrenzt: Stufengrenze des Akts';
  return undefined;
}
