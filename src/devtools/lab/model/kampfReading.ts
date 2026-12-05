/**
 * Pure reading helpers of one recorded battle: stepping, rounds, the log, board state at a frame, arrows. No DOM.
 * (Re-homed from the old protocol viewer, which goes away with the old views.)
 */
import type { ObjectiveDef } from '../../../core';
import type { BattleRecord, Frame, FrameUnit, RecordUnit } from '../../../lab/balanceTypes';

/** Frames per second at the three play speeds. */
export const PLAY_SPEEDS = [1, 2, 4] as const;
export type PlaySpeed = (typeof PLAY_SPEEDS)[number];
export const DEFAULT_SPEED: PlaySpeed = 2;

export type StepMode = 'frame' | 'round';

/** The frame a step from `from` lands on (clamped). `round`: the first frame of the next round; backwards the first of this round, or of the previous one when already there. */
export function stepFrame(frames: readonly Frame[], from: number, mode: StepMode, dir: 1 | -1): number {
  const last = frames.length - 1;
  const at = Math.min(last, Math.max(0, from));
  if (mode === 'frame') return Math.min(last, Math.max(0, at + dir));
  const cur = frames[at];
  if (!cur) return 0;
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

/** The frame index asked for (1-based in the address, as the log counts), clamped to the record. */
export const frameFromRoute = (raw: string | undefined, frameCount: number): number => {
  const n = Math.floor(Number(raw));
  return Number.isFinite(n) && n >= 1 ? Math.min(frameCount - 1, n - 1) : 0;
};

export interface RoundStart {
  round: number;
  frame: number;
}

/** First frame of each round, in order. */
export function roundStarts(frames: readonly Frame[]): RoundStart[] {
  const out: RoundStart[] = [];
  for (const f of frames) if (!out.some((r) => r.round === f.turn)) out.push({ round: f.turn, frame: f.index });
  return out;
}

export interface LogRow {
  frame: number;
  /** last frame the row stands for (more than `frame` for a folded row of waiting units) */
  last: number;
  round: number;
  /** the first row of a round carries its number */
  firstOfRound: boolean;
  team: string;
  /** the head line of the frame */
  head: string;
  /** the following lines (shown for the current row only) */
  detail: string[];
  /** a deliberate worse choice of a novice player */
  mistake: boolean;
}

/** A step in which a unit of the other sides is up and does nothing: "X ist am Zug" or "X ist am Zug und wartet", with no further line. */
const isIdleStep = (f: Frame): boolean => !f.decision && f.text.length <= 1 && /ist am Zug( und wartet)?$/.test(f.text[0] ?? '');

/**
 * One row per frame; the round is meant for the first column. `isMistake` comes from the caller (it lives in `lab/describe`).
 * With `waiting`, consecutive idle steps of one round fold into one row ("3 Gegner warten"); the row covers the frames `frame` to `last`.
 */
export function logRows(frames: readonly Frame[], emptyText: string, isMistake: (f: Frame) => boolean, waiting?: (n: number) => string): LogRow[] {
  const out: LogRow[] = [];
  let prevRound = -1;
  for (let i = 0; i < frames.length; i++) {
    const f = frames[i]!;
    let end = i;
    if (waiting && isIdleStep(f)) while (end + 1 < frames.length && isIdleStep(frames[end + 1]!) && frames[end + 1]!.turn === f.turn) end++;
    const folded = waiting && isIdleStep(f);
    const lines = f.text.length ? f.text : [emptyText];
    out.push({
      frame: f.index,
      last: frames[end]!.index,
      round: f.turn,
      firstOfRound: f.turn !== prevRound,
      team: f.team,
      head: folded ? waiting(end - i + 1) : (lines[0] ?? emptyText),
      detail: folded ? [] : lines.slice(1),
      mistake: isMistake(f),
    });
    prevRound = f.turn;
    i = end;
  }
  return out;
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

export interface Tile {
  x: number;
  y: number;
}

/** Tiles of the area of the victory goal (reach, seize, escape, escort, survive-then-escape). */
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

export interface Arrow {
  from: [number, number];
  to: [number, number];
  uid: string;
  kind: 'move' | 'attack' | 'heal';
  miss?: boolean;
}

/** The last move, and the attacks and heals of one frame. */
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

/** The terrain index of every tile at a frame: the map's start, then every `tiles` change up to that frame. */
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
  for (let i = 0; i <= frame && i < rec.frames.length; i++)
    for (const o of rec.frames[i]!.objectives ?? []) {
      if (o.done) s.add(o.id);
      else s.delete(o.id);
    }
  return s;
}

/** Where a player unit went down or died, one entry per unit fall (a death after a down is not a second one); for the scrubber. */
export const fallMarkers = (rec: BattleRecord): Array<{ frame: number; round: number; name: string; kind: 'downed' | 'died' }> =>
  rec.summary.losses.filter((l) => !l.afterDown).map((l) => ({ frame: l.frame, round: l.turn, name: l.name, kind: l.kind }));

/** Position of a frame on the scrubber in percent (0 to 100). */
export const scrubPercent = (frame: number, frameCount: number): number => (frameCount > 1 ? (frame / (frameCount - 1)) * 100 : 0);

/** Which round numbers get a label under the scrubber: every one for a short battle, fewer for a long one. */
export const labelEvery = (rounds: number): number => (rounds <= 12 ? 1 : rounds <= 24 ? 2 : 5);
