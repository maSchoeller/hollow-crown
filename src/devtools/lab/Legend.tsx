/** Status legend: every colour with its icon and word; also the filter-free key of the traffic light. */
import { statusInfo, STATUS_ORDER, type StatusKey } from './status';
import { Tip } from './Tip';

export function StatusBadge({ status, small }: { status: StatusKey; small?: boolean }) {
  const s = statusInfo(status);
  return (
    <span class={`badge st-${s.key}${small ? ' badge-small' : ''}`}>
      <span class="badge-icon" aria-hidden="true">
        {s.icon}
      </span>
      {s.word}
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
