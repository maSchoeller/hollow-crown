/** The Stufen-Kurve: win rate over the squad level for one difficulty, with the target band, the interval of every point and the expected level. */
import { pct } from '../../format';
import type { LevelCurve } from '../../model/ursacheLevel';
import { levelText } from '../../model/ursacheLevel';
import { STATE_WORD } from '../../strings/shared';
import { LEVEL } from '../../strings/ursache';
import './charts.css';

const W = 640;
const H = 248;
const M = { l: 48, r: 16, t: 24, b: 48 };

export function LevelChart({ curve, title }: { curve: LevelCurve; title: string }) {
  const { points, corridor, expected } = curve;
  const n = points.length;
  const plotW = W - M.l - M.r;
  const plotH = H - M.t - M.b;
  const x = (i: number) => M.l + ((i + 0.5) * plotW) / n;
  const y = (v: number) => M.t + (1 - v) * plotH;
  const lo = corridor.winMin ?? 0;
  const hi = corridor.winMax ?? 1;
  const hasBand = corridor.winMin !== undefined || corridor.winMax !== undefined;
  const expectedAt = points.findIndex((p) => p.level === expected && !p.clamped);
  return (
    <svg class="uc-level" viewBox={`0 0 ${W} ${H}`} role="group" aria-label={title}>
      <title>{title}</title>
      {[0, 0.5, 1].map((v) => (
        <g key={v}>
          <line class="uc-svg-grid" x1={M.l} x2={W - M.r} y1={y(v)} y2={y(v)} />
          <text class="uc-svg-text" x={M.l - 8} y={y(v) + 4} text-anchor="end">
            {Math.round(v * 100)} %
          </text>
        </g>
      ))}
      {hasBand && <rect class="uc-interval-band" x={M.l} y={y(hi)} width={plotW} height={Math.max(2, y(lo) - y(hi))} />}
      {expectedAt >= 0 && (
        <g>
          <line class="uc-level-expected" x1={x(expectedAt)} x2={x(expectedAt)} y1={M.t - 4} y2={H - M.b} />
          <text class="uc-svg-text" x={x(expectedAt)} y={M.t - 10} text-anchor="middle">
            {LEVEL.expectedMark(levelText(expected))}
          </text>
        </g>
      )}
      <polyline class="uc-level-line" points={points.map((p, i) => `${x(i)},${y(p.win)}`).join(' ')} />
      {points.map((p, i) => {
        const label = LEVEL.pointLabel(levelText(p.level), pct(p.win), p.lo, p.hi, STATE_WORD[p.state.key]) + (p.clamped ? `, ${LEVEL.limited}` : '');
        return (
          <g key={p.level} class="uc-pt" tabIndex={0} role="img" aria-label={label}>
            <title>{label}</title>
            <line class="uc-level-whisker" x1={x(i)} x2={x(i)} y1={y(p.lo)} y2={y(p.hi)} />
            <line class="uc-level-whisker" x1={x(i) - 4} x2={x(i) + 4} y1={y(p.lo)} y2={y(p.lo)} />
            <line class="uc-level-whisker" x1={x(i) - 4} x2={x(i) + 4} y1={y(p.hi)} y2={y(p.hi)} />
            <circle class={`uc-level-dot${p.clamped ? ' uc-level-dot-hollow' : ''}`} cx={x(i)} cy={y(p.win)} r={5} />
            <text class="uc-svg-text" x={x(i)} y={H - M.b + 18} text-anchor="middle">
              {levelText(p.level)}
            </text>
            <text class="uc-svg-text uc-svg-sub" x={x(i)} y={H - M.b + 34} text-anchor="middle">
              {p.sub}
            </text>
          </g>
        );
      })}
      <text class="uc-svg-text" x={M.l + plotW / 2} y={H - 2} text-anchor="middle">
        {LEVEL.xAxis}
      </text>
    </svg>
  );
}
