/** A run that is computing or waiting: title, progress bar, where it is, and "Abbrechen". */
import type { JobLine } from '../../model/laeufe';
import { LAEUFE } from '../../strings/laeufe';
import { Button } from '../../ui/Button';

export function JobRow({ job, onCancel }: { job: JobLine; onCancel: () => void }) {
  return (
    <li class="lf-run lf-job">
      <div class="lf-job-main" role="status" aria-live="polite">
        <span class="lf-run-title">
          {job.title}
          <span class="lf-run-shown">{job.state === 'running' ? (job.percent !== undefined ? LAEUFE.jobPercent(job.percent) : LAEUFE.running) : LAEUFE.queued}</span>
        </span>
        {job.state === 'running' && <progress class="lf-job-bar" max={100} aria-label={LAEUFE.progressLabel} {...(job.percent !== undefined ? { value: job.percent } : {})} />}
        <span class="lf-run-sub">{job.detail}</span>
      </div>
      <span class="lf-run-side">
        <Button variant="text" onClick={onCancel} aria-label={LAEUFE.cancelRun(job.title)}>
          {LAEUFE.cancel}
        </Button>
      </span>
    </li>
  );
}
