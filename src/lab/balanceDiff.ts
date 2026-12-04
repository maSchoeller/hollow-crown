/**
 * Balancing lab: paired comparison of two experiment results. Cells are paired by label, else by `specKey`; runs are paired by seed
 * (every cell of an experiment sees the same seeds), so a flipped outcome is a real effect of the change, not luck of the draw.
 */
import type { CellResult, ExperimentResult, VerdictStatus } from './balanceTypes';

export interface CellDiff {
  label: string;
  winA: number;
  winB: number;
  /** winB − winA */
  winDelta: number;
  /** runs (arrived in both) won in B but not in A / won in A but not in B */
  gained: number;
  lost: number;
  /** runs arrived in both, the base of `gained`/`lost` */
  paired: number;
  downsA: number;
  downsB: number;
  turnsP50A: number | null;
  turnsP50B: number | null;
  lordDownA: number;
  lordDownB: number;
  lastStandA: number;
  lastStandB: number;
  statusA: VerdictStatus;
  statusB: VerdictStatus;
}

const won = (r: { outcome: string }) => r.outcome === 'victory';

export function diffCell(a: CellResult, b: CellResult): CellDiff {
  const bySeed = new Map(b.runs.map((r) => [r.seed, r]));
  let gained = 0;
  let lost = 0;
  let paired = 0;
  for (const ra of a.runs) {
    const rb = bySeed.get(ra.seed);
    if (!rb || ra.outcome === 'notArrived' || rb.outcome === 'notArrived') continue;
    paired++;
    if (won(rb) && !won(ra)) gained++;
    if (won(ra) && !won(rb)) lost++;
  }
  return {
    label: b.label,
    winA: a.stats.winRate,
    winB: b.stats.winRate,
    winDelta: b.stats.winRate - a.stats.winRate,
    gained,
    lost,
    paired,
    downsA: a.stats.downsAvg,
    downsB: b.stats.downsAvg,
    turnsP50A: a.stats.turns.p50,
    turnsP50B: b.stats.turns.p50,
    lordDownA: a.stats.lordDownRate,
    lordDownB: b.stats.lordDownRate,
    lastStandA: a.stats.lastStandRate ?? 0,
    lastStandB: b.stats.lastStandRate ?? 0,
    statusA: a.verdict.status,
    statusB: b.verdict.status,
  };
}

/** Pairs the cells of two experiments (label first, then specKey; each cell is used once) and compares each pair. Unpaired cells are listed in `onlyA` / `onlyB`. */
export function diffExperiments(a: ExperimentResult, b: ExperimentResult): { rows: CellDiff[]; onlyA: string[]; onlyB: string[] } {
  const unusedA = new Map(a.cells.map((c) => [c.label, c]));
  const bySpec = new Map<string, CellResult[]>();
  for (const c of a.cells) bySpec.set(c.specKey, [...(bySpec.get(c.specKey) ?? []), c]);
  const rows: CellDiff[] = [];
  const onlyB: string[] = [];
  const used = new Set<CellResult>();
  for (const cb of b.cells) {
    let ca = unusedA.get(cb.label);
    if (!ca || used.has(ca)) ca = (bySpec.get(cb.specKey) ?? []).find((x) => !used.has(x));
    if (!ca) {
      onlyB.push(cb.label);
      continue;
    }
    used.add(ca);
    rows.push(diffCell(ca, cb));
  }
  return { rows, onlyA: a.cells.filter((c) => !used.has(c)).map((c) => c.label), onlyB };
}
