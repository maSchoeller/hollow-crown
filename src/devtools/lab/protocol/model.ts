/** Pure reading helpers of the protocol viewer: stepping, timeline, text sections, goal tiles, last move and attack lines. No DOM. */
import type { ObjectiveDef } from '../../../core';
import type { BattleRecord, Frame, FrameUnit, RecordUnit } from '../../../lab/balanceTypes';

export type StepMode = 'frame' | 'command' | 'round';

/** The frame a step from `from` lands on (clamped to the record). Command = next frame that starts a command; round = first frame of the next/previous round. */
export function stepFrame(frames: readonly Frame[], from: number, mode: StepMode, dir: 1 | -1): number {
  const last = frames.length - 1;
  const at = Math.min(last, Math.max(0, from));
  if (mode === 'frame') return Math.min(last, Math.max(0, at + dir));
  const cur = frames[at]!;
  if (mode === 'command') {
    for (let i = at + dir; i >= 0 && i <= last; i += dir) if (frames[i]!.sub === 0 && frames[i]!.commandIndex !== cur.commandIndex) return i;
    return dir === 1 ? last : 0;
  }
  // round: first frame of the next round; backwards: first frame of this round, or of the previous one when already there
  const firstOf = (turn: number) => frames.findIndex((f) => f.turn === turn);
  if (dir === 1) {
    const next = frames.findIndex((f, i) => i > at && f.turn > cur.turn);
    return next < 0 ? last : next;
  }
  const here = firstOf(cur.turn);
  if (here < at) return here;
  const prev = [...frames].reverse().find((f) => f.turn < cur.turn);
  return prev ? firstOf(prev.turn) : 0;
}

export interface Section {
  key: string;
  turn: number;
  team: string;
  /** frame indices of the section, in order */
  frames: number[];
}

/** Protocol text sections: one per round and phase. */
export function sections(frames: readonly Frame[]): Section[] {
  const out: Section[] = [];
  for (const f of frames) {
    const key = `${f.turn}/${f.team}`;
    const last = out[out.length - 1];
    if (last?.key === key) last.frames.push(f.index);
    else out.push({ key, turn: f.turn, team: f.team, frames: [f.index] });
  }
  return out;
}

export interface Marker {
  frame: number;
  turn: number;
  name: string;
  kind: 'downed' | 'died';
}

/** Where player units went down (a unit that died after being down is not a second marker). */
export const lossMarkers = (rec: BattleRecord): Marker[] => rec.summary.losses.filter((l) => !l.afterDown).map((l) => ({ frame: l.frame, turn: l.turn, name: l.name, kind: l.kind }));

/** First frame of each round, for the timeline's round ticks. */
export function roundStarts(frames: readonly Frame[]): Array<{ turn: number; frame: number }> {
  const out: Array<{ turn: number; frame: number }> = [];
  for (const f of frames) if (!out.some((r) => r.turn === f.turn)) out.push({ turn: f.turn, frame: f.index });
  return out;
}

export interface Tile {
  x: number;
  y: number;
}

/** Tiles of the area of the victory goal (reach, seize, escape, escort, survive-then-escape), for the board's goal marking. */
export function goalTiles(o: ObjectiveDef): Tile[] {
  const area = 'area' in o ? o.area : o.type === 'survive' ? o.then?.area : undefined;
  if (!area) return [];
  if ('rect' in area) {
    const [x0, y0, x1, y1] = area.rect;
    const out: Tile[] = [];
    for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y++) for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) out.push({ x, y });
    return out;
  }
  return area.tiles.map(([x, y]) => ({ x, y }));
}

export const unitByUid = (rec: BattleRecord): Map<string, RecordUnit> => new Map(rec.units.map((u) => [u.uid, u]));

export type UnitState = 'ok' | 'downed' | 'dead' | 'gone';

/** What a unit looks like in a frame snapshot. `gone`: fled, escaped, carried off or not yet on the map (no token). */
export function unitState(fu: FrameUnit): UnitState {
  const flags = fu[5];
  if (flags.includes('dead')) return 'dead';
  if (flags.includes('downed')) return 'downed';
  if (fu[1] < 0 || fu[2] < 0 || flags.some((f) => f === 'fled' || f === 'escaped' || f === 'retreated' || f === 'rescued')) return 'gone';
  return 'ok';
}

export interface Arrow {
  from: [number, number];
  to: [number, number];
  uid: string;
  kind: 'move' | 'attack' | 'heal';
  /** an attack that missed */
  miss?: boolean;
}

/** The last move (`moved` events: first to last tile of the path) and the attacks and heals (`strike`/`heal` events) of one frame. */
export function frameArrows(frame: Frame): Arrow[] {
  const pos = new Map(frame.units.map((u) => [u[0], [u[1], u[2]] as [number, number]]));
  const out: Arrow[] = [];
  const seen = new Set<string>();
  for (const e of frame.events) {
    if (e.t === 'moved' && e.path.length > 1) {
      const a = e.path[0]!;
      const b = e.path[e.path.length - 1]!;
      out.push({ from: [a[0], a[1]], to: [b[0], b[1]], uid: e.unit, kind: 'move' });
    } else if (e.t === 'strike') {
      const k = `${e.attacker}>${e.defender}`;
      const a = pos.get(e.attacker);
      const d = pos.get(e.defender);
      if (!a || !d || a[0] < 0 || d[0] < 0 || seen.has(k)) continue;
      seen.add(k);
      out.push({ from: a, to: d, uid: e.attacker, kind: 'attack', ...(e.hit ? {} : { miss: true }) });
    } else if (e.t === 'heal' && e.by && e.by !== e.unit) {
      const a = pos.get(e.by);
      const d = pos.get(e.unit);
      if (a && d && a[0] >= 0 && d[0] >= 0) out.push({ from: a, to: d, uid: e.by, kind: 'heal' });
    }
  }
  return out;
}

/** Unit uid → what changed for it in this frame compared with the one before (for the hover read-out). */
export const hpOf = (fu: FrameUnit): { hp: number; max: number } => ({ hp: fu[3], max: fu[4] });

/** The terrain index of a tile at a frame: the map's start tile, then every `tiles` change up to that frame. */
export function tilesAt(rec: BattleRecord, frame: number): number[] {
  const t = rec.map.tiles.slice();
  for (let i = 0; i <= frame && i < rec.frames.length; i++) for (const [x, y, k] of rec.frames[i]!.tiles ?? []) t[y * rec.map.width + x] = k;
  return t;
}

/** The state of the map objects at a frame. */
export function objectStatesAt(rec: BattleRecord, frame: number): Map<string, string> {
  const m = new Map(rec.map.objects.map((o) => [o.id, o.state as string]));
  for (let i = 0; i <= frame && i < rec.frames.length; i++) for (const o of rec.frames[i]!.objects ?? []) m.set(o.id, o.state);
  return m;
}

/** Side objectives done at a frame. */
export function sideDoneAt(rec: BattleRecord, frame: number): Set<string> {
  const s = new Set<string>();
  for (let i = 0; i <= frame && i < rec.frames.length; i++) for (const o of rec.frames[i]!.objectives ?? []) {
      if (o.done) s.add(o.id);
      else s.delete(o.id);
    }
  return s;
}
