/** Paired comparison of a variant with its baseline for the A/B view: rows with both cells, sorted by effect, plus the summary sentence. Pure. */
import { diffExperiments, type CellDiff } from '../../../lab/balanceDiff';
import type { CellResult, ExperimentResult } from '../../../lab/balanceTypes';
import { cellStatus, type StatusKey } from '../status';

export interface PairRow {
  diff: CellDiff;
  a: CellResult;
  b: CellResult;
  statusA: StatusKey;
  statusB: StatusKey;
  uncertainA: boolean;
  uncertainB: boolean;
  /** the verdict word changed (e.g. zu schwer → im Ziel) */
  verdictChanged: boolean;
  /** the two win-rate intervals do not overlap: a clear effect, not noise */
  clear: boolean;
}

export interface Pairing {
  rows: PairRow[];
  onlyA: string[];
  onlyB: string[];
}

export function pairCells(a: ExperimentResult, b: ExperimentResult): Pairing {
  const d = diffExperiments(a, b);
  const byLabelA = new Map(a.cells.map((c) => [c.label, c]));
  const byLabelB = new Map(b.cells.map((c) => [c.label, c]));
  const rows: PairRow[] = [];
  for (const diff of d.rows) {
    const cb = byLabelB.get(diff.label);
    // diffExperiments pairs by label, or by spec key; the label of the A side is looked up by the label first
    const ca = byLabelA.get(diff.label) ?? a.cells.find((c) => c.specKey === cb?.specKey);
    if (!ca || !cb) continue;
    const csa = cellStatus(ca);
    const csb = cellStatus(cb);
    const sa = csa.key;
    const sb = csb.key;
    rows.push({ diff, a: ca, b: cb, statusA: sa, statusB: sb, uncertainA: csa.uncertain, uncertainB: csb.uncertain, verdictChanged: sa !== sb, clear: ca.stats.winCI[1] < cb.stats.winCI[0] || cb.stats.winCI[1] < ca.stats.winCI[0] });
  }
  rows.sort((x, y) => Math.abs(y.diff.winDelta) - Math.abs(x.diff.winDelta) || y.diff.gained + y.diff.lost - (x.diff.gained + x.diff.lost));
  return { rows, onlyA: d.onlyA, onlyB: d.onlyB };
}

const GOOD: StatusKey[] = ['ok'];

/** One or two sentences: how many cells moved, how many got into / out of the target corridor, the mean shift. */
export function pairSummary(p: Pairing): string {
  const n = p.rows.length;
  if (!n) return 'Keine Zelle von Basis und Variante lässt sich zuordnen.';
  const moved = p.rows.filter((r) => Math.abs(r.diff.winDelta) >= 0.005).length;
  const clear = p.rows.filter((r) => r.clear).length;
  const into = p.rows.filter((r) => !GOOD.includes(r.statusA) && GOOD.includes(r.statusB)).length;
  const outOf = p.rows.filter((r) => GOOD.includes(r.statusA) && !GOOD.includes(r.statusB)).length;
  const mean = p.rows.reduce((s, r) => s + r.diff.winDelta, 0) / n;
  const flips = p.rows.reduce((s, r) => s + r.diff.gained + r.diff.lost, 0);
  const sign = (x: number) => `${x >= 0 ? '+' : '−'}${Math.abs(Math.round(x * 100))} Prozentpunkte`;
  const parts = [`Die Variante ändert die Siegquote in ${moved} von ${n} Zellen (im Schnitt ${sign(mean)}), ${clear} davon eindeutig (die Intervalle überlappen nicht).`];
  parts.push(`${flips} Läufe sind mit denselben Zufallszahlen anders ausgegangen.`);
  if (into || outOf) parts.push(`${into} Zellen kommen in den Zielkorridor, ${outOf} verlassen ihn.`);
  return parts.join(' ');
}
