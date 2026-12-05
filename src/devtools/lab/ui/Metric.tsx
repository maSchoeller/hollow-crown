import type { ComponentChildren } from 'preact';
import './metric.css';

export interface MetricItem {
  /** the number with its unit, already formatted ("87 %", "1,2") */
  value: string;
  label: string;
  /** one short note under the label ("Ziel 85–100 %") */
  note?: string;
}

export function Metric({ value, label, note }: MetricItem) {
  return (
    <div class="metric">
      <b class="metric-value">{value}</b>
      <span class="metric-label">{label}</span>
      {note && <span class="metric-note">{note}</span>}
    </div>
  );
}

/** At most four metrics: `grid` (2 x 2, inspector) or `strip` (one row, detail heads). */
export function Metrics({ items, variant = 'grid' }: { items: MetricItem[]; variant?: 'grid' | 'strip' }): ComponentChildren {
  return (
    <div class={`metrics metrics-${variant}`}>
      {items.slice(0, 4).map((m) => (
        <Metric key={m.label} {...m} />
      ))}
    </div>
  );
}
