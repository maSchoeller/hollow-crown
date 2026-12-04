/** Before/after win rate on one 0-100 % axis: baseline = hollow circle, variant = filled square, both with their Wilson whisker; the corridor as a band. */
import { pct, pctRange } from '../format';

export function PairBar({ a, b, winMin, winMax, width = 220 }: { a: { rate: number; ci: [number, number] }; b: { rate: number; ci: [number, number] }; winMin?: number; winMax?: number; width?: number }) {
  const x = (v: number) => 4 + v * (width - 8);
  const h = 30;
  const text = `Siegquote Basis ${pct(a.rate)} (Intervall ${pctRange(a.ci[0], a.ci[1])}), Variante ${pct(b.rate)} (Intervall ${pctRange(b.ci[0], b.ci[1])})${winMin !== undefined || winMax !== undefined ? `, Korridor ${pctRange(winMin ?? 0, winMax ?? 1)}` : ''}`;
  const whisker = (ci: [number, number], y: number) => (
    <g class="pair-whisker">
      <line x1={x(ci[0])} x2={x(ci[1])} y1={y} y2={y} />
      <line x1={x(ci[0])} x2={x(ci[0])} y1={y - 3} y2={y + 3} />
      <line x1={x(ci[1])} x2={x(ci[1])} y1={y - 3} y2={y + 3} />
    </g>
  );
  return (
    <svg class="pairbar" viewBox={`0 0 ${width} ${h}`} width="100%" height={h} role="img" aria-label={text}>
      <title>{text}</title>
      <line x1={x(0)} x2={x(1)} y1={h / 2} y2={h / 2} class="interval-axis" />
      {(winMin !== undefined || winMax !== undefined) && <rect x={x(winMin ?? 0)} y={1} width={Math.max(2, x(winMax ?? 1) - x(winMin ?? 0))} height={h - 2} rx={3} class="interval-band" />}
      {whisker(a.ci, 9)}
      {whisker(b.ci, 21)}
      <line x1={x(a.rate)} x2={x(b.rate)} y1={9} y2={21} class="pair-link" />
      <circle cx={x(a.rate)} cy={9} r={4} class="pair-a" />
      <rect x={x(b.rate) - 4} y={17} width={8} height={8} class="pair-b" />
    </svg>
  );
}
