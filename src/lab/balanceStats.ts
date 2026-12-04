/**
 * Balancing lab: statistics and the verdict of a cell. Pure; shared by the engine (tools/balance) and any reader of the JSON.
 * The verdict is the ONE place that decides whether a cell is inside the design corridor.
 */
import type { Balance, Difficulty } from '../core';
import type { CellStats, CellVerdict, RunRow, TurnStats } from './balanceTypes';

/** Nearest-rank percentile of sorted values (p 0.5 is the old median `sorted[floor(n/2)]`). */
export function percentile(sorted: number[], p: number): number | null {
  return sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))]! : null;
}

export function turnStats(turns: number[]): TurnStats {
  const sorted = [...turns].sort((a, b) => a - b);
  const dist: Record<string, number> = {};
  for (const t of sorted) dist[t] = (dist[t] ?? 0) + 1;
  return { p10: percentile(sorted, 0.1), p50: percentile(sorted, 0.5), p90: percentile(sorted, 0.9), dist };
}

/** Wilson score interval of `wins` in `n` trials (z = 1.96 → 95 %). n = 0 gives [0, 1]. */
export function wilson(wins: number, n: number, z = 1.96): [number, number] {
  if (n <= 0) return [0, 1];
  const p = wins / n;
  const z2 = z * z;
  const denom = 1 + z2 / n;
  const centre = (p + z2 / (2 * n)) / denom;
  const half = (z * Math.sqrt((p * (1 - p)) / n + z2 / (4 * n * n))) / denom;
  return [Math.max(0, centre - half), Math.min(1, centre + half)];
}

const per = (n: number, d: number) => n / Math.max(1, d);

/** Aggregates the run rows of a cell. `n` = runs scheduled (rows of runs that did not arrive count as not arrived). */
export function summarizeRuns(rows: RunRow[], sideIds: string[]): CellStats {
  const played = rows.filter((r) => r.outcome !== 'notArrived');
  const wins = played.filter((r) => r.outcome === 'victory');
  const defeatReasons: Record<string, number> = {};
  for (const r of played) {
    if (r.outcome === 'victory') continue;
    const k = r.outcome === 'timeout' ? 'timeout' : (r.defeatReason ?? 'defeat');
    defeatReasons[k] = (defeatReasons[k] ?? 0) + 1;
  }
  return {
    n: rows.length,
    arrived: played.length,
    arrivalRate: per(played.length, rows.length),
    winRate: per(wins.length, played.length),
    winCI: wilson(wins.length, played.length),
    downsAvg: per(played.reduce((a, r) => a + r.downs, 0), played.length),
    deathsAvg: per(played.reduce((a, r) => a + (r.deaths ?? 0), 0), played.length),
    lordDownRate: per(played.filter((r) => r.lordDown).length, played.length),
    lastStandRate: per(played.filter((r) => r.lastStand).length, played.length),
    lordDownSurvivedRate: per(wins.filter((r) => r.lordDown).length, wins.length),
    timeoutRate: per(played.filter((r) => r.outcome === 'timeout').length, played.length),
    turns: turnStats(wins.map((r) => r.turns)),
    side: Object.fromEntries(sideIds.map((id) => [id, per(played.filter((r) => r.side[id]).length, played.length)])),
    // pursued / given up: only where the runs were played with the knob `sideObjectives` (older rows have no `sidePlan`)
    ...(played.some((r) => r.sidePlan)
      ? {
          sideTried: Object.fromEntries(sideIds.map((id) => [id, per(played.filter((r) => r.sidePlan?.[id]?.tried).length, played.length)])),
          sideGaveUp: Object.fromEntries(sideIds.map((id) => [id, per(played.filter((r) => r.sidePlan?.[id]?.lostAtTurn !== undefined).length, played.length)])),
        }
      : {}),
    defeatReasons,
  };
}

/**
 * Verdict of a cell against `simulation.corridors[difficulty]`: win rate within [winMin, winMax], downs per run within
 * [downsMin, downsMax] (not for `simulation.winOnly` nodes). `tooHard` = win too low or downs too high, `tooEasy` = win too high or
 * downs too low, `noData` = nobody arrived. Findings are listed in `flags` (see `CellVerdict`).
 */
export function cellVerdict(
  stats: CellStats,
  o: { node: string; difficulty: Difficulty; simulation: Pick<Balance['simulation'], 'corridors' | 'winOnly' | 'levelTolerance' | 'lordDownMax' | 'arrivalMin'>; armyLevel?: number; expectedLevel?: number; extraFlags?: string[] },
): CellVerdict {
  const cor = o.simulation.corridors[o.difficulty];
  const downsChecked = !o.simulation.winOnly.includes(o.node);
  const corridor: CellVerdict['corridor'] = { ...cor, downsChecked };
  const flags: string[] = [];
  if (stats.arrivalRate < o.simulation.arrivalMin) flags.push('arrival:low');
  if (stats.arrived === 0) return { corridor, status: 'noData', flags };
  const win = stats.winRate;
  if (cor.winMin !== undefined && win < cor.winMin) flags.push('win:low');
  if (cor.winMax !== undefined && win > cor.winMax) flags.push('win:high');
  if (downsChecked && cor.downsMin !== undefined && stats.downsAvg < cor.downsMin) flags.push('downs:low');
  if (downsChecked && cor.downsMax !== undefined && stats.downsAvg > cor.downsMax) flags.push('downs:high');
  const [lo, hi] = stats.winCI;
  if ([cor.winMin, cor.winMax].some((b) => b !== undefined && lo < b && b < hi)) flags.push('win:uncertain');
  if (stats.lordDownSurvivedRate > o.simulation.lordDownMax) flags.push('lordDown:high');
  if (stats.timeoutRate > 0) flags.push('timeouts');
  if (o.armyLevel !== undefined && o.expectedLevel !== undefined && Math.abs(o.armyLevel - o.expectedLevel) > o.simulation.levelTolerance)
    flags.push(o.armyLevel < o.expectedLevel ? 'level:low' : 'level:high');
  flags.push(...(o.extraFlags ?? []));
  const status = flags.includes('win:low') || flags.includes('downs:high') ? 'tooHard' : flags.includes('win:high') || flags.includes('downs:low') ? 'tooEasy' : 'ok';
  return { corridor, status, flags };
}
