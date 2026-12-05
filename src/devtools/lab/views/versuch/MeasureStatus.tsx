/** The measurement in flight: a quiet progress line with the one action "Abbrechen". */
import type { JobInfo } from '../../../../lab/balanceApi';
import { jobPercent } from '../../model/versuchRun';
import { VERSUCH } from '../../strings/versuch';
import { Button } from '../../ui/Button';
import './status.css';

export function MeasureStatus({ job, onCancel }: { job: JobInfo | undefined; onCancel: () => void }) {
  const percent = jobPercent(job);
  const text = !job ? VERSUCH.starting : job.state === 'queued' ? VERSUCH.queued(job.position ?? 1) : VERSUCH.progress(percent);
  return (
    <div class="vst" role="status" aria-live="polite" aria-busy="true">
      <progress class="vst-bar" max={1} value={job?.state === 'running' ? percent / 100 : 0} aria-label={VERSUCH.measuring} />
      <span class="vst-text">{text}</span>
      <Button variant="text" onClick={onCancel}>
        {VERSUCH.cancelMeasure}
      </Button>
    </div>
  );
}
