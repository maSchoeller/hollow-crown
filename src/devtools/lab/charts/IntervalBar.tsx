/** Win rate on a 0–100 % axis: the corridor as a band, the Wilson interval as a whisker, the rate as a dot. Axis, band and whisker are labelled for screen readers. */
import { pct, pctRange } from '../format';

export function IntervalBar({ rate, ci, winMin, winMax, width = 200, label = 'Siegquote' }: { rate: number; ci: [number, number]; winMin?: number; winMax?: number; width?: number; label?: string }) {
  const x = (v: number) => 4 + v * (width - 8);
  const h = 16;
  const lo = winMin ?? 0;
  const hi = winMax ?? 1;
  const corridor = winMin !== undefined || winMax !== undefined;
  const text = `${label} ${pct(rate)}, Intervall ${pctRange(ci[0], ci[1])}${corridor ? `, Korridor ${pctRange(lo, hi)}` : ''}`;
  return (
    <svg class="interval" viewBox={`0 0 ${width} ${h}`} width="100%" height={h} role="img" aria-label={text}>
      <title>{text}</title>
      <line x1={x(0)} x2={x(1)} y1={h / 2} y2={h / 2} class="interval-axis" />
      {corridor && <rect x={x(lo)} y={2} width={Math.max(2, x(hi) - x(lo))} height={h - 4} rx={3} class="interval-band" />}
      <line x1={x(ci[0])} x2={x(ci[1])} y1={h / 2} y2={h / 2} class="interval-whisker" />
      <line x1={x(ci[0])} x2={x(ci[0])} y1={h / 2 - 4} y2={h / 2 + 4} class="interval-whisker" />
      <line x1={x(ci[1])} x2={x(ci[1])} y1={h / 2 - 4} y2={h / 2 + 4} class="interval-whisker" />
      <circle cx={x(rate)} cy={h / 2} r={3.5} class="interval-dot" />
    </svg>
  );
}
