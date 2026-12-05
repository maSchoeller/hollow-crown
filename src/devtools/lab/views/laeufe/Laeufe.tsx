/**
 * The Läufe view: what was measured and what is computing. One sentence on top, the running jobs, the stored runs (select one to make it
 * the run all views show, "Neu rechnen" when stale), the inspector with the shown run. "Lauf starten" is the toolbar button of the shell
 * (sheet in `RunSheet.tsx`); the status chip polls the jobs itself.
 */
import { useState } from 'preact/hooks';
import type { ExperimentListEntry } from '../../../../lab/balanceApi';
import { api, experimentResource, jobsResource, pollSoon, useResource } from '../../data';
import { activeJobs, answerLine, failedJob, newestFirst, recomputeRequest, runStatus, shownCaption, summarize, whenWords } from '../../model/laeufe';
import { requestNewRun } from '../../requestRun';
import type { ViewProps } from '../../shell/contract';
import { LAEUFE } from '../../strings/laeufe';
import { WORD } from '../../strings/shared';
import { Button } from '../../ui/Button';
import { EmptyState } from '../../ui/States';
import { JobRow } from './JobRow';
import { RunInspector } from './RunInspector';
import { RunRow } from './RunRow';
import './laeufe.css';

interface Problem {
  title: string;
  message: string;
  retry?: () => void;
}

const messageOf = (e: unknown): string => (e instanceof Error ? e.message : String(e));

export function Laeufe({ experiments, meta, run, hrefFor, navigate }: ViewProps) {
  const jobs = useResource(jobsResource);
  const [busy, setBusy] = useState<string | undefined>();
  const [problem, setProblem] = useState<Problem | undefined>();

  const recompute = async (entry: ExperimentListEntry): Promise<void> => {
    setBusy(entry.id);
    setProblem(undefined);
    try {
      let req = recomputeRequest(entry, meta);
      if (!req) {
        const stored = experimentResource(entry.id);
        await stored.load();
        if (!stored.state.data) throw new Error(stored.state.error ?? LAEUFE.recomputeNeedsSpec);
        req = recomputeRequest(entry, meta, stored.state.data);
      }
      if (!req) throw new Error(LAEUFE.recomputeNeedsSpec);
      await api.run(req);
      pollSoon();
    } catch (e) {
      setProblem({ title: LAEUFE.actionFailed, message: messageOf(e), retry: () => void recompute(entry) });
    } finally {
      setBusy(undefined);
    }
  };
  const cancel = (id: string): void => {
    setProblem(undefined);
    api.cancel(id).then(pollSoon, (e: unknown) => setProblem({ title: LAEUFE.actionFailed, message: messageOf(e) }));
  };

  const list = jobs.data ?? [];
  const active = activeJobs(list);
  const failed = failedJob(list);
  const runs = newestFirst(experiments);
  const now = Date.now();
  const shownStatus = run ? runStatus(run.entry, meta) : undefined;
  const summary = summarize(runs, list, meta, shownStatus === 'stale' ? 'stale' : shownStatus === 'current' ? 'current' : undefined);

  return (
    <>
      <RunInspector run={run} meta={meta} lageHref={hrefFor({ view: 'lage' })} kampfHref={hrefFor({ view: 'kampf', ...(run ? { run: run.entry.id } : {}), from: 'laeufe' })} busy={!!run && busy === run.id} onRecompute={() => run && void recompute(run.entry)} />
      {!runs.length && !active.length ? (
        <EmptyState title={LAEUFE.emptyTitle} text={LAEUFE.emptyText} action={<Button variant="primary" onClick={() => requestNewRun('overview')}>{WORD.startRun}</Button>} />
      ) : (
        <div class="lf">
          <header class="lf-head">
            <h1 class="t-large">{answerLine(summary)}</h1>
            <p class="t-muted">{shownCaption(summary, run?.entry.title)}</p>
          </header>

          {problem && (
            <div class="lf-alert" role="alert">
              <div class="lf-alert-text">
                <strong>{problem.title}</strong>
                <span class="t-muted">{problem.message}</span>
              </div>
              {problem.retry && <Button onClick={problem.retry}>{WORD.retry}</Button>}
            </div>
          )}
          {failed && !problem && (
            <div class="lf-alert" role="alert">
              <div class="lf-alert-text">
                <strong>{LAEUFE.failedTitle}</strong>
                <span class="t-muted">{failed.error ?? failed.title}</span>
              </div>
              <Button onClick={() => requestNewRun()}>{WORD.startRun}</Button>
            </div>
          )}
          {jobs.status === 'error' && !jobs.data && (
            <div class="lf-alert" role="alert">
              <div class="lf-alert-text">
                <strong>{LAEUFE.jobsErrorTitle}</strong>
                <span class="t-muted">{jobs.error}</span>
              </div>
              <Button onClick={jobs.reload}>{WORD.retry}</Button>
            </div>
          )}
          {(jobs.status === 'loading' || jobs.status === 'idle') && !jobs.data && (
            <p class="t-muted" role="status" aria-busy="true">
              {LAEUFE.loadingJobs}
            </p>
          )}

          {active.length > 0 && (
            <section class="lf-section" aria-labelledby="laeufe-jobs">
              <h2 id="laeufe-jobs" class="t-caption t-muted lf-h">
                {LAEUFE.listRunning}
              </h2>
              <ul class="lf-list" aria-label={LAEUFE.jobsLabel}>
                {active.map((j) => (
                  <JobRow key={j.id} job={j} onCancel={() => cancel(j.id)} />
                ))}
              </ul>
            </section>
          )}

          {runs.length > 0 && (
            <section class="lf-section" aria-labelledby="laeufe-saved">
              <h2 id="laeufe-saved" class="t-caption t-muted lf-h">
                {LAEUFE.listSaved}
              </h2>
              <ul class="lf-list" aria-label={LAEUFE.listLabel}>
                {runs.map((e) => (
                  <RunRow key={e.id} entry={e} stale={runStatus(e, meta) === 'stale'} selected={e.id === run?.id} when={whenWords(e.finishedAt, now)} busy={busy === e.id} onSelect={() => navigate({ run: e.id })} onRecompute={() => void recompute(e)} />
                ))}
              </ul>
            </section>
          )}
        </div>
      )}
    </>
  );
}
