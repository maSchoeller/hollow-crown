/** Läufe view: what the list says about the runs and jobs, scope in words, time wording, how a stale run is recomputed. Pure. */
import type { ExperimentListEntry, JobInfo, LabMeta, RunRequest } from '../../../lab/balanceApi';
import { isFinished } from '../../../lab/balanceApi';
import type { ExperimentInput } from '../../../lab/balanceTypes';
import type { ExperimentResult } from '../../../lab/balanceTypes';
import { axesOf, isStale } from '../pivot';
import { LAEUFE } from '../strings/laeufe';
import { DIFFICULTY_LABEL, armyName } from '../strings/shared';
import { missionName, playerName } from './labels';

const MINUTE = 60_000;
const DAY = 86_400_000;

/** How many mission names the scope line lists before it says "9 Missionen, A bis B". */
export const SCOPE_NAMES_MAX = 3;

// ---------------------------------------------------------------------------------------------------------------------------------
// Time
// ---------------------------------------------------------------------------------------------------------------------------------

const clock = (d: Date): string => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
const startOfDay = (d: Date): number => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

/** "heute, 10:33", "gestern, 21:05", "vor 3 Tagen", else the date. `now` is a clock reading the caller passes in. */
export function whenWords(iso: string, now: number): string {
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return '';
  const d = new Date(t);
  if (now - t < MINUTE && now >= t) return LAEUFE.justNow;
  const days = Math.round((startOfDay(new Date(now)) - startOfDay(d)) / DAY);
  if (days <= 0) return LAEUFE.today(clock(d));
  if (days === 1) return LAEUFE.yesterday(clock(d));
  if (days < 7) return LAEUFE.daysAgo(days);
  return d.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

/** "47 Min.", "1 Std. 5 Min.", "unter 1 Min." */
export function durationWords(startedAt: string, finishedAt: string): string {
  const ms = Date.parse(finishedAt) - Date.parse(startedAt);
  if (!Number.isFinite(ms) || ms < MINUTE) return LAEUFE.durationUnderMinute;
  const min = Math.round(ms / MINUTE);
  return min < 60 ? LAEUFE.durationMinutes(min) : LAEUFE.durationHours(Math.floor(min / 60), min % 60);
}

// ---------------------------------------------------------------------------------------------------------------------------------
// Runs and jobs
// ---------------------------------------------------------------------------------------------------------------------------------

export type RunStatus = 'current' | 'stale';
export const runStatus = (entry: ExperimentListEntry, meta: LabMeta | undefined): RunStatus => (isStale(entry, meta) ? 'stale' : 'current');

/** Newest first (the server already sends it so; a list from elsewhere is sorted the same way). */
export const newestFirst = (list: ExperimentListEntry[]): ExperimentListEntry[] => [...list].sort((a, b) => (a.finishedAt < b.finishedAt ? 1 : a.finishedAt > b.finishedAt ? -1 : 0));

export interface JobLine {
  id: string;
  title: string;
  state: 'running' | 'queued';
  /** 0..100 while running with progress, else undefined (the bar is then indeterminate) */
  percent: number | undefined;
  /** "Zelle 12 von 81", "wartet, Platz 2 in der Schlange", "startet" */
  detail: string;
}

/** The runs that are not finished yet, running first, then the queue in its order. */
export function activeJobs(jobs: JobInfo[]): JobLine[] {
  const open = jobs.filter((j) => j.kind === 'run' && !isFinished(j.state));
  const lines = open.map((j): JobLine => {
    const p = j.progress;
    if (j.state === 'queued') return { id: j.id, title: j.title, state: 'queued', percent: undefined, detail: LAEUFE.jobQueue(j.position ?? 1) };
    return {
      id: j.id,
      title: j.title,
      state: 'running',
      percent: p && p.total ? Math.min(100, Math.round((p.done / p.total) * 100)) : undefined,
      detail: p && p.cellsTotal ? LAEUFE.jobCells(Math.min(p.cellsTotal, p.cellsDone + 1), p.cellsTotal) : LAEUFE.jobStarting,
    };
  });
  const rank = (l: JobLine) => (l.state === 'running' ? 0 : 1);
  const queuePos = (id: string) => open.find((j) => j.id === id)?.position ?? 0;
  return lines.sort((a, b) => rank(a) - rank(b) || queuePos(a.id) - queuePos(b.id));
}

/** The newest run job when it failed (and nothing newer ran): the one thing the view reports as a problem. Jobs come newest first. */
export function failedJob(jobs: JobInfo[]): JobInfo | undefined {
  const newest = jobs.find((j) => j.kind === 'run' && isFinished(j.state));
  return newest && newest.state === 'failed' ? newest : undefined;
}

export interface RunsSummary {
  total: number;
  stale: number;
  running: number;
  queued: number;
  /** status of the run the views show; with several runs the answer leads with it */
  shown?: 'current' | 'stale';
}

export function summarize(experiments: ExperimentListEntry[], jobs: JobInfo[], meta: LabMeta | undefined, shown?: 'current' | 'stale'): RunsSummary {
  const active = activeJobs(jobs);
  return {
    total: experiments.length,
    stale: experiments.filter((e) => runStatus(e, meta) === 'stale').length,
    running: active.filter((j) => j.state === 'running').length,
    queued: active.filter((j) => j.state === 'queued').length,
    ...(shown ? { shown } : {}),
  };
}

/** The one sentence at the top of the view. */
export function answerLine(s: RunsSummary): string {
  const parts: string[] = [];
  if (s.running) parts.push(LAEUFE.answerRunning(s.running));
  if (s.running && s.queued) parts.push(LAEUFE.answerQueued(s.queued));
  else if (s.queued) parts.push(LAEUFE.answerOnlyQueued(s.queued));
  if (!s.total) return parts.length ? parts.join(' ') : LAEUFE.answerNone;
  if (s.shown && s.total > 1) parts.push(s.shown === 'stale' ? LAEUFE.answerShownStale : LAEUFE.answerShownCurrent);
  else parts.push(s.stale ? LAEUFE.answerStale(s.stale, s.total) : LAEUFE.answerAllCurrent(s.total));
  return parts.join(' ');
}

/** The caption under the answer: the shown run, and how many of the others are stale (only when the answer leads with the shown run). */
export function shownCaption(s: RunsSummary, title: string | undefined): string {
  const head = title ? LAEUFE.shownRun(title) : LAEUFE.noneShown;
  return s.shown && s.total > 1 && s.stale ? `${head} · ${LAEUFE.answerStale(s.stale, s.total)}` : head;
}

// ---------------------------------------------------------------------------------------------------------------------------------
// Scope in words
// ---------------------------------------------------------------------------------------------------------------------------------

export interface ScopeLine {
  label: string;
  value: string;
}

const join = (xs: string[]): string => xs.join(', ');

/** What a run measured, in words, for the inspector. Missions in the run's own order. */
export function scopeWords(exp: Pick<ExperimentResult, 'cells'>, meta: LabMeta | undefined): ScopeLine[] {
  const axes = axesOf(exp as ExperimentResult);
  const missions = axes.nodes.map((id) => missionName(meta, id));
  const first = missions[0];
  const last = missions[missions.length - 1];
  const missionText = missions.length <= SCOPE_NAMES_MAX || first === undefined || last === undefined ? join(missions) : LAEUFE.scopeMissionRange(missions.length, first, last);
  return [
    { label: LAEUFE.scopeMissions, value: missionText },
    { label: LAEUFE.scopeDifficulties, value: join(axes.difficulties.map((d) => DIFFICULTY_LABEL[d])) },
    { label: LAEUFE.scopePlayers, value: join(axes.players.map((p) => playerName(meta, p))) },
    { label: LAEUFE.scopeArmies, value: join(axes.armies.map(armyName)) },
  ].filter((l) => l.value);
}

// ---------------------------------------------------------------------------------------------------------------------------------
// Recompute
// ---------------------------------------------------------------------------------------------------------------------------------

/**
 * The request that computes a stored run again with the same scope. A preset run goes through its preset; any other needs its stored
 * spec (`exp`): the matrix when it still describes every cell, else the cells. undefined = needs `exp` or cannot be rebuilt.
 */
export function recomputeRequest(entry: Pick<ExperimentListEntry, 'id' | 'runs'>, meta: Pick<LabMeta, 'presets' | 'nodes'>, exp?: Pick<ExperimentResult, 'spec'>): RunRequest | undefined {
  const seed = exp ? { seed: exp.spec.seed } : {};
  const plain = meta.presets.find((p) => p.id === entry.id && !p.needsNode);
  if (plain) return { preset: plain.id, runs: entry.runs, name: entry.id, ...seed };
  for (const p of meta.presets) {
    if (!p.needsNode || !entry.id.startsWith(`${p.id}-`)) continue;
    const node = entry.id.slice(p.id.length + 1);
    if (meta.nodes.some((n) => n.id === node)) return { preset: p.id, node, runs: entry.runs, name: entry.id, ...seed };
  }
  if (!exp) return undefined;
  const s = exp.spec;
  const m = s.matrix;
  const matrixCells = m ? m.nodes.length * m.difficulties.length * m.players.length * m.armies.length * Math.max(1, m.overrideSets?.length ?? 1) : 0;
  const matrixFits = !!m && matrixCells === s.cells.length && !s.cells.some((c) => c.overrides?.length);
  const input: ExperimentInput = { id: s.id, title: s.title, ...(s.note ? { note: s.note } : {}), seed: s.seed, runs: entry.runs, ...(matrixFits && m ? { matrix: m } : { cells: s.cells }) };
  return { input, runs: entry.runs, seed: s.seed, name: s.id, force: true };
}
