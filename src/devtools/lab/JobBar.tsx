/** The running or last job of the lab: progress bar with the cell it plays, cancel, error. */
import { useEffect, useState } from 'preact/hooks';
import { isFinished, type JobInfo } from '../../lab/balanceApi';
import { api, jobsResource, pollSoon, startJobPolling, useResource } from './data';
import { num } from './format';
import { T } from './text';

export function JobBar() {
  const jobs = useResource(jobsResource);
  const [dismissed, setDismissed] = useState<string[]>([]);
  useEffect(startJobPolling, []);
  const runs = (jobs.data ?? []).filter((j) => j.kind === 'run');
  const active = runs.filter((j) => !isFinished(j.state));
  const last: JobInfo | undefined = runs.find((j) => isFinished(j.state) && (j.state === 'failed') && !dismissed.includes(j.id));
  const job = active.find((j) => j.state === 'running') ?? active[0] ?? last;
  if (!job) return null;
  const p = job.progress;
  const share = p && p.total ? p.done / p.total : 0;
  return (
    <div class={`jobbar${job.state === 'failed' ? ' jobbar-failed' : ''}`} role="status" aria-live="polite">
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
