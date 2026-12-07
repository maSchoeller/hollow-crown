/**
 * SIDE-OBJECTIVE TRACK of the simulated player (knob `sideObjectives`, numbers in `simulation.player`; design
 * research/ai-realism-design.md section 6). The dispatcher (`autoCommand` in autoplay.ts) calls `sideSteering` for every unit it
 * evaluates; the steering never issues commands: the dispatcher merges its numbers into the values it already uses (errand targets,
 * danger tolerance, retreat thresholds), `sideChestHunt` widens the chest hunt, `sidePlans` re-scores attacks on a boss.
 * With the knob off every function here returns the neutral answer and touches nothing (bit-identical old play).
 *
 * Guard (never trade the main victory for a side objective): a goal unit (reach/seize/escape) is never steered; a unit that must
 * survive gets only caution; errands beside a defended ward need the foes far from the ward; chest hunting stops while a defended
 * ward is threatened and never runs on escort maps; no_downs/turn_limit shifts never override `lowHp`/`vip` caps (the dispatcher
 * applies them on top of its own rules).
 * Trace: `SideSteering.marks` are turned into tags `side:<objective id>:<what>` by `sideExplain`.
 */
import { resolvedMap } from '../battle/difficultyMap';
import type { Pos } from '../defs';
import type { GameData } from '../gameData';
import type { SideObjectiveDef } from '../mapDefs';
import { activeVictory } from '../battle/activeVictory';
import { chestHuntPending } from '../battle/objectives';
import { expectedDamage, forecast } from '../rules/combat';
import { itemDef } from '../rules/items';
import type { BattleState, BattleUnit } from '../state';
import { active, dist } from '../util';
import type { Plan } from './ai';
import type { ResolvedStyle } from './autoCtx';
import type { AiExplain } from './trace';

/** Why a decision carries a side tag (becomes `side:<id>:<what>`). */
export type SideWhat = 'village' | 'chest' | 'recruit' | 'careful' | 'rush' | 'ward' | 'kill' | 'hold' | 'lost';
export interface SideMark {
  id: string;
  what: SideWhat;
}

/** What the side objectives change for one unit this call. All zero / empty / false = no effect. */
export interface SideSteering {
  /** extra tiles the unit may head for as errands (villages, chests, a recruitable foe) */
  errands: Pos[];
  /** the unit runs its errands although a defended ward is under attack (`guarding` is ignored) */
  ignoreGuard: boolean;
  /** the unit runs no errand at all (a rush for the turn limit) */
  dropErrands: boolean;
  /** added to the unit's errand danger tolerance */
  errandDanger: number;
  /** added to the HP share (percent) below which the unit plays safe */
  lowHp: number;
  /** added to the HP share (percent) below which the unit drinks a potion */
  healBelow: number;
  /** added to the unit's movement danger limit (negative = more careful, positive = bolder) */
  dangerShift: number;
  /** a protected NPC the company guards like a defended ward (`protect_npc`) */
  ward?: BattleUnit;
  /** which objectives changed this call and how, for the trace */
  marks: SideMark[];
}

/** The neutral steering, shared: the dispatcher compares nothing by identity, but keep it frozen. */
export const NO_STEERING: SideSteering = Object.freeze({ errands: [], ignoreGuard: false, dropErrands: false, errandDanger: 0, lowHp: 0, healBelow: 0, dangerShift: 0, marks: [] }) as SideSteering;

/** What `autoplay` reports per side objective: was it pursued at all, and when was it given up as lost. */
export type SideLog = Record<string, { tried: boolean; lostAtTurn?: number }>;

export type SideStatus = 'open' | 'done' | 'lost';
export interface SideState {
  def: SideObjectiveDef;
  /** position in the map's list (first listed wins when two compete) */
  index: number;
  status: SideStatus;
}

const cache = new WeakMap<BattleState, { data: GameData; states: SideState[] }>();

/** Weapon types a player unit can use right now (equipped or carried). */
function weaponTypesOf(data: GameData, u: BattleUnit): Set<string> {
  const out = new Set<string>();
  for (const i of [u.equip.mainHand, ...u.bag]) {
    if (!i) continue;
    const t = itemDef(data, i).weaponType;
    if (t) out.add(t);
  }
  return out;
}

const bossOf = (s: BattleState): BattleUnit | undefined => s.units.find((o) => o.team === 'enemy' && o.boss && active(o) && o.pos);

function statusOf(data: GameData, s: BattleState, def: SideObjectiveDef): SideStatus {
  const map = resolvedMap(data, s);
  const company = s.units.filter((o) => o.team === 'player' && active(o) && o.pos);
  switch (def.type) {
    case 'visit_villages': {
      const ids = map.objects.filter((x) => x.type === 'village').map((x) => x.id);
      if (ids.every((id) => s.stats.villagesVisited.includes(id))) return 'done';
      // a razed house cannot be visited any more
      if (s.objects.some((o) => o.type === 'village' && o.state === 'razed')) return 'lost';
      return company.length ? 'open' : 'lost';
    }
    case 'open_chests': {
      const ids = map.objects.filter((x) => x.type === 'chest').map((x) => x.id);
      if (ids.every((id) => s.stats.chestsOpened.includes(id))) return 'done';
      // a chest that is buried (rockfall) or gone ends the hunt
      return chestHuntPending(data, s) && company.length ? 'open' : 'lost';
    }
    case 'no_downs':
      return s.stats.downs === 0 ? 'open' : 'lost';
    case 'turn_limit': {
      const limit = def.turns ?? Infinity;
      if (s.turn > limit) return 'lost';
      // a battle that cannot end before its own turn count cannot meet a shorter limit
      const v = activeVictory(map, s);
      if ((v.type === 'survive' || v.type === 'defend') && v.turns > limit) return 'lost';
      return 'open';
    }
    case 'kill_with': {
      if (s.stats.bossKilledWith !== undefined) return s.stats.bossKilledWith === def.weaponType ? 'done' : 'lost';
      if (!bossOf(s)) return 'lost';
      return company.some((o) => weaponTypesOf(data, o).has(def.weaponType!)) ? 'open' : 'lost';
    }
    case 'recruit': {
      if (def.unit && s.stats.recruited.includes(def.unit)) return 'done';
      const t = def.unit ? s.units.find((o) => o.id === def.unit) : undefined;
      return t && !t.gone && !t.downed ? 'open' : 'lost';
    }
    case 'protect_npc': {
      const t = def.unit ? s.units.find((o) => o.id === def.unit) : undefined;
      return t && t.gone !== 'dead' && !t.downed ? 'open' : 'lost';
    }
  }
  return 'lost';
}

/** The state of every side objective of the map (cached per battle state). */
export function sideStates(data: GameData, s: BattleState): SideState[] {
  let c = cache.get(s);
  if (!c || c.data !== data) {
    c = { data, states: resolvedMap(data, s).objectives.side.map((def, index) => ({ def, index, status: statusOf(data, s, def) })) };
    cache.set(s, c);
  }
  return c.states;
}

export const isGoalUnit = (data: GameData, s: BattleState, u: BattleUnit): boolean => {
  const v = activeVictory(resolvedMap(data, s), s);
  return (v.type === 'reach' || v.type === 'seize' || v.type === 'escape') && (v.type !== 'reach' || !v.unit || v.unit === u.id) && (v.type !== 'seize' || u.flags.includes('seizer'));
};

/** The foes that stand within `r` tiles of `p`. */
const foesNear = (s: BattleState, p: Pos, r: number): boolean => s.units.some((o) => o.team === 'enemy' && active(o) && o.pos && dist(o.pos, p) <= r);

/** Writes what the steering did into the run's log: the first call that sees an objective lost stamps the turn. */
function note(log: SideLog | undefined, states: SideState[], tried: string[], s: BattleState): string[] {
  if (!log) return [];
  const newlyLost: string[] = [];
  for (const st of states) {
    const e = (log[st.def.id] ??= { tried: false });
    if (tried.includes(st.def.id)) e.tried = true;
    if (st.status === 'lost' && e.lostAtTurn === undefined && e.tried) {
      e.lostAtTurn = s.turn;
      newlyLost.push(st.def.id);
    }
  }
  return newlyLost;
}

/**
 * Whether the collector's chest hunt (all shut chests, locks, keys) runs for the side objective `open_chests`: knob on, objective
 * still open, the main goal is not a treasure hunt (that one already hunts, see `chestHuntPending`) and not an escort, and no
 * defended ward is threatened. Marks the objective as tried.
 */
export function sideChestHunt(data: GameData, s: BattleState, style: ResolvedStyle): boolean {
  if (!style.sideObjectives) return false;
  const chest = sideStates(data, s).find((x) => x.def.type === 'open_chests');
  if (!chest || chest.status !== 'open') return false;
  const v = activeVictory(resolvedMap(data, s), s);
  if (v.type === 'treasure' || v.type === 'escort') return false;
  if (v.type === 'defend') {
    const ward = s.units.find((o) => (o.id === v.unit || o.uid === v.unit) && active(o) && o.pos);
    if (ward && foesNear(s, ward.pos!, data.balance.ai.wardGuardRadius)) return false;
  }
  if (style.sideLog) (style.sideLog[chest.def.id] ??= { tried: false }).tried = true;
  return true;
}

/** Hook, called for every unit at the top of its evaluation. Neutral without the knob. */
export function sideSteering(data: GameData, s: BattleState, u: BattleUnit, style: ResolvedStyle): SideSteering {
  if (!style.sideObjectives) return NO_STEERING;
  const states = sideStates(data, s);
  if (!states.length) return NO_STEERING;
  const tune = data.balance.simulation.player;
  const map = resolvedMap(data, s);
  const v = activeVictory(map, s);
  const goalUnit = isGoalUnit(data, s, u);
  const vip = u.flags.includes('mustSurvive');
  const open = states.filter((x) => x.status === 'open');
  const out: SideSteering = { errands: [], ignoreGuard: false, dropErrands: false, errandDanger: 0, lowHp: 0, healBelow: 0, dangerShift: 0, marks: [] };
  const tried: string[] = [];
  const mark = (id: string, what: SideWhat) => {
    out.marks.push({ id, what });
    tried.push(id);
  };
  // the goal unit plays the main victory only
  if (!goalUnit) {
    const ward = v.type === 'defend' ? s.units.find((o) => (o.id === v.unit || o.uid === v.unit) && active(o) && o.pos) : undefined;
    // nearest unacted unit of the company to a tile (the dispatcher sends exactly that one on an errand)
    const nearest = (p: Pos): boolean =>
      s.units.filter((o) => o.team === 'player' && active(o) && o.pos && !o.acted).sort((a, b) => dist(a.pos!, p) - dist(b.pos!, p))[0]?.uid === u.uid;
    // foes far enough from the ward that an errand does not leave it open
    const wardCalm = !ward || !foesNear(s, ward.pos!, tune.wardCalm);
    const cover = !ward || s.units.filter((o) => o.team === 'player' && active(o) && o.pos && o.uid !== u.uid && dist(o.pos, ward.pos!) <= tune.wardCover.radius).length >= tune.wardCover.units;
    const errandOk = wardCalm && cover;
    const turnLimit = open.find((x) => x.def.type === 'turn_limit');
    const rush = !!turnLimit && !vip && s.turn >= (turnLimit.def.turns ?? Infinity) - tune.turnLimit.slack;
    // the rush drops errands only when the turn limit is listed before every errand objective (first listed wins)
    const errandObjs = open.filter((x) => x.def.type === 'visit_villages' || x.def.type === 'open_chests' || x.def.type === 'recruit');
    const dropErrands = rush && errandObjs.every((x) => x.index > turnLimit!.index);
    for (const st of open) {
      const def = st.def;
      switch (def.type) {
        case 'visit_villages': {
          if (dropErrands || vip || !errandOk) break;
          const mine = s.objects.filter((o) => o.type === 'village' && o.state === 'closed').filter((o) => nearest(o.at));
          if (!mine.length) break;
          // a village with a foe in sight is left to the fight
          if (mine.every((o) => foesNear(s, o.at, tune.villageFoeDist))) break;
          out.errandDanger = Math.max(out.errandDanger, tune.sideDanger);
          if (ward) out.ignoreGuard = true;
          mark(def.id, 'village');
          break;
        }
        case 'open_chests': {
          if (dropErrands || vip || !errandOk || !sideChestHunt(data, s, style)) break;
          out.errandDanger = Math.max(out.errandDanger, tune.sideDanger);
          mark(def.id, 'chest');
          break;
        }
        case 'recruit': {
          if (dropErrands || !errandOk) break;
          const target = def.unit ? s.units.find((o) => o.id === def.unit && o.recruit && active(o) && o.pos) : undefined;
          if (!target?.pos || !(target.recruit!.by === 'any' || target.recruit!.by.includes(u.id))) break;
          if (!vip) out.errandDanger = Math.max(out.errandDanger, tune.sideDanger);
          if (ward) out.ignoreGuard = true;
          mark(def.id, 'recruit');
          break;
        }
        case 'no_downs': {
          // careful while nobody has fallen; the numbers are on top of the style's own
          out.lowHp += tune.noDowns.lowHp;
          out.healBelow += tune.noDowns.healBelow;
          out.dangerShift += tune.noDowns.dangerShift;
          mark(def.id, 'careful');
          break;
        }
        case 'turn_limit': {
          if (!rush) break;
          out.dangerShift += tune.turnLimit.dangerShift;
          if (dropErrands) out.dropErrands = true;
          mark(def.id, 'rush');
          break;
        }
        case 'protect_npc': {
          const npc = def.unit ? s.units.find((o) => o.id === def.unit && active(o) && o.pos) : undefined;
          if (!npc || vip || v.type === 'defend' || v.type === 'escort') break;
          out.ward = npc;
          mark(def.id, 'ward');
          break;
        }
        case 'kill_with':
          // handled on the plans (`sidePlans`)
          break;
      }
    }
  }
  const lost = note(style.sideLog, states, tried, s);
  for (const id of lost) out.marks.push({ id, what: 'lost' });
  return out.marks.length || out.errands.length ? out : NO_STEERING;
}

/**
 * Attack plans re-scored for a `kill_with` side objective on a boss map: a hit on the boss with the demanded weapon type earns
 * `killWith.bonus`; a hit with another weapon that would probably kill (>= 30 %) while a matching unit is still alive and unacted
 * loses `killWith.hold` (the last blow is kept for the right weapon). Untested on real content (no map has `kill_with`).
 */
export function sidePlans(data: GameData, s: BattleState, u: BattleUnit, style: ResolvedStyle, plans: Plan[]): Plan[] {
  if (!style.sideObjectives || !plans.length) return plans;
  const kill = sideStates(data, s).find((x) => x.status === 'open' && x.def.type === 'kill_with');
  const boss = kill ? bossOf(s) : undefined;
  if (!kill || !boss || !kill.def.weaponType || isGoalUnit(data, s, u)) return plans;
  const tune = data.balance.simulation.player.killWith;
  const type = kill.def.weaponType;
  const holder = s.units.some((o) => o.uid !== u.uid && o.team === 'player' && active(o) && o.pos && !o.acted && weaponTypesOf(data, o).has(type));
  let used = false;
  const out = plans.map((p): Plan => {
    if (p.action.kind !== 'attack' || p.action.target !== boss.uid) return p;
    const w = [u.equip.mainHand, ...u.bag].find((i) => i?.uid === (p.action as { weapon: string }).weapon);
    if (!w) return p;
    if (itemDef(data, w).weaponType === type) {
      used = true;
      return { ...p, score: p.score + tune.bonus, ...(p.parts ? { parts: { ...p.parts, killWith: tune.bonus } } : {}) };
    }
    if (!holder) return p;
    const chance = expectedDamage(forecast(data, s, u.uid, boss.uid, w.uid, p.to)).killChance;
    if (chance < tune.holdChance) return p;
    used = true;
    return { ...p, score: p.score - tune.hold, ...(p.parts ? { parts: { ...p.parts, killWith: -tune.hold } } : {}) };
  });
  if (used && style.sideLog) (style.sideLog[kill.def.id] ??= { tried: false }).tried = true;
  return out;
}


/**
 * Wraps the trace sink of one unit evaluation: decisions the side objectives shaped get the tag `side:<id>:<what>` (German text in
 * describe.ts). `hpPct` is read when a decision is made (the unit's share of max HP).
 */
export function sideExplain(explain: AiExplain, data: GameData, s: BattleState, steer: SideSteering, style: ResolvedStyle, hpPct: () => number): AiExplain {
  const kill = sideStates(data, s).find((x) => x.status === 'open' && x.def.type === 'kill_with');
  if (!steer.marks.length && !kill) return explain;
  return (d) => {
    const tags: string[] = [];
    const towards = (re: RegExp) => d.kind === 'approach' && re.test(d.note ?? '');
    for (const m of steer.marks) {
      const add = () => tags.push(`side:${m.id}:${m.what}`);
      switch (m.what) {
        case 'lost':
          add();
          break;
        case 'village':
          if ((d.kind === 'errand' && d.note === 'visit') || towards(/towards errands/)) add();
          break;
        case 'recruit':
          if ((d.kind === 'errand' && d.note === 'talk') || towards(/towards errands/)) add();
          break;
        case 'chest':
          if ((d.kind === 'errand' && d.note !== 'visit' && d.note !== 'talk') || towards(/towards (locks|treasure|errands)/)) add();
          break;
        case 'ward':
          if (towards(/towards ward/)) add();
          break;
        case 'rush':
          if (d.kind === 'approach' || d.kind === 'attack') add();
          break;
        case 'careful': {
          const h = hpPct();
          // only where the raised thresholds made the difference
          if ((d.kind === 'heal' && h >= style.healBelow) || (d.kind === 'approach' && h >= style.lowHp && h < style.lowHp + steer.lowHp)) add();
          break;
        }
        default:
          break;
      }
    }
    const killWith = d.kind === 'attack' ? d.parts?.killWith : undefined;
    if (kill && killWith) tags.push(`side:${kill.def.id}:${killWith > 0 ? 'kill' : 'hold'}`);
    explain(tags.length ? { ...d, tags: [...(d.tags ?? []), ...tags] } : d);
  };
}
