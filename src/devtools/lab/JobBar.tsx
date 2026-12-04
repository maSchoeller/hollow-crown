/** The running or last job of the lab: progress bar with the cell it plays, cancel, error. */
import { useEffect, useState } from 'preact/hooks';
import { isFinished, type JobInfo } from '../../lab/balanceApi';
import { api, jobsResource, pollSoon, startJobPolling, useResource } from './data';
import { num } from './format';
import { href } from './router';
import { T } from './text';

const PAGE_START = new Date().toISOString();

export function JobBar() {
  const jobs = useResource(jobsResource);
  const [dismissed, setDismissed] = useState<string[]>([]);
  useEffect(startJobPolling, []);
  const runs = (jobs.data ?? []).filter((j) => j.kind === 'run');
  const active = runs.filter((j) => !isFinished(j.state));
  // finished since this page was opened (older jobs of the server session are not news), newest first
  const last: JobInfo | undefined = runs.find((j) => isFinished(j.state) && !dismissed.includes(j.id) && (j.finishedAt ?? '') >= PAGE_START);
  const job = active.find((j) => j.state === 'running') ?? active[0] ?? last;
  if (!job) return null;
  const p = job.progress;
  const share = p && p.total ? p.done / p.total : 0;
  return (
    <div class={`jobbar${job.state === 'failed' ? ' jobbar-failed' : job.state === 'done' ? ' jobbar-done' : ''}`} role="status" aria-live="polite">
      <div class="jobbar-text">
        <strong>{job.title}</strong>
        {job.state === 'queued' && <span class="muted"> · wartet in der Schlange (Platz {job.position ?? 1})</span>}
        {job.state === 'running' && (
          <span class="muted">
            {' '}
            · {p ? `${num(share * 100, 0)} % · Zelle ${p.cellsDone} von ${p.cellsTotal}: ${p.cell}` : 'startet …'}
          </span>
        )}
        {job.state === 'failed' && <span class="error"> · fehlgeschlagen: {job.error}</span>}
        {job.state === 'cancelled' && <span class="muted"> · abgebrochen</span>}
        {job.state === 'done' && (
          <span>
            {' '}
            · ✓ fertig{job.experimentId ? <>: <a href={href('uebersicht', [job.experimentId])}>„{job.experimentId}“ öffnen →</a></> : ''}
          </span>
        )}
        {active.length > 1 && <span class="muted"> · +{active.length - 1} weitere in der Schlange</span>}
      </div>
      {job.state === 'running' && <progress max={1} value={p ? share : undefined} aria-label="Fortschritt des Laufs" />}
      {isFinished(job.state) ? (
        <button type="button" class="btn btn-small" onClick={() => setDismissed([...dismissed, job.id])}>
          {T.close}
        </button>
      ) : (
        <button
          type="button"
          class="btn btn-small"
          onClick={() => {
            void api.cancel(job.id).then(pollSoon);
          }}
        >
          {T.cancel}
        </button>
      )}
    </div>
  );
}
