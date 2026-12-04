/** Terrain colours and one-letter glyphs of the 2D viewer. The legend panel lists the same, so colour is never the only key. */
import type { RecordTerrain } from '../../../lab/balanceTypes';

interface Look {
  fill: string;
  glyph?: string;
}

const LOOK: Record<string, Look> = {
  plain: { fill: '#e8e0c8' },
  road: { fill: '#cdbf9e', glyph: '=' },
  grass: { fill: '#cfe3b5' },
  forest: { fill: '#8fba7a', glyph: 'W' },
  river: { fill: '#7fb2dd', glyph: '~' },
  shallows: { fill: '#b4d6ee', glyph: '≈' },
  bridge: { fill: '#b79a6c', glyph: '▤' },
  wall: { fill: '#6b6f74', glyph: '#' },
  building: { fill: '#8d7f73', glyph: '■' },
  village: { fill: '#c9a98a', glyph: 'H' },
  stall: { fill: '#d9b36a', glyph: 's' },
  well: { fill: '#9fc3d6', glyph: 'o' },
  rampart: { fill: '#b8b3a8', glyph: 'w' },
  tower_top: { fill: '#9a948a', glyph: 'T' },
  stairs: { fill: '#c7c0b0', glyph: '/' },
  fire: { fill: '#f0a058', glyph: '^' },
  rockwall: { fill: '#80766c', glyph: '#' },
};

const hashHue = (id: string) => [...id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 7);

export function terrainLook(t: RecordTerrain): Look & { blocked: boolean } {
  const known = LOOK[t.id];
  const blocked = Object.values(t.cost).every((c) => c === null);
  if (known) return { ...known, blocked };
  return { fill: `hsl(${hashHue(t.id)} 28% 78%)`, glyph: t.name.slice(0, 1).toUpperCase(), blocked };
}

export const TEAM_LOOK = {
  player: { fill: '#2f6db5', stroke: '#17375e', word: 'Spieler', shape: 'Kreis' },
  enemy: { fill: '#c0452f', stroke: '#6b1f12', word: 'Gegner', shape: 'Raute' },
  other: { fill: '#c99a1d', stroke: '#6b5100', word: 'Dritte', shape: 'Dreieck' },
} as const;

export const OBJECT_GLYPH: Record<string, { glyph: string; word: string }> = {
  village: { glyph: 'D', word: 'Dorf' },
  chest: { glyph: 'T', word: 'Truhe' },
  door: { glyph: '|', word: 'Tür' },
  lever: { glyph: 'H', word: 'Hebel' },
  ballista: { glyph: 'B', word: 'Balliste' },
};
