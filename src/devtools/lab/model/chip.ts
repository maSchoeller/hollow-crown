/** What the status chip at the foot of the sidebar says. Pure. */
import type { JobInfo } from '../../../lab/balanceApi';

export type ChipState = { kind: 'running'; percent: number } | { kind: 'queued' } | { kind: 'stale' } | { kind: 'current' } | { kind: 'none' };

/** Running beats queued beats stale beats current; "none" when there is no run at all. */
export function chipState(jobs: Array<Pick<JobInfo, 'kind' | 'state' | 'progress'>>, opts: { hasRun: boolean; stale: boolean }): ChipState {
  const runs = jobs.filter((j) => j.kind === 'run');
  const running = runs.find((j) => j.state === 'running');
  if (running) {
    const p = running.progress;
    return { kind: 'running', percent: p && p.total ? Math.min(100, Math.round((p.done / p.total) * 100)) : 0 };
  }
  if (runs.some((j) => j.state === 'queued')) return { kind: 'queued' };
  if (!opts.hasRun) return { kind: 'none' };
  return opts.stale ? { kind: 'stale' } : { kind: 'current' };
}
