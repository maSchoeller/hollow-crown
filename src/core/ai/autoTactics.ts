/**
 * TACTICS TRACK of the simulated player (knobs `focusFire`, `dangerModel`, `terrain`; design research/ai-realism-design.md
 * sections 4, 5 and 2.6). The dispatcher (`autoCommand`, `autoplay` in autoplay.ts) calls the hooks below; at the default knobs every
 * hook returns its input unchanged / "no decision" (the dispatcher relies on that to stay bit-identical).
 *
 * - focusFire (0..1): a phase plan (`planPhase`) picks the foes the group can finish together, assigns units to them and puts the
 *   units in an order (lone killers first, softeners before the finisher). `adjustPlans` adds the focus bonus to the plans.
 * - dangerModel 'damage': the tile danger of a unit is the sum of damage-weighted foes (one foe that takes `dangerFoeShare` of the
 *   unit's HP counts 1), and for a unit that must survive a tile where the foes together could kill it counts at least `lethalDanger`.
 *   A must-survive unit that finds no tile within its limit goes to the least dangerous one instead of staying where it is.
 * - terrain (0..1): among equally near tiles the unit prefers defensive terrain and chokepoints (`tileBonus`).
 * Trace: decisions carry the tags `focus` (+ `focus-by:<finisher>:<n>`, `focus-first`), `terrain`, `danger:damage` (+ `danger:<value>`,
 * `danger-top:<foe>`, `lethal`).
 */
import { resolvedMap } from '../battle/difficultyMap';
import { activeVictory } from '../battle/activeVictory';
import type { GameEvent } from '../events';
import type { GameData } from '../gameData';
import type { BattleState, BattleUnit } from '../state';
import type { Pos } from '../defs';
import { expectedDamage, forecast } from '../rules/combat';
import { lastStandReady } from '../rules/effects';
import { combinedRange, destinations, levelAt, moveCostOf, reachable, threatTiles, weaponRange } from '../rules/movement';
import { computeStats } from '../rules/stats';
import { active, dist, getUnit, inBounds, neighbors, posKey, samePos, terrainAt } from '../util';
import { asleep, attackPlans, type Plan } from './ai';
import { enemyView } from './enemyView';
import type { AutoPhase, AutoStyle, ResolvedStyle, UnitCtx } from './autoCtx';

/** Farther than any walk of a unit plus any walk and reach of a foe (the same bound as the count model in autoplay.ts). */
const DANGER_REACH = 26;

const isPlayerUnit = (o: BattleUnit): boolean => o.team === 'player' && active(o) && !!o.pos;

// ---------------------------------------------------------------------------------------------------------------------------------
// Focus fire and activation order
// ---------------------------------------------------------------------------------------------------------------------------------

interface Cand {
  u: BattleUnit;
  dealt: number;
  taken: number;
  kill: number;
}

/**
 * The plan of one player phase (no randomness, ties by uid): which foes the group can finish together, who is assigned to which foe
 * and in what order the units act. A unit that is not needed for a finish stays free (it plays its own best plan as before).
 */
export function planPhase(data: GameData, s: BattleState, style: Pick<AutoStyle, 'finishDowned' | 'dangerAware'>): AutoPhase {
  const P = data.balance.simulation.player;
  const w = data.balance.ai;
  const over = style.finishDowned !== undefined || style.dangerAware !== undefined ? { finishDowned: style.finishDowned, dangerAware: style.dangerAware } : undefined;
  const units = s.units.filter((o) => isPlayerUnit(o) && !o.acted);
  // per foe: what each unit that can reach it deals (its best plan on that foe), strongest first
  const byTarget = new Map<string, Cand[]>();
  for (const u of units) {
    const seen = new Set<string>();
    for (const p of attackPlans(data, s, u, destinations(s, u, reachable(data, s, u)), undefined, false, over)) {
      if (p.action.kind !== 'attack' || seen.has(p.action.target)) continue;
      seen.add(p.action.target);
      const t = getUnit(s, p.action.target);
      if (t.recruit) continue; // spared: the player talks to it
      const e = expectedDamage(forecast(data, s, u.uid, t.uid, p.action.weapon, p.to));
      const list = byTarget.get(t.uid) ?? [];
      list.push({ u, dealt: e.dealt, taken: e.taken, kill: e.killChance });
      byTarget.set(t.uid, list);
    }
  }
  const victory = activeVictory(resolvedMap(data, s), s);
  const objectiveUnit = victory.type === 'defend' || victory.type === 'escort' ? victory.unit : undefined;
  const finishable: Array<{ t: BattleUnit; cands: Cand[]; value: number }> = [];
  for (const [tid, cands] of byTarget) {
    const t = getUnit(s, tid);
    cands.sort((a, b) => b.dealt - a.dealt || (a.u.uid < b.u.uid ? -1 : 1));
    const missing = 1 - t.hp / computeStats(data, t, { state: s }).maxHp;
    const cls = data.classes[t.classId];
    const healer = !!cls && (cls.weaponGroups.includes('staff') || cls.weaponGroups.includes('anima'));
    // what the foe is worth: a healer, the unit the map is about, one that is already hurt, and how hard it hits back
    const value =
      (healer ? w.healerBonus : 0) +
      (objectiveUnit && (t.id === objectiveUnit || t.uid === objectiveUnit) ? w.objectiveBonus : 0) +
      missing * w.objectiveBonus +
      cands.reduce((m, c) => Math.max(m, c.taken), 0);
    finishable.push({ t, cands, value });
  }
  finishable.sort((a, b) => b.value - a.value || (a.t.uid < b.t.uid ? -1 : 1));
  const taken = new Set<string>();
  const focus: Record<string, string> = {};
  const groups: Record<string, string[]> = {};
  const solo: string[] = [];
  const grouped: string[] = [];
  for (const f of finishable) {
    const free = f.cands.filter((c) => !taken.has(c.u.uid));
    const need = P.focusFinishShare * f.t.hp;
    let sum = 0;
    let n = 0;
    while (n < free.length && sum < need) sum += free[n++]!.dealt;
    if (sum < need) continue; // the units that are left cannot finish it together
    // the softeners act first, the one that takes the least counter damage first; the last one finishes
    const team = free.slice(0, n).sort((a, b) => a.taken - b.taken || (a.u.uid < b.u.uid ? -1 : 1));
    for (const c of team) {
      taken.add(c.u.uid);
      focus[c.u.uid] = f.t.uid;
    }
    groups[f.t.uid] = team.map((c) => c.u.uid);
    if (team.length === 1 && team[0]!.kill >= 0.5) solo.push(team[0]!.u.uid);
    else grouped.push(...groups[f.t.uid]!);
  }
  return { order: [...solo, ...grouped], focus, turn: s.turn, groups, solo };
}

/** One plan per state and per setting of the two flags the plan depends on (`finishDowned`, `dangerAware`). */
const phaseCache = new WeakMap<BattleState, Map<string, AutoPhase>>();

/** The plan in force for this state: the one `autoplay` handed over for the turn, else one made (once per state and style) here. */
function phaseOf(data: GameData, s: BattleState, style: ResolvedStyle): AutoPhase {
  if (style.phase && style.phase.turn === s.turn) return style.phase;
  let perStyle = phaseCache.get(s);
  if (!perStyle) phaseCache.set(s, (perStyle = new Map()));
  const key = `${style.finishDowned}|${style.dangerAware}`;
  let p = perStyle.get(key);
  if (!p) perStyle.set(key, (p = planPhase(data, s, style)));
  return p;
}

const CHANGES = new Set(['died', 'downed', 'fled']);

/**
 * Hook A, called in `autoplay()` before every `autoCommand` of a run: the phase plan to pass on as `style.phase`. `previous` is the
 * plan used for the last command, `events` the events of that command (a kill, down or flight is the reason to replan; undefined at the
 * first command). `undefined` = no plan (focusFire 0): the dispatcher then plays without one.
 */
export function updatePhase(data: GameData, s: BattleState, style: AutoStyle, previous: AutoPhase | undefined, events: readonly GameEvent[] | undefined): AutoPhase | undefined {
  if (!style.focusFire) return undefined;
  if (previous && previous.turn === s.turn && !events?.some((e) => CHANGES.has(e.t))) return previous;
  return planPhase(data, s, style);
}

/**
 * Hook B, called at the top of `autoCommand`: the units in the order they are evaluated (the first unacted one acts). Default is
 * `s.units` itself (the same array); with focus fire the planned units come first in their planned order.
 */
export function rosterFor(data: GameData, s: BattleState, style: ResolvedStyle): readonly BattleUnit[] {
  if (!style.focusFire) return s.units;
  const rank = new Map(phaseOf(data, s, style).order.map((uid, i) => [uid, i] as const));
  if (!rank.size) return s.units;
  const planned = s.units.filter((o) => rank.has(o.uid)).sort((a, b) => rank.get(a.uid)! - rank.get(b.uid)!);
  return [...planned, ...s.units.filter((o) => !rank.has(o.uid))];
}

/**
 * Hook D, called with the unit's finished attack plans (filtered, threat applied, not yet sorted): the focus bonus. A hit on the
 * unit's focus target gets `focusFire * focusBonus`, a hit on any foe that is already hurt half of that scaled by its missing HP
 * (damage is not spread). Default returns `plans` itself.
 */
export function adjustPlans<T extends Plan>(c: UnitCtx, plans: T[]): T[] {
  // a unit that must not fall, or one that is badly hurt, is not talked into a risk by the group's plan
  const f = c.vip || c.hpPct < c.style.lowHp ? 0 : c.style.focusFire;
  if (!f) return plans;
  const bonus = c.data.balance.simulation.player.focusBonus;
  const goal = phaseOf(c.data, c.s, c.style).focus[c.u.uid];
  const missing = new Map<string, number>();
  return plans.map((p) => {
    if (p.action.kind !== 'attack') return p;
    const tid = p.action.target;
    let m = missing.get(tid);
    if (m === undefined) {
      const t = getUnit(c.s, tid);
      m = Math.max(0, 1 - t.hp / computeStats(c.data, t, { state: c.s }).maxHp);
      missing.set(tid, m);
    }
    const add = f * bonus * ((tid === goal ? 1 : 0) + (m * 0.5));
    if (add <= 0) return p;
    return { ...p, score: p.score + add, ...(p.parts ? { parts: { ...p.parts, focus: add } } : {}) };
  });
}

/** Trace tags of a chosen attack plan: whether it is the phase's shared focus, who finishes it, and that the unit acts first. */
export function focusTags(c: UnitCtx, plan: Plan): string[] {
  if (!c.style.focusFire || plan.action.kind !== 'attack' || !plan.parts?.focus) return [];
  const phase = phaseOf(c.data, c.s, c.style);
  const tid = plan.action.target;
  if (phase.focus[c.u.uid] !== tid) return plan.parts.focus > 0 ? ['focus-hurt'] : [];
  const team = phase.groups[tid] ?? [];
  return ['focus', `focus-by:${team[team.length - 1] ?? c.u.uid}:${team.length}`, ...(phase.solo.includes(c.u.uid) ? ['focus-first'] : [])];
}

// ---------------------------------------------------------------------------------------------------------------------------------
// Danger by damage
// ---------------------------------------------------------------------------------------------------------------------------------

const staysPut = (data: GameData, s: BattleState, o: BattleUnit): boolean => !!o.ai && (o.ai.profile === 'hold' || o.ai.profile === 'guard' || asleep(data, s, o));

/**
 * Every tile `o` threatens next phase. A foe that stays put threatens only what it reaches from where it stands; a sleeping `trigger`
 * foe wakes when a hostile stands within its radius and then acts at once, so it also threatens the tiles within its radius that it
 * could attack from awake (or all its tiles when a player unit already stands in the radius).
 */
export function foeTiles(data: GameData, s: BattleState, o: BattleUnit): Set<string> {
  const view = enemyView(data, s, o.uid);
  const tiles = threatTiles(data, view, o, !!staysPut(data, s, o));
  if (o.ai?.profile !== 'trigger' || !asleep(data, s, o) || !o.pos) return tiles;
  const r = o.ai.radius ?? 3;
  const woken = s.units.some((p) => p.team === 'player' && active(p) && p.pos && dist(p.pos, o.pos!) <= r);
  const awake = new Set<string>();
  for (const k of threatTiles(data, view, o, false)) {
    const [x, y] = k.split(',').map(Number) as Pos;
    if (woken || dist([x!, y!], o.pos) <= r) awake.add(k);
  }
  for (const k of tiles) awake.add(k);
  return awake;
}

/** The foes that matter for `u` and every tile each reaches next phase (the loop of `dangerCounts` in autoplay.ts, kept in step with it). */
function foeThreats(data: GameData, s: BattleState, near: Pos): Array<{ foe: BattleUnit; tiles: Set<string> }> {
  const out: Array<{ foe: BattleUnit; tiles: Set<string> }> = [];
  for (const o of s.units) {
    if (o.team !== 'enemy' || !active(o) || !o.pos || dist(near, o.pos) > DANGER_REACH) continue;
    const tiles = foeTiles(data, s, o);
    if (tiles.size) out.push({ foe: o, tiles });
  }
  return out;
}

interface DamageDanger {
  /** foe uid, its weight for this unit and the tiles it reaches */
  foes: Array<{ uid: string; w: number; worst: number; tiles: Set<string> }>;
  /** tiles where the foes together could kill the unit */
  lethal: Set<string>;
}
/** Side information of the danger maps this module made (the map is the key), for the trace. */
const infos = new WeakMap<Map<string, number>, DamageDanger>();

/** A tile at distance `r` from `p` on the board (so a forecast can place a foe there), else the first tile at all. */
function ringTile(s: BattleState, p: Pos, r: number): Pos | null {
  for (const q of [[p[0] + r, p[1]], [p[0] - r, p[1]], [p[0], p[1] + r], [p[0], p[1] - r]] as Pos[]) if (inBounds(s, q)) return q;
  return null;
}

/** What `foe` deals to `u` in one attack: the expected damage and the most (every strike hits). Nothing for a foe that cannot strike. */
function foeDamage(data: GameData, s: BattleState, foe: BattleUnit, u: BattleUnit): { expected: number; worst: number } {
  const weapon = foe.equip.mainHand;
  if (!weapon || !combinedRange(data, s, foe)) return { expected: 0, worst: 0 };
  const from = ringTile(s, u.pos!, weaponRange(data, s, foe, weapon.uid)[1]) ?? foe.pos!;
  const f = forecast(data, s, foe.uid, u.uid, weapon.uid, from);
  if (!f.attacker.canStrike || f.attacker.hit <= 0) return { expected: 0, worst: 0 };
  return { expected: expectedDamage(f).dealt, worst: f.attacker.damage * f.attacker.strikes };
}

/** Tile danger of `u` by damage: Σ over the foes that reach the tile of `clamp(expected damage / (HP × share), floor, cap)`. */
function damageDanger(data: GameData, s: BattleState, u: BattleUnit): Map<string, number> {
  const P = data.balance.simulation.player;
  const map = new Map<string, number>();
  const worst = new Map<string, number>();
  const foes: DamageDanger['foes'] = [];
  for (const { foe: o, tiles } of foeThreats(data, s, u.pos!)) {
    const dmg = foeDamage(data, s, o, u);
    const w = dmg.expected > 0 ? Math.min(P.dangerFoeCap, Math.max(P.dangerFoeFloor, dmg.expected / (Math.max(1, u.hp) * P.dangerFoeShare))) : P.dangerFoeFloor;
    foes.push({ uid: o.uid, w, worst: dmg.worst, tiles });
    for (const k of tiles) {
      map.set(k, (map.get(k) ?? 0) + w);
      worst.set(k, (worst.get(k) ?? 0) + dmg.worst);
    }
  }
  const lethal = new Set<string>();
  // the unit that must not fall counts a tile where the foes together could kill it as dangerous as the lethal limit says
  // a ready last stand (easy, normal) leaves the lord at 1 HP once: no tile is lethal for him until it is used, then he counts like any unit at 1 HP
  if (u.flags.includes('mustSurvive') && !lastStandReady(data, s, u))
    for (const [k, sum] of worst)
      if (sum >= u.hp) {
        lethal.add(k);
        map.set(k, Math.max(map.get(k) ?? 0, P.lethalDanger));
      }
  infos.set(map, { foes, lethal });
  return map;
}

/**
 * Hook C, called for each unit before it is evaluated: the tile danger map to use for it. `all` is the count map of the whole
 * company (`dangerCounts`). Default returns `all` itself; the damage model builds a map for this unit.
 */
export function unitDanger(data: GameData, s: BattleState, u: BattleUnit, style: ResolvedStyle, all: Map<string, number>): Map<string, number> {
  return style.dangerModel === 'damage' ? damageDanger(data, s, u) : all;
}

/**
 * Hook G, called for each attack plan: the danger of the plan's tile with the attacked foe taken into account. The map of
 * `unitDanger` counts the foe that is about to be attacked; when the attack kills it (chance >= `lethalKillChance`) it cannot strike
 * back, so it drops out (otherwise a finishing blow next to a nearly dead foe looks lethal and the lord walks away from it).
 * Otherwise it counts by its chance to survive. `lethal` = a unit that must survive stands where the remaining foes could kill it.
 * `undefined` = the count model or no attack: the map value stands.
 */
export function planThreat(c: UnitCtx, plan: Plan): { danger: number; lethal: boolean } | undefined {
  if (c.style.dangerModel !== 'damage' || plan.action.kind !== 'attack') return undefined;
  const info = infos.get(c.danger);
  if (!info) return undefined;
  const { data, s, u } = c;
  const target = plan.action.target;
  const key = posKey(plan.to);
  const mine = info.foes.find((f) => f.uid === target);
  if (!mine || !mine.tiles.has(key)) return { danger: c.danger.get(key) ?? 0, lethal: c.vip && info.lethal.has(key) }; // the target does not reach the tile: the map is right
  const P = data.balance.simulation.player;
  const kill = expectedDamage(forecast(data, s, u.uid, target, plan.action.weapon, plan.to)).killChance;
  const dead = kill >= P.lethalKillChance;
  let danger = 0;
  let worst = 0;
  for (const f of info.foes) {
    if (!f.tiles.has(key)) continue;
    const share = f.uid === target ? (dead ? 0 : 1 - kill) : 1;
    danger += f.w * share;
    worst += f.uid === target && dead ? 0 : f.worst;
  }
  const lethal = c.vip && !lastStandReady(data, s, u) && worst >= u.hp;
  return { danger: lethal ? Math.max(danger, P.lethalDanger) : danger, lethal };
}

/**
 * Hook F, called in the movement fallback right after `approach` chose `to`: a unit that must survive and found no tile within its
 * danger limit (`approach` leaves it where it stands) goes to the least dangerous tile it can reach (lethal ones count most), the
 * nearest to its `targets` among equals. Everyone else, and the count model, keep `to`.
 */
export function safestTile(c: UnitCtx, to: Pos, maxDanger: number, targets: Pos[]): Pos {
  if (c.style.dangerModel !== 'damage' || !c.vip || (c.danger.get(posKey(to)) ?? 0) <= maxDanger) return to;
  let best = to;
  let bestD = c.danger.get(posKey(to)) ?? 0;
  let bestNear = Math.min(...targets.map((t) => dist(to, t)), 999);
  for (const p of [c.u.pos!, ...c.dests]) {
    const d = c.danger.get(posKey(p)) ?? 0;
    const near = Math.min(...targets.map((t) => dist(p, t)), 999);
    if (d < bestD - 1e-9 || (Math.abs(d - bestD) <= 1e-9 && near < bestNear)) {
      best = p;
      bestD = d;
      bestNear = near;
    }
  }
  return best;
}

// ---------------------------------------------------------------------------------------------------------------------------------
// Terrain
// ---------------------------------------------------------------------------------------------------------------------------------

/**
 * Hook E, called in the movement fallback: a bonus (higher is better, below one path step = 10) per tile that breaks ties between
 * equally near tiles (terrain, chokepoints). `undefined` = no tie-break (the old `near * 10 + danger`).
 */
export function tileBonus(c: UnitCtx): ((p: Pos) => number) | undefined {
  const k = c.style.terrain;
  if (!k) return undefined;
  const { data, s, u } = c;
  const P = data.balance.simulation.player;
  const allies = new Set(s.units.filter((o) => o.uid !== u.uid && isPlayerUnit(o)).map((o) => posKey(o.pos!)));
  // an open side is a neighbour a foot soldier can stand on; walls, water, the map edge and allies close it
  const blocked = (p: Pos): number =>
    neighbors(p).filter((n) => !inBounds(s, n) || moveCostOf(data, terrainAt(s, n), 'foot') === null || allies.has(posKey(n))).length;
  return (p) => {
    const terr = data.terrain[terrainAt(s, p)];
    const ground = ((terr?.def ?? 0) + (terr?.avoid ?? 0) / 10) * 0.5 + levelAt(data, s, p) * data.balance.ai.highGroundBonus;
    return k * Math.max(-9, Math.min(9, P.terrainWeight * ground + P.chokeWeight * blocked(p)));
  };
}

/**
 * Trace tags of a movement decision (explain only). `alt` re-runs the tile choice with another danger map or without the terrain
 * bonus: when the answer differs, the damage model or the terrain tie-break decided the tile.
 */
export function approachTags(
  c: UnitCtx,
  to: Pos,
  alt: (danger: Map<string, number>, bonus: ((p: Pos) => number) | undefined) => Pos,
  allDanger: Map<string, number>,
  bonus: ((p: Pos) => number) | undefined,
): string[] {
  const tags: string[] = [];
  const key = posKey(to);
  if (c.style.dangerModel === 'damage') {
    const info = infos.get(c.danger);
    // the tile's danger and whether it is lethal are always shown: the limit alone does not tell where the unit really stands
    const differs = !samePos(alt(allDanger, bonus), to);
    if (differs) tags.push('danger:damage');
    tags.push(`danger:${Math.round((c.danger.get(key) ?? 0) * 10) / 10}`);
    if (info?.lethal.has(key)) tags.push('lethal');
    if (differs) {
      const top = info?.foes.filter((f) => f.tiles.has(key)).sort((a, b) => b.w - a.w || (a.uid < b.uid ? -1 : 1))[0];
      if (top) tags.push(`danger-top:${top.uid}`);
    }
  }
  if (bonus && !samePos(alt(c.danger, undefined), to)) tags.push('terrain');
  return tags;
}
