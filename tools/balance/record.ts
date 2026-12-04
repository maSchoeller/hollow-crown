/**
 * Balancing lab: the battle record. `recordRun` plays exactly one (cell, seed) again with autoplay's trace on and builds a
 * `BattleRecord` (src/lab/balanceTypes.ts): the map, the units, one frame per command (the enemy phase cut into one frame per
 * acting foe), German protocol lines, the player AI's reasons, and a summary of who did what. The bulk run records nothing; this
 * is the only place a trace is switched on.
 *
 * The record is a pure function of (content, cell, seed): it must give the same battle as the bulk run of that seed. When the row of
 * the bulk run is known (`opts.expected`), the two are compared and a difference throws a `RecordMismatchError`.
 */
import { join } from 'node:path';
import {
  computeStats,
  type AutoStep,
  type BattleState,
  type BattleUnit,
  type CampaignState,
  type Command,
  type GameData,
  type GameEvent,
} from '../../src/core';
import {
  describeCommand,
  describeDecision,
  describeDefeat,
  describeTurnHeader,
  describeEvents,
  describeSide,
  describeVictory,
  unitLabel,
  type DescribeContext,
  type UnitView,
} from '../../src/lab/describe';
import type {
  BattleRecord,
  CellSpec,
  Frame,
  FrameUnit,
  RecordLoss,
  RecordMap,
  RecordObject,
  RecordSummary,
  RecordTerrain,
  RecordUnit,
  RunRow,
  UnitBattleSummary,
} from '../../src/lab/balanceTypes';
import type { LoadedContent } from '../../src/content/load';
import { loadContentWithOverrides } from '../simOverrides';
import { playCellRun, resolveNode } from './play';
import { cellKeys, snapshotFile, snapshotSpecOf } from './run';
import { takeSnapshots } from './exec';
import { contentHash, dirs, engineHash, readJson, writeJson } from './store';

/** The bulk run and the record of the same (cell, seed) differ: content, overrides or code changed since, or the sim is not deterministic. */
export class RecordMismatchError extends Error {}

export interface RecordOptions {
  /** run index in the experiment (`seed - spec.seed`); 0 for a direct record */
  run?: number;
  /** the row of the bulk run of this seed (from the experiment); the record must reproduce it */
  expected?: RunRow;
  /** the cell's cache key when it comes from an experiment (`CellResult.key`); else the spec key of the cell */
  cellKey?: string;
  /** content to use (default: loaded from the cell's overrides) */
  loaded?: LoadedContent;
  /** campaign snapshot for army source `campaign` (default: read from the cache, else simulated) */
  snapshot?: CampaignState | null;
}

/** Fields of a run row that identify the battle (`ms` and the army figures that only describe the setup are compared too). */
const COMPARED: Array<keyof RunRow> = ['outcome', 'defeatReason', 'stopped', 'turns', 'downs', 'fallen', 'lost', 'lordDown', 'side', 'armyLevel', 'armyPower', 'deployed'];

/** The fields in which two run rows differ, as `field (a vs b)`. */
export function rowDifferences(a: RunRow, b: RunRow): string[] {
  return COMPARED.filter((k) => JSON.stringify(a[k]) !== JSON.stringify(b[k])).map((k) => `${k} (${JSON.stringify(a[k])} vs ${JSON.stringify(b[k])})`);
}

/** File of a record: `.sim/lab/records/<cellKey>-<seed>.json`. */
export const recordFile = (cellKey: string, seed: number): string => join(dirs.records, `${cellKey}-${seed}.json`);

export function saveRecord(r: BattleRecord): string {
  const file = recordFile(r.cellKey, r.seed);
  writeJson(file, r);
  return file;
}

export function loadRecord(file: string): BattleRecord {
  const r = readJson<BattleRecord>(file);
  if (!r || r.format !== 'hollow-crown-lab-record') throw new Error(`${file} is not a battle record`);
  return r;
}

// ---------------------------------------------------------------------------------------------------------------------------------
// The recorder: turns the trace into frames
// ---------------------------------------------------------------------------------------------------------------------------------

interface Snap {
  x: number;
  y: number;
  hp: number;
  max: number;
  flags: Set<string>;
}

/** events the protocol leaves out: they follow every action and carry nothing */
const QUIET: ReadonlySet<GameEvent['t']> = new Set(['exhausted']);

const FLAG_ORDER = ['downed', 'dead', 'fled', 'escaped', 'rescued', 'retreated', 'acted', 'burning', 'wet', 'slowed', 'boss'];

function exactSnap(u: BattleUnit, max: number): Snap {
  const flags = new Set<string>();
  if (u.downed) flags.add('downed');
  if (u.gone) flags.add(u.gone);
  if (u.acted) flags.add('acted');
  if (u.boss) flags.add('boss');
  for (const s of u.status) flags.add(s.id);
  return { x: u.pos?.[0] ?? -1, y: u.pos?.[1] ?? -1, hp: u.hp, max, flags };
}

const frameUnit = (uid: string, s: Snap): FrameUnit => [uid, s.x, s.y, s.hp, s.max, FLAG_ORDER.filter((f) => s.flags.has(f))];

/** One segment of a command's events: the frame of one acting foe, or a phase change. */
interface Segment {
  events: GameEvent[];
  actor?: string;
}

/** Cuts the events of an `endPhase` at every `aiTurn` and every `phase` event; the events before the first cut are segment 0. */
export function splitSegments(events: readonly GameEvent[]): Segment[] {
  const out: Segment[] = [{ events: [] }];
  for (const e of events) {
    if (e.t === 'aiTurn' || e.t === 'phase') out.push({ events: [], ...(e.t === 'aiTurn' ? { actor: e.unit } : {}) });
    out[out.length - 1]!.events.push(e);
  }
  return out;
}

class Recorder {
  readonly frames: Frame[] = [];
  readonly commands: Command[] = [];
  readonly units = new Map<string, RecordUnit>();
  readonly legend: RecordTerrain[] = [];
  private legendIdx = new Map<string, number>();
  private snaps = new Map<string, Snap>();
  private prev!: BattleState;
  private terrain: string[] = [];
  private objects = new Map<string, RecordObject['state']>();
  start!: BattleState;
  private maxOf = new Map<string, number>();

  constructor(
    private data: GameData,
    private de: Record<string, string>,
  ) {
    this.frames.push(undefined as unknown as Frame); // frame 0 (the start) is filled in by `finish`
  }

  legendIndex(id: string): number {
    let i = this.legendIdx.get(id);
    if (i === undefined) {
      const t = this.data.terrain[id];
      i = this.legend.length;
      this.legend.push({
        id,
        name: this.de[`terrain.${id}`] ?? id,
        defence: t?.def ?? 0,
        avoid: t?.avoid ?? 0,
        heal: t?.heal ?? 0,
        cost: { ...(t?.cost ?? {}) },
      });
      this.legendIdx.set(id, i);
    }
    return i;
  }

  private ctx(...states: BattleState[]): DescribeContext {
    const maps = states.map((s) => new Map(s.units.map((u) => [u.uid, u])));
    const items = new Map<string, string>();
    for (const s of states) for (const u of s.units) for (const i of [...Object.values(u.equip), ...u.bag]) items.set(i.uid, i.def);
    for (const s of states) for (const i of s.convoy) items.set(i.uid, i.def);
    return {
      itemDef: (uid) => items.get(uid),
      unit: (uid) => maps.map((m) => m.get(uid)).find(Boolean) as UnitView | undefined,
      maxHp: (uid) => this.maxOf.get(uid),
      text: (key) => this.de[key],
    };
  }

  private register(u: BattleUnit, frame: number, ctx: DescribeContext): void {
    if (this.units.has(u.uid)) return;
    this.units.set(u.uid, {
      uid: u.uid,
      id: u.id,
      name: unitLabel(ctx, u.uid),
      classId: u.classId,
      className: this.de[`class.${u.classId}.name`] ?? u.classId,
      team: u.team,
      level: u.level,
      ...(u.boss ? { boss: true } : {}),
      ...(u.lieutenant ? { lieutenant: u.lieutenant } : {}),
      fromRoster: u.fromRoster,
      maxHp: this.maxOf.get(u.uid) ?? u.hp,
      firstFrame: frame,
    });
  }

  private computeMax(s: BattleState): void {
    this.maxOf = new Map(s.units.map((u) => [u.uid, computeStats(this.data, u, { state: s }).maxHp]));
  }

  onStart(s: BattleState): void {
    this.start = s;
    this.prev = s;
    this.computeMax(s);
    this.terrain = [...s.terrain];
    this.objects = new Map(s.objects.map((o) => [o.id, o.state]));
    const ctx = this.ctx(s);
    for (const u of s.units) {
      this.register(u, 0, ctx);
      this.snaps.set(u.uid, exactSnap(u, this.maxOf.get(u.uid)!));
    }
  }

  /** Applies the events of one segment to the running snapshots (position, HP, downed, gone, status, arrivals). */
  private apply(events: readonly GameEvent[], after: BattleState, frame: number, ctx: DescribeContext): Array<[number, number, number]> {
    const tiles: Array<[number, number, number]> = [];
    const snap = (uid: string) => this.snaps.get(uid);
    for (const e of events) {
      switch (e.t) {
        case 'moved': {
          const to = e.path[e.path.length - 1];
          const s = snap(e.unit);
          if (s && to) [s.x, s.y] = to;
          break;
        }
        case 'knockback': {
          const s = snap(e.unit);
          if (s) [s.x, s.y] = e.to;
          break;
        }
        case 'strike': {
          const s = snap(e.defender);
          if (s && e.hit) s.hp = e.hpAfter;
          break;
        }
        case 'damage':
        case 'heal': {
          const s = snap(e.unit);
          if (s) s.hp = e.hpAfter;
          break;
        }
        case 'downed':
          snap(e.unit)?.flags.add('downed');
          break;
        case 'died':
        case 'fled':
        case 'escaped':
        case 'retreated':
        case 'rescued': {
          const s = snap(e.unit);
          if (s) {
            s.flags.add(e.t === 'died' ? 'dead' : e.t);
            s.x = -1;
            s.y = -1;
          }
          break;
        }
        case 'status': {
          const s = snap(e.unit);
          if (s && e.on) s.flags.add(e.status);
          else if (s) s.flags.delete(e.status);
          break;
        }
        case 'spawned': {
          const u = after.units.find((x) => x.uid === e.unit);
          if (u && !this.snaps.has(u.uid)) {
            this.register(u, frame, ctx);
            this.snaps.set(u.uid, exactSnap(u, this.maxOf.get(u.uid) ?? u.hp));
          }
          break;
        }
        case 'terrain': {
          const i = e.at[1] * after.width + e.at[0];
          if (this.terrain[i] !== e.terrain) {
            this.terrain[i] = e.terrain;
            tiles.push([e.at[0], e.at[1], this.legendIndex(e.terrain)]);
          }
          break;
        }
        default:
          break;
      }
    }
    return tiles;
  }

  step(st: AutoStep): void {
    const before = this.prev;
    const after = st.state;
    this.computeMax(after);
    const ctx = this.ctx(before, after);
    this.commands.push(st.command);
    const cmd = st.command;
    const segments = cmd.type === 'endPhase' ? splitSegments(st.events) : [{ events: [...st.events] } as Segment];
    let turn = st.turn;
    let team = st.phase;
    const actorOfCommand = 'unit' in cmd ? cmd.unit : undefined;

    segments.forEach((seg, sub) => {
      const last = sub === segments.length - 1;
      const index = this.frames.length;
      for (const e of seg.events) {
        if (e.t === 'phase') {
          turn = e.turn;
          team = e.phase;
        }
      }
      const tiles = this.apply(seg.events, after, index, ctx);
      if (last) {
        // the last frame of a command is the exact state after it
        for (const u of after.units) {
          this.register(u, index, ctx);
          this.snaps.set(u.uid, exactSnap(u, this.maxOf.get(u.uid) ?? u.hp));
        }
        after.terrain.forEach((id, i) => {
          if (this.terrain[i] !== id) {
            this.terrain[i] = id;
            tiles.push([i % after.width, Math.floor(i / after.width), this.legendIndex(id)]);
          }
        });
        turn = after.turn;
        team = after.phase;
      }
      const objects: NonNullable<Frame['objects']> = [];
      if (last)
        for (const o of after.objects)
          if (this.objects.get(o.id) !== o.state) {
            this.objects.set(o.id, o.state);
            objects.push({ id: o.id, state: o.state });
          }
      const objectives = seg.events.flatMap((e) => (e.t === 'objective' ? [{ id: e.id, done: e.done }] : []));

      const lines: string[] = [];
      if (sub === 0) {
        const skipHeader = cmd.type === 'move' || cmd.type === 'pursue' || (cmd.type === 'act' && cmd.action.kind === 'attack');
        if (!skipHeader) lines.push(describeCommand(cmd, ctx));
      }
      const body = describeEvents(seg.events, ctx, { skipAiTurn: true, skip: QUIET });
      if (sub > 0 && seg.actor) lines.push(describeTurnHeader(ctx, seg.actor, !body.length));
      const indent = lines.length ? '  ' : '';
      lines.push(...body.map((l) => indent + l));

      const frame: Frame = {
        index,
        commandIndex: st.index,
        sub,
        ...(sub === 0 ? { command: cmd } : {}),
        turn,
        team,
        ...((seg.actor ?? (sub === 0 ? actorOfCommand : undefined)) ? { actor: (seg.actor ?? actorOfCommand)! } : {}),
        text: lines,
        ...(sub === 0 && st.decision ? { decision: st.decision } : {}),
        events: seg.events,
        units: [...this.units.keys()].filter((uid) => this.snaps.has(uid)).map((uid) => frameUnit(uid, this.snaps.get(uid)!)),
        ...(tiles.length ? { tiles } : {}),
        ...(objects.length ? { objects } : {}),
        ...(objectives.length ? { objectives } : {}),
      };
      this.frames.push(frame);
    });
    this.prev = after;
  }

  /** Builds frame 0 from the opening events and returns the frames. */
  finish(startEvents: readonly GameEvent[]): Frame[] {
    const ctx = this.ctx(this.start);
    this.frames[0] = {
      index: 0,
      commandIndex: -1,
      sub: 0,
      turn: this.start.turn,
      team: this.start.phase,
      text: describeEvents(startEvents, ctx),
      events: [...startEvents],
      units: [...this.units.keys()].filter((uid) => this.units.get(uid)!.firstFrame === 0).map((uid) => {
        const u = this.start.units.find((x) => x.uid === uid)!;
        return frameUnit(uid, exactSnap(u, this.units.get(uid)!.maxHp));
      }),
    };
    return this.frames;
  }
}

// ---------------------------------------------------------------------------------------------------------------------------------
// The summary: who did what
// ---------------------------------------------------------------------------------------------------------------------------------

/** Damage, healing, kills, downs and losses over the frames' events. */
export function summarize(units: RecordUnit[], frames: Frame[], finalTurn: number): RecordSummary {
  const byUid = new Map(units.map((u) => [u.uid, u]));
  const per = new Map<string, UnitBattleSummary>(
    units.map((u) => [
      u.uid,
      {
        uid: u.uid,
        name: u.name,
        team: u.team,
        classId: u.classId,
        damageDealt: 0,
        damageTaken: 0,
        takenFrom: {},
        healingDone: 0,
        healingReceived: 0,
        kills: 0,
        downs: 0,
        fromTurn: frames[u.firstFrame]?.turn ?? 1,
        untilTurn: finalTurn,
      },
    ]),
  );
  const lastHit = new Map<string, { by?: string; cause: string; damage?: number }>();
  const down = new Set<string>();
  const felled = new Set<string>();
  const losses: RecordLoss[] = [];
  const damage = { player: 0, enemy: 0 };
  const foesAlive = (f: Frame) => f.units.filter((u) => byUid.get(u[0])?.team === 'enemy' && u[3] > 0 && u[1] >= 0 && !u[5].includes('downed')).length;
  const taken = (uid: string, amount: number, from: string) => {
    const s = per.get(uid);
    if (!s) return;
    s.damageTaken += amount;
    s.takenFrom[from] = (s.takenFrom[from] ?? 0) + amount;
  };
  const leave = (uid: string, fate: string, turn: number) => {
    const s = per.get(uid);
    if (!s) return;
    s.fate = fate;
    s.untilTurn = turn;
  };
  for (const f of frames) {
    for (const e of f.events) {
      switch (e.t) {
        case 'strike': {
          if (!e.hit) break;
          const a = per.get(e.attacker);
          if (a) a.damageDealt += e.dmg;
          const team = byUid.get(e.attacker)?.team;
          if (team === 'player' || team === 'enemy') damage[team] += e.dmg;
          taken(e.defender, e.dmg, e.attacker);
          lastHit.set(e.defender, { by: e.attacker, cause: 'strike', damage: e.dmg });
          break;
        }
        case 'damage':
          taken(e.unit, e.amount, e.cause);
          lastHit.set(e.unit, { cause: e.cause, damage: e.amount });
          break;
        case 'heal': {
          const t = per.get(e.unit);
          if (t) t.healingReceived += e.amount;
          const h = e.by ? per.get(e.by) : undefined;
          if (h) h.healingDone += e.amount;
          break;
        }
        case 'downed':
        case 'died': {
          const u = byUid.get(e.unit);
          const s = per.get(e.unit);
          if (!u || !s) break;
          const wasDown = down.has(e.unit);
          if (e.t === 'downed') down.add(e.unit);
          if (!wasDown) s.downs++;
          leave(e.unit, e.t, f.turn);
          const hit = lastHit.get(e.unit);
          if (u.team === 'enemy' && !felled.has(e.unit)) {
            felled.add(e.unit);
            const k = hit?.by ? per.get(hit.by) : undefined;
            if (k) k.kills++;
          }
          if (u.team === 'player') {
            const bled = e.t === 'died' && wasDown;
            const by = bled ? undefined : hit?.by;
            losses.push({
              uid: e.unit,
              name: u.name,
              kind: e.t,
              turn: f.turn,
              frame: f.index,
              ...(by ? { by, byName: byUid.get(by)?.name ?? by } : {}),
              cause: bled ? 'bleed' : (hit?.cause ?? 'unknown'),
              ...(!bled && hit?.damage !== undefined ? { damage: hit.damage } : {}),
              foesAlive: foesAlive(f),
            });
          }
          break;
        }
        case 'fled':
        case 'escaped':
        case 'retreated':
        case 'rescued':
          leave(e.unit, e.t, f.turn);
          break;
        default:
          break;
      }
    }
  }
  const lastFrame = frames[frames.length - 1]!;
  const playersAlive = lastFrame.units.filter((u) => byUid.get(u[0])?.team === 'player' && u[1] >= 0 && !u[5].includes('downed')).length;
  return { perUnit: [...per.values()], losses, foesAliveAtEnd: foesAlive(lastFrame), playersAliveAtEnd: playersAlive, damage };
}

// ---------------------------------------------------------------------------------------------------------------------------------
// recordRun
// ---------------------------------------------------------------------------------------------------------------------------------

function buildMap(data: GameData, de: Record<string, string>, start: BattleState, rec: Recorder): RecordMap {
  const def = data.maps[start.mapId]!;
  const byId: DescribeContext = {
    unit: (id) => start.units.find((u) => u.id === id) as UnitView | undefined,
    maxHp: () => undefined,
    text: (k) => de[k],
  };
  const tiles = start.terrain.map((id) => rec.legendIndex(id));
  return {
    id: def.id,
    name: de[def.nameKey] ?? def.id,
    width: start.width,
    height: start.height,
    legend: rec.legend,
    tiles,
    objects: start.objects.map((o) => ({ id: o.id, type: o.type, at: [...o.at] as [number, number], state: o.state })),
    objectives: {
      victory: def.objectives.victory,
      defeat: def.objectives.defeat,
      side: def.objectives.side,
      text: {
        victory: describeVictory(def.objectives.victory, byId),
        defeat: def.objectives.defeat.map((d) => describeDefeat(d, byId)),
        side: def.objectives.side.map((s) => ({ id: s.id, text: describeSide(s, byId) })),
      },
    },
  };
}

/** The campaign before the node, for cells with army source `campaign`: from the cache the experiment wrote, else simulated here. */
function snapshotOf(data: GameData, cell: CellSpec, seed: number): CampaignState | null {
  const sg = snapshotSpecOf(data, cell);
  if (!sg) return null;
  const stored = readJson<Record<string, CampaignState | null>>(snapshotFile(sg.spec, sg.overrides, seed));
  if (stored && cell.node in stored) return stored[cell.node] ?? null;
  return takeSnapshots(data, { ...sg.spec, nodes: [cell.node], seed })[cell.node] ?? null;
}

/**
 * Plays run `seed` of `cell` again with the trace on and returns its record. Throws a `RecordMismatchError` when `opts.expected`
 * (the bulk run's row) is not reproduced.
 */
export function recordRun(cell: CellSpec, seed: number, opts: RecordOptions = {}): BattleRecord {
  const loaded = opts.loaded ?? loadContentWithOverrides(cell.overrides ?? []);
  const data = loaded.data;
  const de = loaded.locales.de ?? {};
  const node = resolveNode(data, cell.node);
  const resolved: CellSpec = { ...cell, node: node.id };
  const run = opts.run ?? 0;
  const snapshot = opts.snapshot !== undefined ? opts.snapshot : snapshotOf(data, resolved, seed);

  const rec = new Recorder(data, de);
  const played = playCellRun(data, resolved, run, seed, snapshot, {
    onStart: (s) => rec.onStart(s),
    onStep: (st) => rec.step(st),
  });
  const battle = played.battle;
  if (!battle) throw new Error(`cell ${cell.label ?? cell.node}, seed ${seed}: the simulated campaign never reached the node, nothing to record`);
  const row = played.row;
  if (opts.expected) {
    const diff = rowDifferences(opts.expected, row);
    if (diff.length)
      throw new RecordMismatchError(
        `the record of ${cell.label ?? cell.node}, seed ${seed} does not reproduce the bulk run: ${diff.join('; ')}. ` +
          'The content, the overrides or the engine changed since the experiment ran (or the simulation is not deterministic): run the experiment again (--no-cache).',
      );
  }
  const frames = rec.finish(battle.startEvents);
  const units = [...rec.units.values()];
  const map = buildMap(data, de, rec.start, rec);
  const keys = cellKeys(resolved, seed, 1);
  return {
    format: 'hollow-crown-lab-record',
    version: 1,
    contentHash: contentHash(),
    engineHash: engineHash(),
    cellKey: opts.cellKey ?? keys.specKey,
    cell: resolved,
    seed,
    run,
    node: node.id,
    mapId: battle.state.mapId,
    difficulty: cell.difficulty,
    map,
    units,
    frames,
    outcome: row.outcome,
    ...(row.defeatReason ? { defeatReason: row.defeatReason } : {}),
    ...(row.stopped ? { stopped: row.stopped } : {}),
    turns: row.turns,
    row,
    summary: summarize(units, frames, battle.state.turn),
    battle: { start: battle.start, commands: rec.commands },
  };
}

// ---------------------------------------------------------------------------------------------------------------------------------
// The protocol as text (`pnpm balance record --print`)
// ---------------------------------------------------------------------------------------------------------------------------------

export interface ProtocolOptions {
  /** only rounds `from`..`to` */
  turns?: [number, number];
  /** only frames this unit acts in or appears in (a uid, a unit id or the start of a name, case-insensitive) */
  unit?: string;
  /** the player AI's reasons below each of its commands (default true) */
  reasons?: boolean;
}

/** A describe context that knows the record's units by uid. */
export function recordContext(r: BattleRecord): DescribeContext {
  const byUid = new Map(r.units.map((u) => [u.uid, u]));
  return {
    unit: (uid) => {
      const u = byUid.get(uid);
      return u && ({ uid: u.uid, id: u.id, nameKey: '', name: u.name, classId: u.classId, level: u.level, team: u.team, generic: false, hp: 0 } satisfies UnitView);
    },
    maxHp: () => undefined,
    text: () => undefined,
  };
}

/** The uids a `--unit` argument names. */
export function matchUnits(r: BattleRecord, token: string): string[] {
  const t = token.toLowerCase();
  return r.units.filter((u) => u.uid.toLowerCase() === t || u.id.toLowerCase() === t || u.name.toLowerCase().startsWith(t)).map((u) => u.uid);
}

/** The record as protocol lines grouped by round and phase; each frame starts with its index in brackets. */
export function protocolLines(r: BattleRecord, o: ProtocolOptions = {}): string[] {
  const ctx = recordContext(r);
  const uids = o.unit ? new Set(matchUnits(r, o.unit)) : undefined;
  const out: string[] = [];
  const phaseName: Record<string, string> = { player: 'Spieler', enemy: 'Gegner', other: 'Dritte' };
  out.push(`${r.cell.label ?? r.node} seed ${r.seed}: ${r.outcome === 'victory' ? 'Sieg' : r.outcome === 'defeat' ? 'Niederlage' : 'Zeitlimit'} in Runde ${r.turns}${r.defeatReason ? ` (${r.units.find((u) => u.id === r.defeatReason)?.name ?? r.defeatReason})` : ''}, ${r.map.name} ${r.map.width}x${r.map.height}`);
  out.push(`Ziel: ${r.map.objectives.text.victory}`);
  let group = '';
  for (const f of r.frames) {
    if (o.turns && (f.turn < o.turns[0] || f.turn > o.turns[1])) continue;
    if (uids) {
      const hit = (f.actor && uids.has(f.actor)) || f.events.some((e) => [...uids].some((u) => JSON.stringify(e).includes(`"${u}"`)));
      if (!hit) continue;
    }
    const g = `${f.turn}/${f.team}`;
    if (g !== group) {
      group = g;
      out.push('', `=== Runde ${f.turn}, ${phaseName[f.team] ?? f.team} ===`);
    }
    const tag = `[${String(f.index).padStart(3)}] `;
    const lines = f.text.length ? f.text : ['(keine Ereignisse)'];
    lines.forEach((l, i) => out.push(`${i === 0 ? tag : ' '.repeat(tag.length)}${l}`));
    if (o.reasons !== false && f.decision) for (const l of describeDecision(f.decision, ctx)) out.push(`${' '.repeat(tag.length)}  -> ${l}`);
  }
  return out;
}
