/** Status legend: every colour with its icon and word; also the filter-free key of the traffic light. */
import { statusInfo, STATUS_ORDER, type StatusKey } from './status';
import { Tip } from './Tip';

/** `uncertain` (too hard / too easy while the interval crosses a corridor bound): word with "?" and a dashed border. */
export function StatusBadge({ status, small, uncertain }: { status: StatusKey; small?: boolean; uncertain?: boolean }) {
  const s = statusInfo(status);
  const doubt = !!uncertain && (status === 'tooHard' || status === 'tooEasy');
  return (
    <span class={`badge st-${s.key}${small ? ' badge-small' : ''}${doubt ? ' badge-doubt' : ''}`} title={doubt ? 'Unsicher: das Intervall der Siegquote schneidet eine Korridor-Grenze.' : undefined}>
      <span class="badge-icon" aria-hidden="true">
        {s.icon}
      </span>
      {s.word}
      {doubt ? <span aria-label="unsicher"> ?</span> : null}
    </span>
  );
}

export function Legend({ keys = STATUS_ORDER }: { keys?: StatusKey[] }) {
  return (
    <ul class="legend" aria-label="Legende der Ampel">
      {keys.map((k) => (
        <li key={k}>
          <Tip text={statusInfo(k).help} wide>
            <StatusBadge status={k} small />
          </Tip>
        </li>
      ))}
    </ul>
  );
}
