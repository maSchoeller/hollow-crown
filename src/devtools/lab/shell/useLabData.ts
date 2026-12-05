/** Loads what every view needs (meta, run list, the active run) and reads the stale state. Reuses `data.ts`. */
import { useEffect } from 'preact/hooks';
import type { ExperimentListEntry, LabMeta } from '../../../lab/balanceApi';
import type { ExperimentResult } from '../../../lab/balanceTypes';
import { experimentResource, experimentsResource, metaResource, useResource } from '../data';
import { chooseRun } from '../model/run';
import { axesOf, isStale, referencePlayer } from '../pivot';
import type { LabRoute } from '../model/route';
import type { ActiveRun } from './contract';

const STORE = 'lab.experiment';

export type RunGate =
  | { kind: 'ready'; run: ActiveRun }
  | { kind: 'none' } // no run saved yet
  | { kind: 'missing'; id: string }
  | { kind: 'loading'; id: string }
  | { kind: 'error'; id: string; message: string; reload: () => void };

export interface LabData {
  /** meta and list ready */
  ready: boolean;
  error?: { message: string; reload: () => void };
  meta?: LabMeta;
  experiments: ExperimentListEntry[];
  runId?: string;
  gate: RunGate;
  /** the stale flag of the run, also while it still loads */
  stale: boolean;
}

export function useLabData(route: LabRoute): LabData {
  const meta = useResource(metaResource);
  const list = useResource(experimentsResource);
  const experiments = list.data ?? [];
  const runId = chooseRun(route.run, localStorage.getItem(STORE), experiments);
  useEffect(() => {
    if (route.run) localStorage.setItem(STORE, route.run);
  }, [route.run]);
  const entry = experiments.find((e) => e.id === runId);
  const exp = useResource(runId && entry ? experimentResource(runId) : undefined);
  const stale = entry ? isStale(entry, meta.data) : false;
  // reload the experiment when its file changed (a new run of the same id)
  useEffect(() => {
    if (!runId || !entry) return;
    const r = experimentResource(runId);
    const d = r.state.status === 'ready' ? r.state.data : undefined;
    if (d && d.finishedAt !== entry.finishedAt) void r.load(true);
  }, [entry?.finishedAt]);

  const failed = meta.status === 'error' && !meta.data ? meta : list.status === 'error' && !list.data ? list : undefined;
  const ready = !!meta.data && !!list.data;
  let gate: RunGate;
  if (!ready || !runId) gate = ready && !experiments.length ? { kind: 'none' } : { kind: 'loading', id: runId ?? '' };
  else if (!entry) gate = { kind: 'missing', id: runId };
  else if (exp.status === 'error' && !exp.data) gate = { kind: 'error', id: runId, message: exp.error ?? '', reload: exp.reload };
  else if (!exp.data) gate = { kind: 'loading', id: runId };
  else gate = { kind: 'ready', run: makeRun(entry, exp.data, meta.data, stale) };
  return { ready, ...(failed ? { error: { message: failed.error ?? '', reload: failed.reload } } : {}), ...(meta.data ? { meta: meta.data } : {}), experiments, ...(runId ? { runId } : {}), gate, stale };
}

function makeRun(entry: ExperimentListEntry, exp: ExperimentResult, meta: LabMeta | undefined, stale: boolean): ActiveRun {
  const axes = axesOf(exp);
  return { id: entry.id, entry, exp, axes, reference: referencePlayer(axes, meta), stale };
}
