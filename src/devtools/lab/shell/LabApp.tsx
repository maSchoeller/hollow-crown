/** The lab: wires route, data, status chip, slots and the "Lauf starten" sheet around `ShellLayout` and mounts the current view. */
import { useCallback, useEffect, useState } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import { jobsResource, startJobPolling, useResource } from '../data';
import { chipState } from '../model/chip';
import type { ViewId } from '../model/route';
import { isOldFormatMessage } from '../normalize';
import { requestNewRun } from '../requestRun';
import { SHELL } from '../strings/shared';
import { Button, ButtonLink } from '../ui/Button';
import { EmptyState, ErrorState, LoadingState } from '../ui/States';
import { RunSheet } from '../views/laeufe/RunSheet';
import type { ViewProps } from './contract';
import { hrefFor, navigate, useRoute } from './router';
import { ShellLayout } from './ShellLayout';
import { SlotContext, type SlotTargets } from './slots';
import { useLabData, type LabData } from './useLabData';
import { ViewBoundary } from './ViewBoundary';
import { VIEWS } from './views';
import { WORD } from '../strings/shared';
import './tokens.css';
import './shell.css';

const INSPECTOR_KEY = 'lab.inspector';

/** The state shown instead of a view that needs a run, or undefined when the run is there. */
function runGate(data: LabData): ComponentChildren | undefined {
  const g = data.gate;
  switch (g.kind) {
    case 'ready':
      return undefined;
    case 'none':
      return <EmptyState title={SHELL.noRunTitle} text={SHELL.noRunText} action={<Button variant="primary" onClick={() => requestNewRun('overview')}>{WORD.startRun}</Button>} />;
    case 'missing':
      return <EmptyState title={SHELL.runNotFound(g.id)} text={SHELL.runNotFoundText} action={<ButtonLink variant="primary" href="#/laeufe">{WORD.runs}</ButtonLink>} />;
    case 'loading':
      return <LoadingState text={g.id ? SHELL.loadingRun(g.id) : WORD.loading} />;
    case 'error': {
      const old = isOldFormatMessage(g.message);
      return <ErrorState title={old ? SHELL.oldFormatTitle : SHELL.failTitle} message={g.message} {...(old ? { action: <Button variant="primary" onClick={() => requestNewRun(g.id)}>{WORD.recompute}</Button> } : { onRetry: g.reload })} />;
    }
  }
}

export function LabApp() {
  const route = useRoute();
  const data = useLabData(route);
  const jobs = useResource(jobsResource);
  const [dialog, setDialog] = useState<{ preset?: string } | undefined>();
  const [targets, setTargets] = useState<SlotTargets>({ toolbar: null, inspector: null });
  const [inspectorOpen, setInspectorOpen] = useState(() => localStorage.getItem(INSPECTOR_KEY) !== '0');

  useEffect(startJobPolling, []);
  useEffect(() => {
    const on = (e: Event) => setDialog({ preset: (e as CustomEvent<string | undefined>).detail });
    addEventListener('lab:newrun', on);
    return () => removeEventListener('lab:newrun', on);
  }, []);
  // another view starts at the top (the scroll position of the old one does not carry over); a selection inside a view keeps it
  useEffect(() => {
    document.getElementById('lab-content')?.scrollTo(0, 0);
  }, [route.view]);
  // an old address named its cell by key: Lage and Ursache take mission, difficulty and player from it (Kampf reads the key itself)
  const cellKey = route.extra.cell;
  const readyRun = data.gate.kind === 'ready' ? data.gate.run : undefined;
  useEffect(() => {
    if (!cellKey || !readyRun || (route.view !== 'lage' && route.view !== 'ursache')) return;
    const c = readyRun.exp.cells.find((x) => x.key === cellKey);
    const rest = Object.fromEntries(Object.entries(route.extra).filter(([k]) => k !== 'cell'));
    navigate({ ...(c ? { mission: c.axes.node, difficulty: c.axes.difficulty, player: c.axes.player } : {}), extra: rest }, { replace: true });
  }, [cellKey, readyRun, route.view]);
  // every selection lives in the address: a route without a run gets the chosen one
  useEffect(() => {
    if (!route.run && data.runId) navigate({ run: data.runId }, { replace: true });
  }, [route.run, data.runId]);

  const toolbarRef = useCallback((el: HTMLDivElement | null) => setTargets((t) => (t.toolbar === el ? t : { ...t, toolbar: el })), []);
  const inspectorRef = useCallback((el: HTMLDivElement | null) => setTargets((t) => (t.inspector === el ? t : { ...t, inspector: el })), []);
  const toggleInspector = () => {
    localStorage.setItem(INSPECTOR_KEY, inspectorOpen ? '0' : '1');
    setInspectorOpen(!inspectorOpen);
  };

  const chip = chipState(jobs.data ?? [], { hasRun: data.gate.kind === 'ready' || data.gate.kind === 'loading', stale: data.stale });
  const hrefOf = (v: ViewId) => hrefFor(route, { view: v });

  const body = (): ComponentChildren => {
    if (data.error) return <ErrorState message={data.error.message} onRetry={data.error.reload} />;
    if (!data.ready || !data.meta) return <LoadingState />;
    const entry = VIEWS[route.view];
    const props: ViewProps = { route, navigate, hrefFor: (p) => hrefFor(route, p), meta: data.meta, experiments: data.experiments, run: data.gate.kind === 'ready' ? data.gate.run : undefined };
    if (entry.needsRun) {
      const blocked = runGate(data);
      if (blocked) return blocked;
      return <entry.Root {...props} run={props.run!} />;
    }
    return <entry.Root {...props} />;
  };

  return (
    <SlotContext.Provider value={targets}>
      <ShellLayout view={route.view} hrefOf={hrefOf} chip={chip} chipHref={hrefOf('laeufe')} inspectorOpen={inspectorOpen} onToggleInspector={toggleInspector} onStartRun={() => requestNewRun()} startDisabled={!data.meta} toolbarRef={toolbarRef} inspectorRef={inspectorRef}>
        <ViewBoundary key={`${route.view}|${route.run ?? ''}`}>{body()}</ViewBoundary>
      </ShellLayout>
      {dialog && data.meta && <RunSheet meta={data.meta} {...(dialog.preset ? { preset: dialog.preset } : {})} onClose={() => setDialog(undefined)} />}
    </SlotContext.Provider>
  );
}
