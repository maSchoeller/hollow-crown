/** Inspector of the Läufe view: the run all views show, in at most four numbers and its scope in words. */
import type { ActiveRun } from '../../shell/contract';
import { InspectorSlot } from '../../shell/slots';
import { durationWords, scopeWords } from '../../model/laeufe';
import { LAEUFE } from '../../strings/laeufe';
import { num } from '../../strings/shared';
import { Button, ButtonLink } from '../../ui/Button';
import { Metrics } from '../../ui/Metric';
import type { LabMeta } from '../../../../lab/balanceApi';

export interface RunInspectorProps {
  run: ActiveRun | undefined;
  meta: LabMeta;
  lageHref: string;
  /** the Kampf picker for this run */
  kampfHref: string;
  busy: boolean;
  onRecompute: () => void;
}

export function RunInspector({ run, meta, lageHref, kampfHref, busy, onRecompute }: RunInspectorProps) {
  if (!run) {
    return (
      <InspectorSlot>
        <p class="t-muted lf-insp-empty">{LAEUFE.inspectorEmpty}</p>
      </InspectorSlot>
    );
  }
  const { entry, exp, stale } = run;
  const items = [
    { value: num(entry.cells, 0), label: LAEUFE.metricCells },
    { value: num(entry.runs, 0), label: LAEUFE.metricRuns },
    { value: num(entry.cells * entry.runs, 0), label: LAEUFE.metricBattles },
    { value: durationWords(exp.startedAt, exp.finishedAt), label: LAEUFE.metricDuration },
  ];
  return (
    <InspectorSlot>
      <div class="lf-insp">
        <p class="t-caption t-muted">{LAEUFE.inspectorTitle}</p>
        <h2 class="t-title lf-insp-title">{entry.title}</h2>
        <p class="t-muted">{stale ? LAEUFE.inspectorStale : LAEUFE.inspectorCurrent}</p>
        <Metrics items={items} variant="grid" />
        <dl class="lf-insp-scope">
          {scopeWords(exp, meta).map((l) => (
            <div key={l.label} class="lf-insp-line">
              <dt class="t-caption t-muted">{l.label}</dt>
              <dd>{l.value}</dd>
            </div>
          ))}
        </dl>
        <div class="lf-insp-actions">
          {stale && (
            <Button variant="primary" block disabled={busy} onClick={onRecompute}>
              {busy ? LAEUFE.recomputing : LAEUFE.recompute}
            </Button>
          )}
          <ButtonLink variant="secondary" block href={lageHref}>
            {LAEUFE.openLage}
          </ButtonLink>
          <ButtonLink variant="secondary" block href={kampfHref}>
            {LAEUFE.openKampf}
          </ButtonLink>
        </div>
      </div>
    </InspectorSlot>
  );
}
