/** The small charts of the Ursache detail rows, drawn in the lab's tokens: bars, the round distribution and the win rate with its interval. */
import { NUMBERS } from '../../strings/ursache';
import { pct } from '../../format';
import './charts.css';

export interface BarRow {
  label: string;
  /** 0..1 */
  share: number;
  value: string;
}

/** Horizontal bars with a label on the left and a value on the right (side objectives, who falls). */
export function Bars({ rows }: { rows: BarRow[] }) {
  return (
    <ul class="uc-bars">
      {rows.map((r) => (
        <li key={r.label} class="uc-bars-row">
          <span class="uc-bars-label">{r.label}</span>
          <span class="uc-bars-track" aria-hidden="true">
            <span class="uc-bars-fill" style={{ width: `${Math.max(2, Math.min(1, r.share) * 100)}%` }} />
          </span>
          <span class="uc-bars-value">{r.value}</span>
        </li>
      ))}
    </ul>
  );
}

const W = 480;
const H = 120;
const PAD_X = 8;
const PAD_TOP = 16;
const PAD_BOTTOM = 24;

/** One bar per round with the count above it; the round with the most (or the median) is marked in the accent. */
export function RoundBars({ dist, mark, unit, subject, empty, caption }: { dist: Record<string, number>; mark: number | null; unit: string; subject: string; empty: string; caption?: string }) {
  const keys = Object.keys(dist).map(Number).sort((a, b) => a - b);
  if (!keys.length) return <p class="t-muted">{empty}</p>;
  const lo = keys[0]!;
  const hi = keys[keys.length - 1]!;
  const rounds = Array.from({ length: hi - lo + 1 }, (_, i) => lo + i);
  const max = Math.max(...Object.values(dist));
  const slot = (W - PAD_X * 2) / rounds.length;
  const bar = Math.min(24, slot - 4);
  const label = `${unit} ${subject}: ${rounds.map((r) => `${r}: ${dist[r] ?? 0}`).join(', ')}`;
  return (
    <>
    <svg class="uc-rounds" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label}>
      <title>{label}</title>
      {rounds.map((r, i) => {
        const n = dist[r] ?? 0;
        const h = n ? Math.max(3, ((H - PAD_TOP - PAD_BOTTOM) * n) / max) : 0;
        const cx = PAD_X + slot * i + slot / 2;
        return (
          <g key={r} class={r === mark ? 'uc-rounds-mark' : ''}>
            {n > 0 && <rect class="uc-rounds-bar" x={cx - bar / 2} y={H - PAD_BOTTOM - h} width={bar} height={h} rx={3} />}
            {n > 0 && (
              <text class="uc-svg-text" x={cx} y={H - PAD_BOTTOM - h - 4} text-anchor="middle">
                {n}
              </text>
            )}
            <text class="uc-svg-text uc-rounds-x" x={cx} y={H - 6} text-anchor="middle">
              {r}
            </text>
          </g>
        );
      })}
      <line class="uc-svg-axis" x1={PAD_X} x2={W - PAD_X} y1={H - PAD_BOTTOM} y2={H - PAD_BOTTOM} />
    </svg>
    {caption && <p class="t-caption t-muted">{caption}</p>}
    </>
  );
}

/** The win rate on a 0 to 100 % axis: the target as a band, the interval as a whisker, the rate as a dot. */
export function WinInterval({ rate, ci, winMin, winMax, target }: { rate: number; ci: [number, number]; winMin?: number; winMax?: number; target?: string }) {
  const w = 480;
  const h = 40;
  const x = (v: number) => 8 + v * (w - 16);
  const mid = 14;
  const hasBand = winMin !== undefined || winMax !== undefined;
  const lo = winMin ?? 0;
  const hi = winMax ?? 1;
  const text = NUMBERS.intervalAxis(pct(rate), ci[0], ci[1], target);
  return (
    <svg class="uc-interval" viewBox={`0 0 ${w} ${h}`} role="img" aria-label={text}>
      <title>{text}</title>
      {hasBand && <rect class="uc-interval-band" x={x(lo)} y={mid - 10} width={Math.max(2, x(hi) - x(lo))} height={20} rx={4} />}
      <line class="uc-svg-axis" x1={x(0)} x2={x(1)} y1={mid} y2={mid} />
      <line class="uc-interval-whisker" x1={x(ci[0])} x2={x(ci[1])} y1={mid} y2={mid} />
      <line class="uc-interval-whisker" x1={x(ci[0])} x2={x(ci[0])} y1={mid - 5} y2={mid + 5} />
      <line class="uc-interval-whisker" x1={x(ci[1])} x2={x(ci[1])} y1={mid - 5} y2={mid + 5} />
      <circle class="uc-interval-dot" cx={x(rate)} cy={mid} r={5} />
      {[0, 0.5, 1].map((v) => (
        <text key={v} class="uc-svg-text" x={x(v)} y={h - 2} text-anchor={v === 0 ? 'start' : v === 1 ? 'end' : 'middle'}>
          {Math.round(v * 100)} %
        </text>
      ))}
    </svg>
  );
}
