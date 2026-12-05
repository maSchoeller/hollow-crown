/**
 * Versuch: "was passiert, wenn ich einen Wert ändere?". A list of changes, the scope behind a disclosure, "Messen" on the seeds of the
 * run, the answer sentence with a before/after matrix, and the selected cell before and after in the inspector.
 * Re-homes the old "Stellschrauben A/B" and "Strategien" tabs (the latter as the change kind "Spielertyp vergleichen").
 */
import { useEffect, useMemo, useState } from 'preact/hooks';
import type { Difficulty } from '../../../../core';
import { isFinished } from '../../../../lab/balanceApi';
import { api, contentResource, experimentResource, jobsResource, pollSoon, useResource } from '../../data';
import type { ViewProps } from '../../shell/contract';
import { ToolbarSlot } from '../../shell/slots';
import { changeItems, removeChange, type ChangeGroup, type DescribeContext, type Draft } from '../../model/versuchDraft';
import { missionName, playerName } from '../../model/labels';
import { answerOf, focusRows, layoutOf, pairExperiments, pairPlayers, runHasPlayer, sameState, variantChanges, type Pairing, type VariantChanges } from '../../model/versuchResult';
import { compareExtra, isScratch, noteDescriptions, planMeasure, saveRequest, targetOf, variantExtra, type Plan } from '../../model/versuchRun';
import { defaultScope, effectiveScope } from '../../model/versuchScope';
import { requestNewRun } from '../../requestRun';
import { WORD } from '../../strings/shared';
import { VERSUCH } from '../../strings/versuch';
import { Button } from '../../ui/Button';
import { Disclosure } from '../../ui/Disclosure';
import { ListRow } from '../../ui/ListRow';
import { EmptyState, ErrorState, LoadingState } from '../../ui/States';
import { loadVariants, saveVariant } from './storedVariants';
import { ChangeList } from './ChangeList';
import { ChangeSheet } from './ChangeSheet';
import { MeasureStatus } from './MeasureStatus';
import { ResultPanel } from './ResultPanel';
import { SaveSheet } from './SaveSheet';
import { scopeSummary, ScopeEditor } from './ScopeEditor';
import { draftStore, pendingStore, useStore } from './store';
import { useMapViews } from './useMapViews';
import { VersuchInspector } from './VersuchInspector';
import './versuch.css';

type Sheet = { kind: 'edit'; group?: ChangeGroup } | { kind: 'save' } | undefined;

/** How long a started job may be missing from the job list before it counts as lost. */
const LOST_JOB_MS = 30_000;

const sameList = (a: readonly string[], b: readonly string[]): boolean => a.length === b.length && a.every((x, i) => x === b[i]);

export function Versuch({ route, navigate, hrefFor, meta, experiments, run }: ViewProps) {
  const [draft, setDraftRaw] = useStore(draftStore);
  const [pending, setPending] = useStore(pendingStore);
  const [sheet, setSheet] = useState<Sheet>();
  const content = useResource(contentResource);
  const jobs = useResource(jobsResource);
  const maps = useMapViews(Object.keys(draft.v.maps));
  const update = (f: (d: Draft) => Draft) => setDraftRaw((d) => f(d));

  const target = targetOf(route);
  const baseRes = useResource(target.kind === 'variant' ? experimentResource(target.baseId) : undefined);
  const variantRes = useResource(target.kind === 'variant' ? experimentResource(target.variantId) : undefined);

  // a measurement that finished: show its result (and remember the pair for "Frühere Versuche")
  const job = pending.jobId ? jobs.data?.find((j) => j.id === pending.jobId) : undefined;
  // a job the server no longer knows (it was restarted): forget it, but give a just-started job time to show up in the list
  useEffect(() => {
    if (pending.jobId && !job && jobs.status === 'ready' && Date.now() - (pending.at ?? 0) > LOST_JOB_MS) setPending({});
  }, [jobs.data, pending.jobId]);
  // waiting: the request is on its way, or its job has not finished
  const waiting = !!pending.variantId && pending.error === undefined && (!job || !isFinished(job.state));
  useEffect(() => {
    if (!job || job.state !== 'done' || !pending.variantId || !pending.baseId) return;
    const { variantId, baseId } = pending;
    void experimentResource(variantId).load(true).then(() => {
      saveVariant({ id: variantId, base: baseId, at: new Date().toISOString() });
      setPending({});
      navigate({ extra: variantExtra(variantId) });
    });
  }, [job?.state, pending.jobId]);

  const axes = run?.axes;
  const reference = run?.reference ?? '';
  const scopeDefault = useMemo(() => (axes ? defaultScope(axes, reference, { ...(route.difficulty ? { difficulty: route.difficulty } : {}), ...(route.player ? { player: route.player } : {}) }) : undefined), [axes, reference, route.difficulty, route.player]);
  const scope = axes && scopeDefault ? effectiveScope(draft.scope, scopeDefault, axes) : undefined;
  const mission = (id: string): string => missionName(meta, id);
  const player = (id: string): string => playerName(meta, id);

  const ctx: DescribeContext = { balance: content.data?.balance, maps, missionName: mission, playerName: player, scopePlayer: scope?.player ?? reference };
  const items = changeItems(draft, ctx);
  const descriptions = items.map((i) => `${i.title}: ${i.value}`);
  const plan: Plan | undefined = run && scope ? planMeasure({ draft, base: run.exp, scope, balance: content.data?.balance, maps, meta, descriptions }) : undefined;

  // ------------------------------------------------------------------ the result the address names
  let pairing: Pairing | undefined;
  let changes: VariantChanges | undefined;
  let resultDescriptions: string[] = [];
  let mixedState = false;
  let resultError: { message: string; reload: () => void } | undefined;
  let resultLoading = false;
  let causeRun: string | undefined;
  let causePlayer: string | undefined;
  let variantId: string | undefined;
  if (target.kind === 'variant') {
    variantId = target.variantId;
    causeRun = target.variantId;
    const a = baseRes.data;
    const b = variantRes.data;
    if (a && b) {
      pairing = pairExperiments(a, b);
      changes = variantChanges(a, b);
      resultDescriptions = noteDescriptions(b.spec.note);
      mixedState = !sameState(a, b);
    } else if (baseRes.status === 'error' || variantRes.status === 'error') {
      const failed = baseRes.status === 'error' ? baseRes : variantRes;
      resultError = { message: failed.error ?? '', reload: failed.reload };
    } else resultLoading = true;
  } else if (target.kind === 'players' && run && scope && axes) {
    const from = route.player && axes.players.includes(route.player) ? route.player : reference;
    if (runHasPlayer(run.exp, target.to)) {
      pairing = pairPlayers(run.exp, from, target.to, { missions: axes.nodes, difficulties: axes.difficulties });
      changes = { lines: [], army: [], player: [`${player(from)} → ${player(target.to)}`] };
      resultDescriptions = [VERSUCH.playerChange(player(target.to), player(from))];
      causeRun = run.id;
      causePlayer = target.to;
    }
  }
  // a variant holds the cells of one player; older runs may hold several: the matrix shows the one of the route
  if (pairing) pairing = { ...pairing, rows: focusRows(pairing.rows, target.kind === 'players' ? target.to : (route.player ?? scope?.player)) };
  const resultReady = !!pairing && !!changes;
  const layout = pairing && axes ? layoutOf(pairing.rows, axes.nodes) : undefined;
  const selected = route.mission && route.difficulty ? { mission: route.mission, difficulty: route.difficulty } : undefined;
  const selectedRow = pairing && selected ? pairing.rows.find((r) => r.mission === selected.mission && r.difficulty === selected.difficulty) : undefined;
  const draftMatches = !items.length || target.kind !== 'variant' || sameList(descriptions, resultDescriptions);

  // ------------------------------------------------------------------ actions
  const measure = async (p: Plan | undefined) => {
    if (!run || !scope || !p) return;
    if (p.kind === 'players') {
      navigate({ player: scope.player, extra: compareExtra(p.to) });
      return;
    }
    if (p.kind !== 'measure') return;
    setPending({ purpose: 'measure', variantId: p.id, baseId: run.id });
    try {
      const started = await api.run(p.request);
      setPending({ purpose: 'measure', variantId: p.id, baseId: run.id, jobId: started.id, at: Date.now() });
      pollSoon();
    } catch (e) {
      setPending({ error: e instanceof Error ? e.message : String(e) });
    }
  };
  const save = async (name: string) => {
    const variant = variantRes.data;
    if (!variant || target.kind !== 'variant') return;
    setSheet(undefined);
    setPending({ purpose: 'save', variantId: name, baseId: target.baseId });
    try {
      const started = await api.run(saveRequest(variant, name));
      setPending({ purpose: 'save', variantId: name, baseId: target.baseId, jobId: started.id, at: Date.now() });
      pollSoon();
    } catch (e) {
      setPending({ error: e instanceof Error ? e.message : String(e) });
    }
  };
  const cancel = () => {
    if (pending.jobId) void api.cancel(pending.jobId).catch(() => undefined);
    setPending({});
  };
  const select = (cell: { mission: string; difficulty: Difficulty }) => navigate({ mission: cell.mission, difficulty: cell.difficulty }, { replace: true });
  const clear = () => navigate({ clear: ['mission', 'difficulty'] }, { replace: true });

  // ------------------------------------------------------------------ gates: no run, run not there yet
  if (!experiments.length)
    return <EmptyState title={VERSUCH.noRunTitle} text={VERSUCH.noRunText} action={<Button variant="primary" onClick={() => requestNewRun('overview')}>{WORD.startRun}</Button>} />;
  if (!run || !axes || !scope || !plan) {
    const known = !!route.run && experiments.some((e) => e.id === route.run);
    if (route.run && !known && experiments.length) return <EmptyState title={VERSUCH.runMissingTitle(route.run)} text={VERSUCH.runMissingText} action={<Button variant="primary" onClick={() => navigate({ view: 'laeufe' })}>{VERSUCH.openRuns}</Button>} />;
    return <LoadingState text={VERSUCH.loadingRun} />;
  }

  const failed = !!job && (job.state === 'failed' || job.state === 'cancelled');
  const title = waiting ? VERSUCH.titleMeasuring : resultReady && pairing ? answerOf(pairing.rows) : items.length ? VERSUCH.titleReady : VERSUCH.titleEmpty;
  const canMeasure = (plan.kind === 'measure' || plan.kind === 'players') && !waiting;
  const note = measureNote(plan);
  const earlier = loadVariants().filter((s) => experiments.some((e) => e.id === s.id) && experiments.some((e) => e.id === s.base));
  const firstEnemyDifficulty = items.find((i) => i.id.startsWith('enemy:'))?.id.split(':')[1] as Difficulty | undefined;
  const missions = axes.nodes.map((id) => ({ id, name: mission(id) }));
  const causeHref = selectedRow && causeRun ? hrefFor({ view: 'ursache', run: causeRun, mission: selectedRow.mission, difficulty: selectedRow.difficulty, player: causePlayer ?? selectedRow.after.cell.axes.player }) : undefined;

  return (
    <>
      <ToolbarSlot>{items.length > 0 && <Button onClick={() => setSheet({ kind: 'edit' })}>{VERSUCH.addChange}</Button>}</ToolbarSlot>
      <VersuchInspector row={selectedRow} hasResult={resultReady} missionName={mission} causeHref={causeHref} />

      <div class="vs">
        <h1 class="t-large vs-title" aria-live="polite">
          {title}
        </h1>

        <ChangeList items={items} measured={resultReady ? resultDescriptions : []} onOpen={(group) => setSheet({ kind: 'edit', group })} onRemove={(id) => update((d) => removeChange(d, id))} onAdd={() => setSheet({ kind: 'edit' })} />

        {items.length > 0 && (
          <>
            <Disclosure title={VERSUCH.scope} summary={scopeSummary(scope, axes, player)}>
              <ScopeEditor scope={scope} axes={axes} missionName={mission} playerLabel={player} onChange={(next) => update((d) => ({ ...d, scope: next }))} />
            </Disclosure>
            <div class="vs-measure">
              <Button variant="primary" disabled={!canMeasure} aria-describedby="vs-measure-note" onClick={() => void measure(plan)}>
                {waiting ? VERSUCH.measuring : VERSUCH.measure}
              </Button>
              <div class="vs-measure-note t-caption" id="vs-measure-note">
                {note.errors.length > 0 ? (
                  <ul class="vs-errors" role="alert">
                    {note.errors.map((e) => (
                      <li key={e}>{e}</li>
                    ))}
                  </ul>
                ) : (
                  note.text
                )}
              </div>
            </div>
          </>
        )}

        {waiting && !failed && <MeasureStatus job={job} onCancel={cancel} />}
        {(failed || pending.error) && (
          <ErrorState title={VERSUCH.measureFailedTitle} message={pending.error ?? (job?.state === 'cancelled' ? VERSUCH.cancelled : (job?.error ?? ''))} onRetry={() => void measure(plan)} />
        )}

        {resultLoading && <LoadingState text={VERSUCH.loadingResult} />}
        {resultError && <ErrorState title={VERSUCH.resultFailedTitle} message={resultError.message} onRetry={resultError.reload} />}
        {resultReady && pairing && changes && layout && !pairing.rows.length && <EmptyState title={VERSUCH.noPairsTitle} text={VERSUCH.noPairsText} />}
        {resultReady && pairing && changes && layout && pairing.rows.length > 0 && (
          <>
            {!draftMatches && <p class="vr-note">{VERSUCH.resultStale}</p>}
            <ResultPanel
              pairing={pairing}
              layout={layout}
              missionName={mission}
              selected={selected}
              onSelect={select}
              onClear={clear}
              changes={changes}
              descriptions={resultDescriptions}
              balance={content.data?.balance}
              mixedState={mixedState}
              canSave={target.kind === 'variant' && !!variantId && isScratch(variantId)}
              onSave={() => setSheet({ kind: 'save' })}
              runsHref={hrefFor({ view: 'laeufe' })}
            />
          </>
        )}

        {earlier.length > 0 && (
          <Disclosure title={VERSUCH.earlierTitle} summary={String(earlier.length)}>
            {earlier.map((s) => (
              <ListRow key={s.id} href={hrefFor({ run: s.base, extra: variantExtra(s.id) })} title={s.id} subtitle={s.base} trailing={new Date(s.at).toLocaleDateString('de-DE')} />
            ))}
          </Disclosure>
        )}
      </div>

      {sheet?.kind === 'edit' && (
        <ChangeSheet
          {...(sheet.group ? { group: sheet.group } : {})}
          draft={draft}
          update={update}
          meta={meta}
          balance={content.data?.balance}
          missions={missions}
          scopePlayer={scope.player}
          initialDifficulty={firstEnemyDifficulty ?? route.difficulty ?? scope.difficulties[0] ?? 'hard'}
          initialMission={route.mission ?? scope.missions[0]}
          inRun={(profile) => runHasPlayer(run.exp, profile)}
          onClose={() => setSheet(undefined)}
        />
      )}
      {sheet?.kind === 'save' && <SaveSheet existing={experiments.map((e) => e.id)} onSave={(name) => void save(name)} onClose={() => setSheet(undefined)} />}
    </>
  );
}

/** The one line under "Messen": what it will do, or what is missing. */
function measureNote(plan: Plan): { text: string; errors: string[] } {
  if (plan.kind === 'blocked') {
    if (plan.errors.length) return { text: '', errors: plan.errors };
    if (plan.noChange) return { text: VERSUCH.needChange, errors: [] };
    if (plan.problem?.kind === 'noCells') return { text: VERSUCH.noCells, errors: [] };
    if (plan.problem?.kind === 'tooMany') return { text: VERSUCH.tooMany(plan.problem.battles, plan.problem.max), errors: [] };
    return { text: '', errors: [] };
  }
  if (plan.kind === 'players') return { text: VERSUCH.playerInRun, errors: [] };
  return { text: VERSUCH.cost(plan.cost.cells, plan.cost.battles), errors: [] };
}
