/** Rounds of the won runs: one bar per round, count above the bar, median marked. */
export function Histogram({ dist, p50, unit = 'Runden', subject = 'der gewonnenen Läufe', empty = 'Kein gewonnener Lauf, also keine Rundenverteilung.', width = 400, height = 110 }: { dist: Record<string, number>; p50: number | null; unit?: string; subject?: string; empty?: string; width?: number; height?: number }) {
  const keys = Object.keys(dist).map(Number).sort((a, b) => a - b);
  if (!keys.length) return <p class="muted">{empty}</p>;
  const lo = keys[0]!;
  const hi = keys.at(-1)!;
  const rounds = Array.from({ length: hi - lo + 1 }, (_, i) => lo + i);
  const max = Math.max(...Object.values(dist));
  const padL = 4;
  const padB = 18;
  const top = 14;
  const slot = (width - padL * 2) / rounds.length;
  const bw = Math.min(28, slot - 2);
  const label = `Verteilung der ${unit} ${subject}: ${rounds.map((r) => `${r}: ${dist[r] ?? 0}`).join(', ')}`;
  return (
    <svg viewBox={`0 0 ${width} ${height}`} width="100%" class="hist" role="img" aria-label={label}>
      <title>{label}</title>
      {rounds.map((r, i) => {
        const n = dist[r] ?? 0;
        const bh = n ? Math.max(3, ((height - padB - top) * n) / max) : 0;
        const cx = padL + slot * i + slot / 2;
        return (
          <g key={r} class={r === p50 ? 'hist-median' : ''}>
            {n > 0 && <rect x={cx - bw / 2} y={height - padB - bh} width={bw} height={bh} rx={3} class="hist-bar" />}
            {n > 0 && (
              <text x={cx} y={height - padB - bh - 3} text-anchor="middle" class="hist-n">
                {n}
              </text>
            )}
            <text x={cx} y={height - 4} text-anchor="middle" class="hist-x">
              {r}
            </text>
          </g>
        );
      })}
      <line x1={padL} x2={width - padL} y1={height - padB} y2={height - padB} class="hist-base" />
    </svg>
  );
}
