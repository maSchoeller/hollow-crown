/** A button that starts a run through the dev API and shows its progress right next to it (the job bar above shows it too). */
import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import { isFinished, type RunRequest } from '../../lab/balanceApi';
import { api, jobsResource, pollSoon, useResource } from './data';
import { num } from './format';
import { T } from './text';

export function RunStarter({ request, children, primary = true, onDone }: { request: RunRequest; children: ComponentChildren; primary?: boolean; onDone?: () => void }) {
  const jobs = useResource(jobsResource);
  const [jobId, setJobId] = useState<string | undefined>();
  const [error, setError] = useState('');
  const job = jobId ? jobs.data?.find((j) => j.id === jobId) : undefined;
  const active = !!jobId && (!job || !isFinished(job.state));
  const p = job?.progress;
  const share = p && p.total ? p.done / p.total : 0;
  const start = async () => {
    setError('');
    try {
      const j = await api.run(request);
      setJobId(j.id);
      pollSoon();
      onDone?.();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };
  return (
    <div class="runstarter">
      <button type="button" class={`btn${primary ? ' btn-primary' : ''}`} disabled={active} onClick={() => void start()}>
        {children}
      </button>
      {active && (
        <div class="runstarter-state" role="status" aria-live="polite">
          <progress max={1} value={job?.state === 'running' && p ? share : undefined} aria-label="Fortschritt" />
          <span class="muted small">
            {job?.state === 'queued' ? `wartet in der Schlange (Platz ${job.position ?? 1})` : p ? `${num(share * 100, 0)} % · ${p.cell}` : 'startet …'}
          </span>
          {job && (
            <button type="button" class="btn btn-small" onClick={() => void api.cancel(job.id).then(pollSoon)}>
              {T.cancel}
            </button>
          )}
        </div>
      )}
      {job?.state === 'failed' && <p class="error small">Fehlgeschlagen: {job.error}</p>}
      {error && <p class="error small">{error}</p>}
    </div>
  );
}
