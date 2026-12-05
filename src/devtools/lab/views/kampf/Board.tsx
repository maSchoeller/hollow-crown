/**
 * The 2D board of one frame: terrain, goal, map objects, last move and attacks, unit tokens.
 * Squad = filled circle, foes = outlined diamond, third parties = outlined triangle; a fallen unit gets an X. No colour carries a meaning here.
 * Every token is focusable; Enter or Space (or a click) chooses it.
 */
import type { BattleRecord, Frame } from '../../../../lab/balanceTypes';
import { arrowLine, boardViewBox, hpFraction, MARGIN, terrainLook, TILE, tileCentre, tokenShape } from '../../model/kampfBoard';
import { unitBadge } from '../../model/kampf';
import { frameArrows, goalTiles, unitByUid, unitState } from '../../model/kampfReading';
import { KAMPF } from '../../strings/kampf';
import './board.css';

export interface BoardProps {
  rec: BattleRecord;
  frame: Frame;
  tiles: number[];
  objects: Map<string, string>;
  selected: string | undefined;
  onSelect: (uid: string | undefined) => void;
}

const R = TILE * 0.32;

export function Board({ rec, frame, tiles, objects, selected, onSelect }: BoardProps) {
  const { width: w, height: h, legend } = rec.map;
  const byUid = unitByUid(rec);
  const goals = goalTiles(rec.map.objectives.victory);
  const arrows = frameArrows(frame);
  const units = frame.units.flatMap((fu) => {
    const u = byUid.get(fu[0]);
    return u ? [{ fu, u, st: unitState(fu) }] : [];
  });
  return (
    <svg class="board" viewBox={boardViewBox(w, h)} role="group" aria-label={KAMPF.board.label(rec.map.name, w, h)} onClick={() => onSelect(undefined)}>
      <defs>
        <pattern id="kampf-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)">
          <path class="board-hatch" d="M3 0v6" />
        </pattern>
        {(['move', 'attack', 'heal'] as const).map((k) => (
          <marker key={k} id={`kampf-head-${k}`} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M0,0L10,5L0,10z" class={`board-head board-head-${k}`} />
          </marker>
        ))}
      </defs>
      {Array.from({ length: w }, (_, x) => (
        <text key={`ax${x}`} x={tileCentre(x, 0)[0]} y={MARGIN - 6} class="board-axis" text-anchor="middle">
          {x}
        </text>
      ))}
      {Array.from({ length: h }, (_, y) => (
        <text key={`ay${y}`} x={MARGIN - 6} y={tileCentre(0, y)[1] + 3} class="board-axis" text-anchor="end">
          {y}
        </text>
      ))}
      {tiles.map((k, i) => {
        const t = legend[k];
        if (!t) return null;
        const x = i % w;
        const y = Math.floor(i / w);
        const look = terrainLook(t);
        const px = MARGIN + x * TILE;
        const py = MARGIN + y * TILE;
        return (
          <g key={i}>
            <rect x={px} y={py} width={TILE} height={TILE} class={`board-tile board-tile-${look.kind}`} />
            {look.kind === 'blocked' && <rect x={px} y={py} width={TILE} height={TILE} fill="url(#kampf-hatch)" />}
            {look.glyph && look.kind !== 'blocked' && (
              <text x={px + 4} y={py + 11} class="board-glyph">
                {look.glyph}
              </text>
            )}
          </g>
        );
      })}
      {goals.map((g) => (
        <rect key={`g${g.x},${g.y}`} x={MARGIN + g.x * TILE + 1.5} y={MARGIN + g.y * TILE + 1.5} width={TILE - 3} height={TILE - 3} class="board-goal">
          <title>{KAMPF.board.goal}</title>
        </rect>
      ))}
      {rec.map.objects.map((o) => {
        const st = objects.get(o.id) ?? o.state;
        const word = KAMPF.board.objects[o.type] ?? o.type;
        return (
          <g key={o.id} class={`board-object${st === 'closed' ? '' : ' board-object-done'}`}>
            <rect x={MARGIN + o.at[0] * TILE + TILE - 14} y={MARGIN + o.at[1] * TILE + 2} width="12" height="12" rx="2" />
            <text x={MARGIN + o.at[0] * TILE + TILE - 8} y={MARGIN + o.at[1] * TILE + 11.5} text-anchor="middle">
              {KAMPF.board.objectBadge[o.type] ?? '?'}
            </text>
            <title>{`${word} (${o.at[0]},${o.at[1]})`}</title>
          </g>
        );
      })}
      {arrows.map((a, i) => {
        const l = arrowLine(a.from, a.to, a.kind === 'move' ? 0.18 : 0.42);
        return (
          <g key={i}>
            <line {...l} class="board-arrow-halo" />
            <line {...l} class={`board-arrow board-arrow-${a.kind}${a.miss ? ' board-arrow-miss' : ''}`} marker-end={`url(#kampf-head-${a.kind})`} />
          </g>
        );
      })}
      {units.map(({ fu, u, st }) => {
        if (st === 'gone') return null;
        const [cx, cy] = tileCentre(fu[1], fu[2]);
        const shape = tokenShape(u.team, R);
        const fallen = st === 'downed' || st === 'dead';
        const isSelected = selected === u.uid;
        const label = KAMPF.board.unitLabel(u.name, KAMPF.board.side[u.team] ?? u.team, fu[3], fu[4], KAMPF.board.state[st] ?? '');
        const choose = () => onSelect(isSelected ? undefined : u.uid);
        return (
          <g
            key={u.uid}
            transform={`translate(${cx} ${cy})`}
            class={`board-unit board-unit-${u.team}${fallen ? ` board-unit-${st}` : ''}${isSelected ? ' board-unit-selected' : ''}`}
            tabIndex={0}
            role="button"
            aria-pressed={isSelected}
            aria-label={label}
            onClick={(e) => {
              e.stopPropagation();
              choose();
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                e.stopPropagation();
                choose();
              }
            }}
          >
            <title>{label}</title>
            {frame.actor === u.uid && <circle r={R * 1.5} class="board-acting" />}
            <circle r={R * 1.9} class="board-ring" />
            {shape.kind === 'circle' ? <circle r={shape.r} class="board-shape" /> : <polygon points={shape.points} class="board-shape" />}
            {fallen ? <path class="board-x" d={`M${-R * 0.6} ${-R * 0.6}L${R * 0.6} ${R * 0.6}M${R * 0.6} ${-R * 0.6}L${-R * 0.6} ${R * 0.6}`} /> : (
              <text y="3.5" class="board-badge" text-anchor="middle">
                {unitBadge(u.name)}
              </text>
            )}
            {st === 'ok' && (
              <g transform={`translate(${-TILE * 0.35} ${R * 1.45})`}>
                <rect class="board-hp-track" width={TILE * 0.7} height="3" rx="1.5" />
                <rect class="board-hp" width={TILE * 0.7 * hpFraction(fu[3], fu[4])} height="3" rx="1.5" />
              </g>
            )}
          </g>
        );
      })}
    </svg>
  );
}
