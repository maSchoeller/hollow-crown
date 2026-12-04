/**
 * Balancing lab: reading a `BattleRecord`, pure and browser-safe. The summary of who did what (`summarize`), the cut of an enemy phase
 * into one frame per acting foe (`splitSegments`), and the German protocol (`protocolLines`, `recordContext`, `matchUnits`): the protocol
 * viewer of the UI needs `recordContext` to render `Frame.decision` with `describeDecision`. Recording itself is tools/balance/record.ts.
 */
import type { GameEvent } from '../core';
import type { Frame, BattleRecord, RecordLoss, RecordSummary, RecordUnit, UnitBattleSummary } from './balanceTypes';
import { describeDecision, type DescribeContext, type UnitView } from './describe';

/** One segment of a command's events: the frame of one acting foe, or a phase change. */
export interface Segment {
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
  const down = new Set<string>();
  const lastHit = new Map<string, { by?: string; cause: string; damage?: number }>();
  /** the last hit a unit took while it was already down: a downed unit that dies after one was finished off, not bled out */
  const hitWhileDown = new Map<string, { by?: string; cause: string; damage?: number }>();
  const hit = (uid: string, h: { by?: string; cause: string; damage?: number }) => {
    lastHit.set(uid, h);
    if (down.has(uid)) hitWhileDown.set(uid, h);
  };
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
          hit(e.defender, { by: e.attacker, cause: 'strike', damage: e.dmg });
          break;
        }
        case 'damage':
          taken(e.unit, e.amount, e.cause);
          hit(e.unit, { cause: e.cause, damage: e.amount });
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
          if (e.t === 'downed') {
            down.add(e.unit);
            hitWhileDown.delete(e.unit);
          }
          if (!wasDown) s.downs++;
          leave(e.unit, e.t, f.turn);
          // a death of a downed unit: finished off when something hit it after it went down, else it bled out
          const finisher = e.t === 'died' && wasDown ? hitWhileDown.get(e.unit) : undefined;
          const bled = e.t === 'died' && wasDown && !finisher;
          const last = finisher ?? lastHit.get(e.unit);
          if (u.team === 'enemy' && !felled.has(e.unit)) {
            felled.add(e.unit);
            const k = last?.by ? per.get(last.by) : undefined;
            if (k) k.kills++;
          }
          if (u.team === 'player') {
            const by = bled ? undefined : last?.by;
            losses.push({
              uid: e.unit,
              name: u.name,
              kind: e.t,
              ...(e.t === 'died' && wasDown ? { afterDown: true } : {}),
              turn: f.turn,
              frame: f.index,
              ...(by ? { by, byName: byUid.get(by)?.name ?? by } : {}),
              cause: bled ? 'bleed' : (last?.cause ?? 'unknown'),
              ...(!bled && last?.damage !== undefined ? { damage: last.damage } : {}),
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
