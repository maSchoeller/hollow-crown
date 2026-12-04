/**
 * Line chart for rates (0-100 %) over a few x positions: one line per series with a Wilson whisker at each point, an optional shaded
 * corridor band, markers for special x values (the expected level), direct labels at the line ends plus a legend, hover/keyboard
 * read-out. Hand-written SVG, no dependency. Series differ by colour, dash pattern AND marker shape, so colour is never the only signal.
 */
import { useId, useRef, useState } from 'preact/hooks';
import { pct, pctRange } from '../format';

export type MarkerShape = 'circle' | 'square' | 'triangle';

export interface LinePoint {
  x: number;
  /** 0..1 */
  y: number;
  /** Wilson interval */
  lo: number;
  hi: number;
  /** extra text lines of the read-out (downs, verdict, runs) */
  detail: string[];
  /** read-out value text; default: win rate with its interval */
  text?: string;
  /** not a measurement at the asked position (e.g. a clamped army): hollow marker with a ⚑ */
  hollow?: boolean;
}

export interface LineSeries {
  id: string;
  label: string;
  color: string;
  dash?: string;
  marker: MarkerShape;
  points: LinePoint[];
  /** fainter, thinner line for secondary series */
  minor?: boolean;
}

export interface XTick {
  x: number;
  label: string;
  /** second line under the label (e.g. "E−1") */
  sub?: string;
}

export interface LineChartProps {
  series: LineSeries[];
  xTicks: XTick[];
  /** vertical guide, e.g. the expected level */
  xMark?: { x: number; label: string };
  /** horizontal shaded band, e.g. the corridor of the selected difficulty */
  band?: { lo: number; hi: number; label: string };
  /** a band that changes along x (e.g. expected level ± tolerance per mission) */
  bandLine?: { label: string; points: Array<{ x: number; lo: number; hi: number }> };
  /** y range (default 0..1 as a rate) and how a tick is written; the chart height in viewBox units */
  yMin?: number;
  yMax?: number;
  yTicks?: number[];
  yFormat?: (v: number) => string;
  height?: number;
  /** false: no legend row above (small multiples) */
  legend?: boolean;
  /** false: no direct labels at the line ends */
  endLabels?: boolean;
  /** hide the whisker caps (values without interval) */
  noWhiskers?: boolean;
  xLabel: string;
  yLabel: string;
  /** title for the accessible description */
  title: string;
  /** a click on a point (or Enter on the focused column) */
  onPick?: (seriesId: string, x: number) => void;
}

const W = 880;
const M = { l: 58, r: 168, t: 18, b: 64 };

function Marker({ shape, cx, cy, color, size = 4.5, hollow }: { shape: MarkerShape; cx: number; cy: number; color: string; size?: number; hollow?: boolean }) {
  const common = hollow ? { fill: 'var(--panel)', stroke: color, 'stroke-width': 2 } : { fill: color, stroke: 'var(--panel)', 'stroke-width': 1.5 };
  if (shape === 'square') return <rect x={cx - size} y={cy - size} width={size * 2} height={size * 2} {...common} />;
  if (shape === 'triangle') return <polygon points={`${cx},${cy - size - 1} ${cx + size + 1},${cy + size} ${cx - size - 1},${cy + size}`} {...common} />;
  return <circle cx={cx} cy={cy} r={size} {...common} />;
}

/** Pushes label y positions apart (min gap), keeping order; clamps into [top, bottom]. */
export function spreadLabels(ys: number[], gap: number, top: number, bottom: number): number[] {
  const order = ys.map((y, i) => ({ y, i })).sort((a, b) => a.y - b.y);
  const out = order.map((o) => o.y);
  for (let k = 0; k < out.length; k++) out[k] = Math.max(out[k]!, k === 0 ? top : out[k - 1]! + gap);
  for (let k = out.length - 1; k >= 0; k--) out[k] = Math.min(out[k]!, k === out.length - 1 ? bottom : out[k + 1]! - gap);
  const res: number[] = [];
  order.forEach((o, k) => (res[o.i] = out[k]!));
  return res;
}

export function LineChart({ series, xTicks, xMark, band, bandLine, yMin = 0, yMax = 1, yTicks = [0, 0.25, 0.5, 0.75, 1], yFormat = (v) => `${Math.round(v * 100)} %`, height = 400, legend = true, endLabels = true, noWhiskers = false, xLabel, yLabel, title, onPick }: LineChartProps) {
  const H = height;
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState<number | undefined>();
  const xs = xTicks.map((t) => t.x);
  const x0 = Math.min(...xs);
  const x1 = Math.max(...xs);
  const px = (x: number) => M.l + ((x - x0) / Math.max(1, x1 - x0)) * (W - M.l - M.r);
  const py = (y: number) => M.t + (1 - (y - yMin) / (yMax - yMin)) * (H - M.t - M.b);
  const plotW = W - M.l - M.r;
  const step = xs.length > 1 ? plotW / (xs.length - 1) : plotW;
  const offset = (i: number) => (series.length > 1 ? (i - (series.length - 1) / 2) * Math.min(7, (step * 0.5) / series.length) : 0);

  const activeX = active !== undefined ? xs[active] : undefined;
  const ends = series.map((s) => s.points[s.points.length - 1]);
  const labelYs = spreadLabels(
    ends.map((p) => (p ? py(p.y) : 0)),
    15,
    M.t + 8,
    H - M.b - 4,
  );

  const move = (e: PointerEvent) => {
    const r = (e.currentTarget as SVGElement).getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * W;
    let best = 0;
    xs.forEach((v, i) => {
      if (Math.abs(px(v) - x) < Math.abs(px(xs[best]!) - x)) best = i;
    });
    setActive(best);
  };
  const key = (e: KeyboardEvent) => {
    if (e.key === 'ArrowRight') setActive(Math.min(xs.length - 1, (active ?? -1) + 1));
    else if (e.key === 'ArrowLeft') setActive(Math.max(0, (active ?? xs.length) - 1));
    else if (e.key === 'Escape') setActive(undefined);
    else return;
    e.preventDefault();
  };

  const here = active !== undefined ? series.map((s) => ({ s, p: s.points.find((p) => p.x === activeX) })) : [];
  const tipLeft = activeX !== undefined ? (px(activeX) / W) * 100 : 0;
  const tipFlip = activeX !== undefined && px(activeX) > W * 0.55;

  return (
    <div class="linechart" ref={box}>
      {legend && <ul class="linechart-legend" aria-label="Legende">
        {series.map((s) => (
          <li key={s.id}>
            <svg width="34" height="12" aria-hidden="true">
              <line x1="1" x2="33" y1="6" y2="6" stroke={s.color} stroke-width={s.minor ? 1.5 : 2.5} stroke-dasharray={s.dash} />
              <Marker shape={s.marker} cx={17} cy={6} color={s.color} size={3.5} />
            </svg>
            {s.label}
          </li>
        ))}
        {band && (
          <li>
            <svg width="34" height="12" aria-hidden="true">
              <rect x="1" y="1" width="32" height="10" class="linechart-band" />
            </svg>
            {band.label}
          </li>
        )}
        {bandLine && (
          <li>
            <svg width="34" height="12" aria-hidden="true">
              <rect x="1" y="1" width="32" height="10" class="linechart-band" />
            </svg>
            {bandLine.label}
          </li>
        )}
      </ul>}
      <div class="linechart-plot">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          width="100%"
          role="group"
          aria-labelledby={`${id}-t`}
          tabIndex={0}
          onPointerMove={move}
          onPointerLeave={() => setActive(undefined)}
          onKeyDown={key}
          onBlur={() => setActive(undefined)}
        >
          <title id={`${id}-t`}>{title}. Pfeiltasten wählen eine Stufe; darunter steht eine Tabelle mit allen Werten.</title>
          {yTicks.map((v) => (
            <g key={v}>
              <line x1={M.l} x2={W - M.r} y1={py(v)} y2={py(v)} class="linechart-grid" />
              <text x={M.l - 8} y={py(v) + 4} text-anchor="end" class="linechart-tick">
                {yFormat(v)}
              </text>
            </g>
          ))}
          {band && (
            <g>
              <rect x={M.l} y={py(band.hi)} width={plotW} height={Math.max(2, py(band.lo) - py(band.hi))} class="linechart-band" />
              <text x={M.l + 6} y={py(band.hi) + 13} class="linechart-bandtext">
                {band.label}
              </text>
            </g>
          )}
          {bandLine && bandLine.points.length > 0 && (
            <polygon
              class="linechart-band"
              points={[...bandLine.points.map((p) => `${px(p.x)},${py(p.hi)}`), ...[...bandLine.points].reverse().map((p) => `${px(p.x)},${py(p.lo)}`)].join(' ')}
            />
          )}
          {xMark && (
            <g>
              <line x1={px(xMark.x)} x2={px(xMark.x)} y1={M.t} y2={H - M.b} class="linechart-mark" />
              <text x={px(xMark.x)} y={M.t - 5} text-anchor="middle" class="linechart-marktext">
                {xMark.label}
              </text>
            </g>
          )}
          {xTicks.map((t) => (
            <g key={t.x}>
              <text x={px(t.x)} y={H - M.b + 18} text-anchor="middle" class="linechart-tick linechart-xtick">
                {t.label}
              </text>
              {t.sub && (
                <text x={px(t.x)} y={H - M.b + 32} text-anchor="middle" class="linechart-sub">
                  {t.sub}
                </text>
              )}
            </g>
          ))}
          {xLabel && (
            <text x={M.l + plotW / 2} y={H - 8} text-anchor="middle" class="linechart-axis">
              {xLabel}
            </text>
          )}
          <text transform={`translate(14 ${M.t + (H - M.t - M.b) / 2}) rotate(-90)`} text-anchor="middle" class="linechart-axis">
            {yLabel}
          </text>
          {activeX !== undefined && <line x1={px(activeX)} x2={px(activeX)} y1={M.t} y2={H - M.b} class="linechart-cross" />}
          {series.map((s, si) => (
            <g key={s.id} class={s.minor ? 'linechart-minor' : ''}>
              <polyline points={s.points.map((p) => `${px(p.x) + offset(si)},${py(p.y)}`).join(' ')} fill="none" stroke={s.color} stroke-width={s.minor ? 1.5 : 2.5} stroke-dasharray={s.dash} stroke-linejoin="round" />
              {s.points.map((p) => (
                <g key={p.x} class="linechart-pt" onClick={() => onPick?.(s.id, p.x)} style={onPick ? { cursor: 'pointer' } : undefined}>
                  {!noWhiskers && (
                    <>
                      <line x1={px(p.x) + offset(si)} x2={px(p.x) + offset(si)} y1={py(p.lo)} y2={py(p.hi)} stroke={s.color} stroke-width="1.5" opacity="0.75" />
                      <line x1={px(p.x) + offset(si) - 3} x2={px(p.x) + offset(si) + 3} y1={py(p.lo)} y2={py(p.lo)} stroke={s.color} stroke-width="1.5" opacity="0.75" />
                      <line x1={px(p.x) + offset(si) - 3} x2={px(p.x) + offset(si) + 3} y1={py(p.hi)} y2={py(p.hi)} stroke={s.color} stroke-width="1.5" opacity="0.75" />
                    </>
                  )}
                  <Marker shape={s.marker} cx={px(p.x) + offset(si)} cy={py(p.y)} color={s.color} size={activeX === p.x ? 5.5 : 4.5} {...(p.hollow ? { hollow: true } : {})} />
                  {p.hollow && (
                    <text x={px(p.x) + offset(si) + 8} y={py(p.y) - 8} class="linechart-axis" aria-hidden="true">
                      ⚑
                    </text>
                  )}
                </g>
              ))}
            </g>
          ))}
          {endLabels && series.map((s, i) => {
            const p = ends[i];
            if (!p) return null;
            const ly = labelYs[i]!;
            return (
              <g key={`l-${s.id}`} class="linechart-endlabel">
                <line x1={px(p.x) + offset(i) + 7} x2={W - M.r + 8} y1={py(p.y)} y2={ly - 4} class="linechart-lead" />
                <circle cx={W - M.r + 14} cy={ly - 4} r="4" fill={s.color} />
                <text x={W - M.r + 22} y={ly} class="linechart-label">
                  {s.label}
                </text>
              </g>
            );
          })}
        </svg>
        {activeX !== undefined && (
          <div class={`linechart-tip${tipFlip ? ' linechart-tip-left' : ''}`} style={{ left: `${tipLeft}%` }} role="status">
            <strong>{xTicks.find((t) => t.x === activeX)?.label}</strong>
            {here.map(({ s, p }) =>
              p ? (
                <div key={s.id} class="linechart-tiprow">
                  <span class="linechart-swatch" style={{ background: s.color }} aria-hidden="true" />
                  <span>
                    <strong>{s.label}:</strong> {p.text ?? `${pct(p.y)} (${pctRange(p.lo, p.hi)})`}
                    {p.detail.map((d) => (
                      <span key={d} class="linechart-detail">
                        {d}
                      </span>
                    ))}
                  </span>
                </div>
              ) : null,
            )}
          </div>
        )}
      </div>
    </div>
  );
}
