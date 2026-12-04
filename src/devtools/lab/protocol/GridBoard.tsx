/** The 2D grid of the protocol viewer: terrain, objects, goal tiles, unit tokens (shape per team), last move and attack lines. SVG, no 3D. */
import type { BattleRecord, Frame } from '../../../lab/balanceTypes';
import { OBJECT_STATES } from '../text';
import { frameArrows, goalTiles, unitByUid, unitState } from './model';
import { OBJECT_GLYPH, TEAM_LOOK, terrainLook } from './terrainStyle';

const CS = 34;
const M = 20;

const shortName = (name: string) => (name.includes(' ') ? (name.split(' ').pop() ?? name) : name.slice(0, 3));

function Token({ team, r, down, boss }: { team: keyof typeof TEAM_LOOK; r: number; down: boolean; boss: boolean }) {
  const t = TEAM_LOOK[team];
  const common = { fill: down ? '#ffffff' : t.fill, 'fill-opacity': down ? 0.55 : 1, stroke: t.stroke, 'stroke-width': boss ? 3 : 1.8, ...(down ? { 'stroke-dasharray': '3 2' } : {}) };
  if (team === 'enemy') return <polygon points={`0,${-r * 1.2} ${r * 1.2},0 0,${r * 1.2} ${-r * 1.2},0`} {...common} />;
  if (team === 'other') return <polygon points={`0,${-r * 1.15} ${r * 1.1},${r * 0.9} ${-r * 1.1},${r * 0.9}`} {...common} />;
  return <circle r={r} {...common} />;
}

export interface BoardProps {
  rec: BattleRecord;
  frame: Frame;
  tiles: number[];
  objects: Map<string, string>;
  hover?: string | undefined;
  onHover: (uid: string | undefined) => void;
}

export function GridBoard({ rec, frame, tiles, objects, hover, onHover }: BoardProps) {
  const { width: w, height: h, legend } = rec.map;
  const byUid = unitByUid(rec);
  const goals = goalTiles(rec.map.objectives.victory);
  const arrows = frameArrows(frame);
  const cx = (x: number) => M + x * CS + CS / 2;
  const cy = (y: number) => M + y * CS + CS / 2;
  const r = CS * 0.34;
  const units = frame.units.flatMap((fu) => {
    const u = byUid.get(fu[0]);
    return u ? [{ fu, u, st: unitState(fu) }] : [];
  });
  return (
    <svg class="pboard" viewBox={`0 0 ${M + w * CS + 4} ${M + h * CS + 4}`} role="img" aria-label={`Brett ${rec.map.name}, ${w} mal ${h} Felder`}>
      <defs>
        <pattern id="p-goal" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="4" height="8" fill="rgba(255,255,255,0.0)" />
          <rect x="4" width="4" height="8" fill="rgba(30,60,120,0.28)" />
        </pattern>
        <pattern id="p-block" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)">
          <rect x="3" width="1.4" height="6" fill="rgba(0,0,0,0.22)" />
        </pattern>
        {(['move', 'attack', 'heal'] as const).map((k) => (
          <marker key={k} id={`pa-${k}`} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M0,0 L10,5 L0,10 z" class={`parrow-head parrow-${k}`} />
          </marker>
        ))}
      </defs>
      {Array.from({ length: w }, (_, x) => (
        <text key={`cx${x}`} x={cx(x)} y={M - 6} class="paxis" text-anchor="middle">
          {x}
        </text>
      ))}
      {Array.from({ length: h }, (_, y) => (
        <text key={`cy${y}`} x={M - 6} y={cy(y) + 3} class="paxis" text-anchor="end">
          {y}
        </text>
      ))}
      {tiles.map((k, i) => {
        const x = i % w;
        const y = Math.floor(i / w);
        const t = legend[k];
        if (!t) return null;
        const look = terrainLook(t);
        return (
          <g key={i}>
            <rect x={M + x * CS} y={M + y * CS} width={CS} height={CS} fill={look.fill} stroke="rgba(0,0,0,0.10)" stroke-width="0.6" />
            {look.blocked && <rect x={M + x * CS} y={M + y * CS} width={CS} height={CS} fill="url(#p-block)" />}
            {look.glyph && (
              <text x={M + x * CS + 4} y={M + y * CS + 11} class="pglyph">
                {look.glyph}
              </text>
            )}
          </g>
        );
      })}
      {goals.map((g) => (
        <rect key={`g${g.x},${g.y}`} x={M + g.x * CS + 1} y={M + g.y * CS + 1} width={CS - 2} height={CS - 2} fill="url(#p-goal)" stroke="#1e3c78" stroke-width="1.4" stroke-dasharray="4 2" />
      ))}
      {rec.map.objects.map((o) => {
        const g = OBJECT_GLYPH[o.type];
        const st = objects.get(o.id) ?? o.state;
        return (
          <g key={o.id} opacity={st === 'closed' ? 1 : 0.55}>
            <rect x={M + o.at[0] * CS + CS - 14} y={M + o.at[1] * CS + 2} width="12" height="12" rx="2" fill="#fff" stroke="#333" stroke-width="1" />
            <text x={M + o.at[0] * CS + CS - 8} y={M + o.at[1] * CS + 11.5} class="pobj" text-anchor="middle">
              {g?.glyph ?? '?'}
            </text>
            <title>{`${g?.word ?? o.type} (${o.at[0]},${o.at[1]}): ${OBJECT_STATES[st] ?? st}`}</title>
          </g>
        );
      })}
      {arrows.map((a, i) => {
        const dx = a.to[0] - a.from[0];
        const dy = a.to[1] - a.from[1];
        const len = Math.hypot(dx, dy) || 1;
        const shorten = a.kind === 'move' ? 0.18 : 0.42;
        const x1 = cx(a.from[0]);
        const y1 = cy(a.from[1]);
        const x2 = cx(a.to[0]) - (dx / len) * CS * shorten;
        const y2 = cy(a.to[1]) - (dy / len) * CS * shorten;
        return (
          <g key={i}>
            <line x1={x1} y1={y1} x2={x2} y2={y2} class="parrow-halo" />
            <line x1={x1} y1={y1} x2={x2} y2={y2} class={`parrow parrow-${a.kind}${a.miss ? ' parrow-miss' : ''}`} marker-end={`url(#pa-${a.kind})`} />
          </g>
        );
      })}
      {units.map(({ fu, u, st }) => {
        if (st === 'gone') return null;
        const acting = frame.actor === u.uid;
        const frac = fu[4] > 0 ? Math.max(0, Math.min(1, fu[3] / fu[4])) : 0;
        const isBoss = fu[5].includes('boss') || !!u.boss;
        return (
          <g
            key={u.uid}
            transform={`translate(${cx(fu[1])} ${cy(fu[2])})`}
            class={`ptoken${hover === u.uid ? ' ptoken-hover' : ''}`}
            onMouseEnter={() => onHover(u.uid)}
            onMouseLeave={() => onHover(undefined)}
            onFocus={() => onHover(u.uid)}
            onBlur={() => onHover(undefined)}
            tabIndex={0}
            role="img"
            aria-label={`${u.name}, ${TEAM_LOOK[u.team].word}, ${fu[3]} von ${fu[4]} Lebenspunkten${st !== 'ok' ? `, ${st === 'downed' ? 'am Boden' : 'gestorben'}` : ''}`}
          >
            {acting && <circle r={r * 1.75} class="pring" />}
            <Token team={u.team} r={r} down={st !== 'ok'} boss={isBoss} />
            <text y="3.5" class={`pname${st !== 'ok' ? ' pname-down' : ''}`} text-anchor="middle" fill={st === 'ok' ? '#fff' : '#222'}>
              {st === 'dead' ? '✕' : st === 'downed' ? '↓' : shortName(u.name)}
            </text>
            {st === 'ok' && (
              <g transform={`translate(${-CS * 0.4} ${r * 1.3})`}>
                <rect width={CS * 0.8} height="4" fill="#fff" stroke="#333" stroke-width="0.6" />
                <rect width={CS * 0.8 * frac} height="4" fill={frac < 0.35 ? '#b3261e' : TEAM_LOOK[u.team].fill} />
              </g>
            )}
          </g>
        );
      })}
    </svg>
  );
}
