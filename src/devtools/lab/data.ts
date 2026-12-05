/** Typed data layer: fetch + cache of the dev API (src/lab/balanceApi.ts), small observable resources for Preact hooks, job watching. */
import { useEffect, useState } from 'preact/hooks';
import { API_BASE, isFinished, type ContentView, type EnemyResponse, type ExperimentListEntry, type JobInfo, type LabMeta, type RunRequest, type WhyResponse } from '../../lab/balanceApi';
import type { BattleRecord, ExperimentResult } from '../../lab/balanceTypes';
import { DATA } from './strings/shared';
import { normalizeExperiment } from './normalize';

async function call<T>(path: string, init?: { method?: string; body?: unknown }): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_BASE}/${path}`, {
      method: init?.method ?? 'GET',
      ...(init?.body !== undefined ? { headers: { 'content-type': 'application/json' }, body: JSON.stringify(init.body) } : {}),
    });
  } catch {
    throw new Error(DATA.serverDown);
  }
  const text = await res.text();
  let json: unknown;
  try {
    json = text ? JSON.parse(text) : undefined;
  } catch {
    throw new Error(res.ok ? 'Unlesbare Antwort des Dev-Servers.' : `Fehler ${res.status}: ${text.slice(0, 120)}`);
  }
  if (!res.ok) throw new Error((json as { error?: string } | undefined)?.error ?? `Fehler ${res.status}`);
  return json as T;
}

export const api = {
  meta: () => call<LabMeta>('meta'),
  experiments: () => call<ExperimentListEntry[]>('experiments'),
  experiment: (id: string) => call<ExperimentResult>(`experiments/${encodeURIComponent(id)}`),
  run: (req: RunRequest) => call<JobInfo>('run', { method: 'POST', body: req }),
  jobs: () => call<JobInfo[]>('jobs'),
  job: (id: string) => call<JobInfo>(`jobs/${id}`),
  cancel: (id: string) => call<JobInfo>(`jobs/${id}/cancel`, { method: 'POST', body: {} }),
  record: (experiment: string, cell: string, seed: number) => call<BattleRecord>('record', { method: 'POST', body: { experiment, cell, seed } }),
  why: (experiment: string, cell: string) => call<WhyResponse>(`why?experiment=${encodeURIComponent(experiment)}&cell=${encodeURIComponent(cell)}`),
  content: (node?: string) => call<ContentView>(node ? `content?node=${encodeURIComponent(node)}` : 'content'),
  enemy: (node: string) => call<EnemyResponse>(`enemy?node=${encodeURIComponent(node)}`),
};

// ---------------------------------------------------------------------------------------------------------------------------------

export interface ResourceState<T> {
  status: 'idle' | 'loading' | 'ready' | 'error';
  data?: T;
  error?: string;
}

/** A value loaded once, reloadable, observable. `data` stays while a reload runs. */
export class Resource<T> {
  state: ResourceState<T> = { status: 'idle' };
  private listeners = new Set<() => void>();
  constructor(private readonly loader: () => Promise<T>) {}

  subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private set(s: ResourceState<T>): void {
    this.state = s;
    for (const l of this.listeners) l();
  }

  async load(force = false): Promise<void> {
    if (!force && this.state.status !== 'idle') return;
    this.set({ status: 'loading', ...(this.state.data !== undefined ? { data: this.state.data } : {}) });
    try {
      this.set({ status: 'ready', data: await this.loader() });
    } catch (e) {
      this.set({ status: 'error', error: e instanceof Error ? e.message : String(e), ...(this.state.data !== undefined ? { data: this.state.data } : {}) });
    }
  }
}

export function useResource<T>(res: Resource<T> | undefined): ResourceState<T> & { reload: () => void } {
  const [, tick] = useState(0);
  useEffect(() => {
    if (!res) return;
    const off = res.subscribe(() => tick((n) => n + 1));
    void res.load();
    return off;
  }, [res]);
  return { ...(res?.state ?? { status: 'idle' as const }), reload: () => void res?.load(true) };
}

export const metaResource = new Resource(api.meta);
export const experimentsResource = new Resource(api.experiments);
const experimentResources = new Map<string, Resource<ExperimentResult>>();
/** One resource per experiment id (kept, so switching back is instant); `refreshExperiments` reloads them. */
export function experimentResource(id: string): Resource<ExperimentResult> {
  let r = experimentResources.get(id);
  if (!r) experimentResources.set(id, (r = new Resource(() => api.experiment(id).then(normalizeExperiment))));
  return r;
}

/** After a run: reload the list, the finished experiment and the meta (its hashes). */
export async function refreshAll(experimentId?: string): Promise<void> {
  await Promise.all([experimentsResource.load(true), metaResource.load(true), experimentId ? experimentResource(experimentId).load(true) : undefined]);
}

// ---------------------------------------------------------------------------------------------------------------------------------
// Jobs: the newest runs, polled while something is queued or running
// ---------------------------------------------------------------------------------------------------------------------------------

export const jobsResource = new Resource(api.jobs);
let timer: ReturnType<typeof setTimeout> | undefined;
const seenFinished = new Set<string>();
let primed = false;

/** Starts polling jobs (fast while one is active, slow otherwise); a job that just finished triggers `refreshAll`. */
export function startJobPolling(): void {
  if (timer) return;
  const tick = async () => {
    await jobsResource.load(true);
    const jobs = (jobsResource.state.data ?? []).filter((j) => j.kind === 'run');
    for (const j of jobs) {
      if (!isFinished(j.state) || seenFinished.has(j.id)) continue;
      seenFinished.add(j.id);
      if (primed && j.state === 'done') void refreshAll(j.experimentId);
    }
    primed = true;
    timer = setTimeout(() => void tick(), jobs.some((j) => !isFinished(j.state)) ? 700 : 4000);
  };
  void tick();
}

/** Call after POST run so the page sees the job at once. */
export function pollSoon(): void {
  if (timer) clearTimeout(timer);
  timer = undefined;
  startJobPolling();
}

// ---------------------------------------------------------------------------------------------------------------------------------
// Content values for the A/B knobs
// ---------------------------------------------------------------------------------------------------------------------------------

export const contentResource = new Resource(() => api.content());
const mapResources = new Map<string, Resource<ContentView>>();
/** The current content values of one mission (its enemy units, reinforcement waves, deploy slots). */
export function mapContentResource(node: string): Resource<ContentView> {
  let r = mapResources.get(node);
  if (!r) mapResources.set(node, (r = new Resource(() => api.content(node))));
  return r;
}
