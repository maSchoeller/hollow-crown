/** One stored run in the list: select it (it becomes the run all views show), see its state, recompute it when it is stale. */
import type { ExperimentListEntry } from '../../../../lab/balanceApi';
import { LAEUFE } from '../../strings/laeufe';
import { Button } from '../../ui/Button';

export interface RunRowProps {
  entry: ExperimentListEntry;
  stale: boolean;
  /** the run all views show */
  selected: boolean;
  /** "heute, 10:33" */
  when: string;
  /** a recompute of this run is being started */
  busy: boolean;
  onSelect: () => void;
  onRecompute: () => void;
}

export function RunRow({ entry, stale, selected, when, busy, onSelect, onRecompute }: RunRowProps) {
  return (
    <li class={`lf-run${selected ? ' lf-run-selected' : ''}`}>
      <button type="button" class="lf-run-main" onClick={onSelect} {...(selected ? { 'aria-current': 'true' as const } : {})}>
        <span class="lf-run-title">
          {entry.title}
          {selected && <span class="lf-run-shown">{LAEUFE.shown}</span>}
        </span>
        <span class="lf-run-sub">
          {LAEUFE.cellsAndRuns(entry.cells, entry.runs)}
          {when && ` · ${when}`}
        </span>
      </button>
      <span class="lf-run-side">
        <span class={`lf-run-state${stale ? ' lf-run-state-stale' : ''}`}>{stale ? LAEUFE.stale : LAEUFE.current}</span>
        {stale && (
          <Button variant="text" disabled={busy} onClick={onRecompute} aria-label={LAEUFE.recomputeRun(entry.title)}>
            {busy ? LAEUFE.recomputing : LAEUFE.recompute}
          </Button>
        )}
      </span>
    </li>
  );
}
