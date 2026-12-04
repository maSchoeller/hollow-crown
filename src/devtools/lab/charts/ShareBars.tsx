/** Horizontal bars with a label and a value text on each row (side objectives, defeat reasons). */
export interface ShareRow {
  label: string;
  /** 0..1 */
  share: number;
  value: string;
  title?: string;
}

export function ShareBars({ rows }: { rows: ShareRow[] }) {
  if (!rows.length) return <p class="muted">–</p>;
  return (
    <ul class="sharebars">
      {rows.map((r) => (
        <li key={r.label} title={r.title}>
          <span class="sharebars-label">{r.label}</span>
          <span class="sharebars-track" aria-hidden="true">
            <span class="sharebars-fill" style={{ width: `${Math.max(2, Math.min(1, r.share) * 100)}%` }} />
          </span>
          <span class="sharebars-value">{r.value}</span>
        </li>
      ))}
    </ul>
  );
}
