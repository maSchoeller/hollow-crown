/** Geometry and looks of the 2D board of the Kampf view as plain data: terrain kinds, token shapes, arrow ends. No colours here, the CSS owns them. Pure. */
import type { Team } from '../../../core';
import type { RecordTerrain } from '../../../lab/balanceTypes';

/** Edge of a tile in the SVG's own units, and the margin that holds the axis numbers. */
export const TILE = 32;
export const MARGIN = 20;

export type TerrainKind = 'open' | 'rough' | 'water' | 'blocked';

/** One letter or sign per terrain id, so the board never relies on colour alone. */
const GLYPHS: Record<string, string> = {
  road: '=', forest: 'W', river: '~', shallows: '≈', bridge: '▤', wall: '#', building: '■', village: 'H', stall: 's', well: 'o', rampart: 'w', tower_top: 'T', stairs: '/', fire: '^', rockwall: '#',
};
const WATER = new Set(['river', 'shallows', 'well']);
const ROUGH = new Set(['forest', 'rampart', 'tower_top', 'stairs', 'fire', 'stall', 'village']);

export interface TerrainLook {
  kind: TerrainKind;
  glyph: string;
}

/** Kind of a legend entry: all moves impassable is `blocked`; water, rough ground and open ground follow the id, then the numbers. */
export function terrainLook(t: RecordTerrain): TerrainLook {
  const blocked = Object.values(t.cost).every((c) => c === null);
  const glyph = GLYPHS[t.id] ?? '';
  if (blocked) return { kind: 'blocked', glyph };
  if (WATER.has(t.id)) return { kind: 'water', glyph };
  if (ROUGH.has(t.id) || t.defence > 0 || t.avoid > 0 || t.heal > 0) return { kind: 'rough', glyph };
  return { kind: 'open', glyph };
}

/** Centre of a tile. */
export const tileCentre = (x: number, y: number): [number, number] => [MARGIN + x * TILE + TILE / 2, MARGIN + y * TILE + TILE / 2];

/** The viewBox of a board of w x h tiles. */
export const boardViewBox = (w: number, h: number): string => `0 0 ${MARGIN + w * TILE + 4} ${MARGIN + h * TILE + 4}`;

/** The outline of a unit's token around (0, 0): circle for the squad, diamond for foes, triangle for third parties. */
export function tokenShape(team: Team, r: number): { kind: 'circle'; r: number } | { kind: 'polygon'; points: string } {
  if (team === 'enemy') return { kind: 'polygon', points: `0,${-r * 1.25} ${r * 1.25},0 0,${r * 1.25} ${-r * 1.25},0` };
  if (team === 'other') return { kind: 'polygon', points: `0,${-r * 1.2} ${r * 1.15},${r * 0.95} ${-r * 1.15},${r * 0.95}` };
  return { kind: 'circle', r };
}

/** A line from `a` to `b` pulled back from `b` by a fraction of a tile, so the arrow head does not sit under the token. */
export function arrowLine(a: [number, number], b: [number, number], pullBack: number): { x1: number; y1: number; x2: number; y2: number } {
  const [x1, y1] = tileCentre(a[0], a[1]);
  const [bx, by] = tileCentre(b[0], b[1]);
  const dx = bx - x1;
  const dy = by - y1;
  const len = Math.hypot(dx, dy) || 1;
  return { x1, y1, x2: bx - (dx / len) * TILE * pullBack, y2: by - (dy / len) * TILE * pullBack };
}

/** How full a unit's life bar is, 0 to 1. */
export const hpFraction = (hp: number, max: number): number => (max > 0 ? Math.max(0, Math.min(1, hp / max)) : 0);
