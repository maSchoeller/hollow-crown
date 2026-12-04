/** App shell: header with the experiment picker, "Neuer Lauf", job progress, the six tabs and the routed view. */
import { useEffect, useState } from 'preact/hooks';
import type { ExperimentListEntry } from '../../lab/balanceApi';
import { metaResource, experimentsResource, experimentResource, useResource } from './data';
import { dateTime } from './format';
import { JobBar } from './JobBar';
import { NewRunDialog } from './NewRunDialog';
import { isStale } from './pivot';
import { buildHash, href, navigate, TAB_IDS, useRoute, type Route, type TabId } from './router';
import { requestNewRun } from './requestRun';
import { T } from './text';
import { Campaign } from './views/Campaign';
import { LevelCurve } from './views/LevelCurve';
import { Overview } from './views/Overview';
import { Placeholder } from './views/Placeholder';
import { Strategies } from './views/Strategies';

const STORE = 'lab.experiment';

/** The experiment a route shows: its first path part, else the last one used, else `overview`, else the newest. */
function chooseExperiment(route: Route, list: ExperimentListEntry[]): string | undefined {
  const asked = route.args[0];
  if (asked) return asked;
  const stored = localStorage.getItem(STORE);
  return [stored, 'overview', list[0]?.id].find((id) => id && list.some((e) => e.id === id)) ?? undefined;
}

function ErrorBox({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div class="state state-error" role="alert">
      <h2>Das hat nicht geklappt</h2>
      <p>{message}</p>
      <button type="button" class="btn" onClick={onRetry}>
        {T.retry}
      </button>
    </div>
  );
}

const Busy = ({ text }: { text: string }) => (
  <div class="state" aria-busy="true">
    <p>{text}</p>
  </div>
);

export function LabShell() {
  const route = useRoute();
  const meta = useResource(metaResource);
  const list = useResource(experimentsResource);
  const [dialog, setDialog] = useState<{ preset?: string } | undefined>();
  useEffect(() => {
    const on = (e: Event) => setDialog({ preset: (e as CustomEvent<string | undefined>).detail });
    addEventListener('lab:newrun', on);
    return () => removeEventListener('lab:newrun', on);
  }, []);

  const experiments = list.data ?? [];
  const expId = chooseExperiment(route, experiments);
  useEffect(() => {
    if (expId) localStorage.setItem(STORE, expId);
  }, [expId]);
  const entry = experiments.find((e) => e.id === expId);
  const exp = useResource(expId && entry ? experimentResource(expId) : undefined);
  const stale = entry ? isStale(entry, meta.data) : false;
  // reload the experiment when its file changed (a new run of the same id)
  useEffect(() => {
    if (expId && entry && experimentResource(expId).state.status === 'ready') {
      const d = experimentResource(expId).state.data;
      if (d && d.finishedAt !== entry.finishedAt) void experimentResource(expId).load(true);
    }
  }, [entry?.finishedAt]);

  const tabHref = (t: TabId) => href(t, expId && t !== 'protokolle' && t !== 'stufen-kurve' ? [expId] : []);

  const body = () => {
    if (meta.status === 'error' && !meta.data) return <ErrorBox message={meta.error ?? ''} onRetry={meta.reload} />;
    if (list.status === 'error' && !list.data) return <ErrorBox message={list.error ?? ''} onRetry={list.reload} />;
    if (!meta.data || !list.data) return <Busy text={T.loading} />;
    if (route.tab === 'protokolle') return <Placeholder route={route} title={T.tabs.protokolle} will="der Kampf als 2D-Raster, Zug für Zug, mit den Gründen der Spieler-KI." />;
    if (route.tab === 'stellschrauben') return <Placeholder route={route} title={T.tabs.stellschrauben} will="zwei Läufe nebeneinander (gleiche Seeds), Unterschiede je Zelle und die --set-Zeilen zum Kopieren." />;
    if (route.tab === 'stufen-kurve') return <LevelCurve route={route} list={experiments} meta={meta.data} />;
    if (!experiments.length)
      return (
        <div class="state state-empty">
          <h2>Noch kein Lauf gespeichert</h2>
          <p>Der erste Lauf rechnet jede Story-Mission des ersten Akts auf allen Schwierigkeiten für drei Spielertypen. Das dauert einige Minuten.</p>
          <button type="button" class="btn btn-primary" onClick={() => requestNewRun('overview')}>
            Übersicht rechnen
          </button>
        </div>
      );
    if (!entry)
      return (
        <div class="state state-empty">
          <h2>Lauf „{expId}“ nicht gefunden</h2>
          <p>Wähle oben einen gespeicherten Lauf.</p>
        </div>
      );
    if (exp.status === 'error' && !exp.data) return <ErrorBox message={exp.error ?? ''} onRetry={exp.reload} />;
    if (!exp.data) return <Busy text={`${T.loading} ${entry.id}`} />;
    switch (route.tab) {
      case 'uebersicht':
        return <Overview route={route} exp={exp.data} meta={meta.data} />;
      case 'strategien':
        return <Strategies route={route} exp={exp.data} meta={meta.data} list={experiments} />;
      case 'kampagne':
        return <Campaign route={route} exp={exp.data} meta={meta.data} />;
      default:
        return null;
    }
  };

  return (
    <div class="lab">
      <header class="lab-head">
        <div class="lab-title">
          <h1>{T.appTitle}</h1>
          <span class="muted small">Dev-Werkzeug · Läufe rechnet der Dev-Server</span>
        </div>
        <label class="field field-inline">
          {T.experiment}
          <select
            value={expId ?? ''}
            disabled={!experiments.length}
            onChange={(e) => {
              const id = (e.target as HTMLSelectElement).value;
              navigate(buildHash({ tab: route.tab, args: route.tab === 'protokolle' ? [] : [id, ...route.args.slice(1)], query: {} }));
            }}
          >
            {!experiments.length && <option value="">{T.noExperiments}</option>}
            {experiments.map((e) => (
              <option key={e.id} value={e.id}>
                {e.id}
                {isStale(e, meta.data) ? ` (${T.stale})` : ''} · {e.cells} Zellen × {e.runs} Läufe · {dateTime(e.finishedAt)}
              </option>
            ))}
          </select>
        </label>
        <button type="button" class="btn btn-primary" disabled={!meta.data} onClick={() => requestNewRun()}>
          + {T.newRun}
        </button>
      </header>
      <JobBar />
      <nav class="tabs" aria-label="Ansichten">
        {TAB_IDS.map((t) => (
          <a key={t} href={tabHref(t)} class={`tab${route.tab === t ? ' tab-on' : ''}`} aria-current={route.tab === t ? 'page' : undefined} title={T.tabHint[t]}>
            {T.tabs[t]}
          </a>
        ))}
      </nav>
      {stale && entry && (
        <div class="banner banner-warn" role="status">
          <span>
            <strong>⚠ {T.stale}.</strong> {T.staleLong}
          </span>
          <button type="button" class="btn btn-small" onClick={() => requestNewRun(entry.id)}>
            {T.staleAction}
          </button>
        </div>
      )}
      <main class="lab-main">{body()}</main>
      {dialog && meta.data && <NewRunDialog meta={meta.data} {...(dialog.preset ? { preset: dialog.preset } : {})} onClose={() => setDialog(undefined)} />}
    </div>
  );
}
