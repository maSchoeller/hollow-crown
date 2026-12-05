import type { Pos, Team } from '../defs';
import type { GameData } from '../gameData';
import type { GameEvent } from '../events';
import { attackTargets, staffTargets } from '../battle/actions';
import { applyAct, doAction, doMove, finishUnit } from '../battle/act';
import type { Action } from '../battle/commands';
import { activeVictory } from '../battle/activeVictory';
import { checkObjectives, mapOf, runTriggers } from '../battle/objectives';
import { deathless, fleesAtZero, withdraw } from '../rules/effects';
import { expectedDamage, forecast, type Forecast } from '../rules/combat';
import { ballistaForecast, ballistaTargets } from '../rules/ballista';
import { COST_SCALE, minStepCost, crewSpots, holdZone, levelAt, levelStep, moveCost, stepCost, destinations, pathTo, reachable, threatTiles, waitsToJoin, walkPath } from '../rules/movement';
import { castSource, castTargets, fireArea } from '../rules/cast';
import { computeStats } from '../rules/stats';
import { recordKill } from '../rules/chronicle';
import { itemDef } from '../rules/items';
import { afterActionMove } from '../rules/skills';
import type { BattleState, BattleUnit } from '../state';
import { enemyView } from './enemyView';
import { active, areaTiles, dist, getUnit, inBounds, isAlly, isHostile, neighbors, onMap, posKey, samePos, terrainAt, tileIndex } from '../util';

export interface Plan {
  to: Pos;
  action: Action;
  score: number;
  /** The named terms of `score` (only when asked for, see `attackPlans`). */
  parts?: Record<string, number>;
  /** English key facts of a plan the simulated player's support track made (aim, command); shown in the protocol. */
  note?: string;
}

/**
 * Multi-source distance field (movement cost, ignoring units) – used to walk towards goals. With `avoid` (hold zone tiles,
 * story 2.4) a tile of the set is never passed through: it may start a way (the unit stands there) or end one (a goal).
 */
function distanceField(data: GameData, s: BattleState, u: BattleUnit, goals: Pos[], avoid?: Set<string>): Map<string, number> {
  const out = new Map<string, number>();
  const mt = data.classes[u.classId]!.moveType;
  // one bucket per 1/COST_SCALE of cost (index = COST_SCALE × cost) instead of a sorted list: the frontier of a 30×40 map is too long to sort for every tile
  const buckets: Pos[][] = [];
  for (const g of goals) {
    if (!inBounds(s, g)) continue;
    out.set(posKey(g), 0);
    (buckets[0] ??= []).push(g);
  }
  for (let b = 0; b < buckets.length; b++) {
    const c = b / COST_SCALE;
    for (const p of buckets[b] ?? []) {
      const key = posKey(p);
      if (out.get(key) !== c || (avoid && c > 0 && avoid.has(key))) continue;
      // cost of stepping from n into p (symmetric enough for grids)
      const enter = c + Math.max(minStepCost(data), moveCost(data, s, u, p) ?? 1);
      for (const n of neighbors(p)) {
        if (stepCost(data, s, u, p, n) === null) continue;
        // a climb up or down a ladder costs the same both ways
        const total = enter + levelStep(data, s, p, n, mt)!;
        const k = posKey(n);
        if ((out.get(k) ?? Infinity) <= total) continue;
        out.set(k, total);
        (buckets[total * COST_SCALE] ??= []).push(n);
      }
    }
  }
  return out;
}

function hostileUnits(s: BattleState, u: BattleUnit): BattleUnit[] {
  return s.units.filter((o) => onMap(o) && isHostile(o.team, u.team) && !o.untargetable);
}

/** The hostiles the unit goes for: those of its preferred team (`ai.prefer`) while any of them is active, else every hostile. */
function preyUnits(s: BattleState, u: BattleUnit): BattleUnit[] {
  const all = hostileUnits(s, u);
  const prefer = u.ai?.prefer;
  if (!prefer) return all;
  const preferred = all.filter((o) => o.team === prefer && active(o));
  return preferred.length ? preferred : all;
}

/** The goal tile the field leads to from `from` (follows the falling values down to 0). */
function descendToGoal(field: Map<string, number>, from: Pos): Pos | null {
  let p = from;
  let v = field.get(posKey(p));
  while (v !== undefined && v > 0) {
    let next: Pos | null = null;
    let nv = v;
    for (const n of neighbors(p)) {
      const w = field.get(posKey(n));
      if (w !== undefined && w < nv) {
        next = n;
        nv = w;
      }
    }
    if (!next) return null;
    p = next;
    v = nv;
  }
  return v === 0 ? p : null;
}

/**
 * Halten (story 2.4): if a way around the hold zones of hostile vanguards costs at most `classActions.hold.detourMax` more
 * movement than the shortest way to the same goal tile, the AI takes the way around (returned field, with the hold tiles
 * it must not stop on); otherwise it walks in and is stopped there.
 */
function detourAround(data: GameData, s: BattleState, u: BattleUnit, field: Map<string, number>, hold: Set<string>): { field: Map<string, number>; skip: Set<string> } | null {
  const here = field.get(posKey(u.pos!));
  const goal = here === undefined ? null : descendToGoal(field, u.pos!);
  if (here === undefined || !goal) return null;
  const around = distanceField(data, s, u, [goal], hold);
  const way = around.get(posKey(u.pos!));
  if (way === undefined || way - here > data.balance.classActions.hold.detourMax) return null;
  const skip = new Set(hold);
  skip.delete(posKey(goal));
  return { field: around, skip };
}

export function bestApproach(data: GameData, s: BattleState, u: BattleUnit, goals: Pos[]): Pos | null {
  if (!goals.length || !u.pos) return null;
  let field = distanceField(data, s, u, goals);
  const reach = reachable(data, s, u);
  const hold = holdZone(data, s, u.team);
  let skip: Set<string> | undefined;
  if (hold.size) {
    const detour = detourAround(data, s, u, field, hold);
    if (detour) {
      field = detour.field;
      skip = detour.skip;
    }
  }
  let best: Pos | null = null;
  let bestVal = Infinity;
  let bestCost = Infinity;
  for (const p of destinations(s, u, reach)) {
    if (skip?.has(posKey(p))) continue;
    const v = field.get(posKey(p)) ?? Infinity;
    const c = reach.get(posKey(p))!.cost;
    if (v < bestVal || (v === bestVal && c < bestCost)) {
      best = p;
      bestVal = v;
      bestCost = c;
    }
  }
  if (!best || bestVal === Infinity) return null;
  return samePos(best, u.pos) ? null : best;
}

/**
 * Values that replace the difficulty's AI flags for one caller: the simulated player decides for itself how it treats downed foes
 * and whether it avoids threatened tiles (profile knobs `finishDowned`, `dangerAware`), the difficulty flags belong to the enemy AI.
 * A missing field keeps the difficulty's value; no override at all is the old behaviour.
 */
export interface ScoreOverride {
  finishDowned?: 'never' | 'fallback' | 'prefer';
  dangerAware?: boolean;
}

/**
 * Attacks per target in the running enemy phase (decision D5, 2026-12-04): `runAiPhase` owns it, it lives only for that one call
 * (the phase is resolved in one go), so it is neither saved nor reset and replays reproduce it.
 * Only the enemy team's plans read it; the simulated player never passes one.
 */
type SpreadCount = Map<string, number>;
/** Marker key in the spread map: this lord's last stand fired in the running enemy phase. */
const STOOD_PREFIX = 'stood:';

/** What scoring a plan needs once per unit (`attackPlans`, `ballistaPlans`). */
function scoreContext(data: GameData, s: BattleState, u: BattleUnit, over?: ScoreOverride, spread?: SpreadCount) {
  const base = data.balance.difficulty[s.settings.difficulty];
  const diff =
    over && (over.finishDowned !== undefined || over.dangerAware !== undefined)
      ? { ...base, ...(over.finishDowned !== undefined ? { aiFinishDowned: over.finishDowned } : {}), ...(over.dangerAware !== undefined ? { aiDangerAware: over.dangerAware } : {}) }
      : base;
  const victory = activeVictory(mapOf(data, s), s);
  const objectiveUnit = victory.type === 'defend' || victory.type === 'escort' ? victory.unit : undefined;
  const danger = diff.aiDangerAware ? dangerMap(data, s, u) : undefined;
  // spread and spare-the-lord are enemy-team rules: the simulated player never sees them
  return { diff, w: data.balance.ai, objectiveUnit, danger, spread: u.team === 'enemy' ? spread : undefined };
}
type ScoreContext = ReturnType<typeof scoreContext>;

/** A downed target where finishing is off, or nothing dies (noDeath map), is worth no plan. */
const skipTarget = (data: GameData, s: BattleState, ctx: ScoreContext, t: BattleUnit): boolean =>
  (t.downed && (ctx.diff.aiFinishDowned === 'never' || deathless(data, s, t))) ||
  // a lord whose last stand fired in this phase (easy, normal) is left alone until the player has had a turn
  (!!ctx.diff.aiSpreadTargets && !!ctx.spread?.has(STOOD_PREFIX + t.uid));

/** Targets a unit is sent after (objective unit, lieutenant grudge, hunt profile, preferred prey): spreading leaves these alone. */
const explicitTarget = (u: BattleUnit, t: BattleUnit, objectiveUnit: string | undefined): boolean =>
  (!!objectiveUnit && (t.id === objectiveUnit || t.uid === objectiveUnit)) ||
  (!!u.lieutenant && (u.grudge ?? 0) >= 1 && !!u.grudgeTarget && t.id === u.grudgeTarget) ||
  u.ai?.profile === 'hunt' ||
  !!u.ai?.prefer;

/** Score of striking `t` from `pos` with the forecast `f`: one formula for attacks and ballista shots. */
function planScore(data: GameData, s: BattleState, u: BattleUnit, ctx: ScoreContext, t: BattleUnit, pos: Pos, f: Forecast, parts?: Record<string, number>): number {
  const { diff, w, objectiveUnit, danger, spread } = ctx;
  const e = expectedDamage(f);
  let score = e.dealt + w.killChanceWeight * e.killChance - w.counterWeight * e.taken;
  if (parts) {
    parts.dealt = e.dealt;
    parts.kill = w.killChanceWeight * e.killChance;
    parts.counter = -w.counterWeight * e.taken;
  }
  const tCls = data.classes[t.classId]!;
  if (tCls.weaponGroups.includes('staff') || tCls.weaponGroups.includes('anima')) {
    score += w.healerBonus;
    if (parts) parts.healer = w.healerBonus;
  }
  if (t.hp <= Math.min(...hostileUnits(s, u).filter(active).map((o) => o.hp))) {
    score += w.lowestHpBonus;
    if (parts) parts.lowestHp = w.lowestHpBonus;
  }
  if (objectiveUnit && (t.id === objectiveUnit || t.uid === objectiveUnit)) {
    score += w.objectiveBonus;
    if (parts) parts.objective = w.objectiveBonus;
  }
  if (u.lieutenant && (u.grudge ?? 0) >= 1 && u.grudgeTarget && t.id === u.grudgeTarget) {
    score += w.grudgeTargetBonus;
    if (parts) parts.grudge = w.grudgeTargetBonus;
  }
  // spread the attacks (easy, normal): a target already struck in this phase is worth less, a sure kill and explicit targets are not
  const struck = diff.aiSpreadTargets && spread && u.team === 'enemy' ? (spread.get(t.uid) ?? 0) : 0;
  if (struck > 0 && e.killChance < w.spreadSureKillPercent / 100 - 1e-9 && !explicitTarget(u, t, objectiveUnit)) {
    const pen = struck * w.spreadPenalty;
    score -= pen;
    if (parts) parts.spread = -pen;
  }
  if (t.downed) {
    const before = score;
    score = diff.aiFinishDowned === 'prefer' ? score + w.objectiveBonus : -1000 + score;
    if (parts) parts.downed = score - before;
  }
  const terr = data.terrain[terrainAt(s, pos)];
  const terrain = ((terr?.def ?? 0) + (terr?.avoid ?? 0) / 10) * 0.5;
  score += terrain;
  const high = levelAt(data, s, pos) * w.highGroundBonus;
  score += high;
  if (parts) {
    parts.terrain = terrain;
    parts.highGround = high;
  }
  if (danger) {
    const d = (danger.get(posKey(pos)) ?? 0) * w.dangerPerAttacker;
    score -= d;
    if (parts) parts.dangerAware = -d;
  }
  return score;
}

const byScore = (a: Plan, b: Plan) => b.score - a.score || a.to[1] - b.to[1] || a.to[0] - b.to[0];

export function attackPlans(data: GameData, s: BattleState, u: BattleUnit, origins: Pos[], onlyTarget?: string, withParts?: boolean, over?: ScoreOverride, spread?: SpreadCount): Plan[] {
  const ctx = scoreContext(data, s, u, over, spread);
  const plans: Plan[] = [];
  const prey = u.ai?.prefer ? new Set(preyUnits(s, u).map((o) => o.uid)) : undefined;
  for (const pos of origins) {
    const targets = attackTargets(data, s, u, pos);
    for (const [tid, weapons] of Object.entries(targets)) {
      if (onlyTarget && tid !== onlyTarget) continue;
      if (prey && !prey.has(tid)) continue; // ai.prefer: no strike at another team while the preferred one is on the map
      const t = getUnit(s, tid);
      if (skipTarget(data, s, ctx, t)) continue; // nothing to finish on a noDeath map
      for (const wid of weapons) {
        const f = forecast(data, s, u.uid, tid, wid, pos);
        const parts = withParts ? {} : undefined;
        const score = planScore(data, s, u, ctx, t, pos, f, parts);
        plans.push(parts ? { to: pos, action: { kind: 'attack', target: tid, weapon: wid }, score, parts } : { to: pos, action: { kind: 'attack', target: tid, weapon: wid }, score });
      }
    }
  }
  plans.sort(byScore);
  // fallback rule on Normal: finish downed units only if nothing else is attackable
  return plans;
}

/**
 * Balliste (story 11.6): the shots the unit could fire from `origins` (tiles beside a ballista), scored like attacks, best first.
 * The enemy AI passes its `crewSpots` (hold walks to a ballista, the others shoot only from where they stand), the autoplay its walk.
 */
export function ballistaPlans(data: GameData, s: BattleState, u: BattleUnit, origins: Pos[], withParts?: boolean, over?: ScoreOverride, spread?: SpreadCount): Plan[] {
  const plans: Plan[] = [];
  if (!origins.length || !s.objects.some((o) => o.type === 'ballista')) return plans;
  const ctx = scoreContext(data, s, u, over, spread);
  const done = new Set<string>();
  for (const pos of origins) {
    if (done.has(posKey(pos))) continue;
    done.add(posKey(pos));
    for (const [object, targets] of Object.entries(ballistaTargets(data, s, u, pos))) {
      for (const tid of targets) {
        const t = getUnit(s, tid);
        if (skipTarget(data, s, ctx, t)) continue;
        const f = ballistaForecast(data, s, u.uid, object, tid, pos);
        const parts = withParts ? {} : undefined;
        const score = planScore(data, s, u, ctx, t, pos, f, parts);
        plans.push(parts ? { to: pos, action: { kind: 'ballista', object, target: tid }, score, parts } : { to: pos, action: { kind: 'ballista', object, target: tid }, score });
      }
    }
  }
  plans.sort(byScore);
  return plans;
}

/** A strike whose forecast the caller made itself (a class action such as `aim`), for `classPlans`. */
export interface ClassShot {
  action: Action;
  target: string;
  forecast: Forecast;
  note?: string;
}

/** Plans for class-action strikes from `pos`, scored exactly like attacks (same formula, same downed-foe rule), best first. Simulated player only. */
export function classPlans(data: GameData, s: BattleState, u: BattleUnit, pos: Pos, shots: ClassShot[], withParts?: boolean, over?: ScoreOverride): Plan[] {
  if (!shots.length) return [];
  const ctx = scoreContext(data, s, u, over);
  const plans: Plan[] = [];
  for (const shot of shots) {
    const t = getUnit(s, shot.target);
    if (skipTarget(data, s, ctx, t)) continue;
    const parts = withParts ? {} : undefined;
    const score = planScore(data, s, u, ctx, t, pos, shot.forecast, parts);
    plans.push({ to: pos, action: shot.action, score, ...(parts ? { parts } : {}), ...(shot.note ? { note: shot.note } : {}) });
  }
  plans.sort(byScore);
  return plans;
}

/** Profiles whose elementalists may cast instead of attacking (story 2.5): all but flee, raider and support. */
const CAST_PROFILES = new Set(['aggressive', 'hold', 'guard', 'hunt', 'trigger']);

/** Goal tiles of the mission the player walks to (reach, seize, escape); none for rout, boss, defend and survive. */
function goalTiles(data: GameData, s: BattleState): Pos[] {
  const v = activeVictory(mapOf(data, s), s);
  return v.type === 'reach' || v.type === 'seize' || v.type === 'escape' ? areaTiles(v.area) : [];
}

/**
 * Wirken of an enemy elementalist (story 2.5), only fire and earth. Fire: at least `ai.castMinTargets` more player units than
 * own units in the spread area (target plus flammable neighbours). Earth: a wall that makes the way of a player unit to the
 * goal at least `ai.castWallDetour` longer or blocks it (distance field with and without the wall, no goal tile = no wall).
 * Never when the best attack would kill for sure (`ai.castLethalChance`). Returns null when casting does not pay.
 */
function castPlan(data: GameData, s: BattleState, u: BattleUnit, origins: Pos[]): Plan | null {
  const w = data.balance.ai;
  const { src } = castSource(data, s, u);
  if (!src || (src.element !== 'fire' && src.element !== 'earth')) return null;
  const attacks = attackPlans(data, s, u, origins);
  const best = attacks.find((p) => p.score > -500) ?? attacks[0];
  if (best && best.action.kind === 'attack') {
    const e = expectedDamage(forecast(data, s, u.uid, best.action.target, best.action.weapon, best.to));
    if (e.killChance * 100 >= w.castLethalChance) return null;
  }
  const foes = hostileUnits(s, u).filter(active);
  const plans: Plan[] = [];
  if (src.element === 'fire') {
    const friends = s.units.filter((o) => active(o) && isAlly(o.team, u.team));
    for (const pos of origins) {
      for (const at of castTargets(data, s, u, pos)) {
        const keys = new Set(fireArea(data, s, at).map(posKey));
        const inside = (o: BattleUnit) => keys.has(posKey(o.uid === u.uid ? pos : o.pos!));
        const net = foes.filter(inside).length - friends.filter(inside).length;
        if (net >= w.castMinTargets) plans.push({ to: pos, action: { kind: 'cast', at }, score: net });
      }
    }
  } else {
    const goals = goalTiles(data, s);
    if (!goals.length) return null;
    // one goal field per movement type serves all player units of that type
    const groups = new Map<string, { rep: BattleUnit; units: Array<{ u: BattleUnit; base: number }>; field: Map<string, number> }>();
    for (const o of foes) {
      const mt = data.classes[o.classId]!.moveType;
      let g = groups.get(mt);
      if (!g) groups.set(mt, (g = { rep: o, units: [], field: distanceField(data, s, o, goals) }));
      const base = g.field.get(posKey(o.pos!));
      if (base !== undefined) g.units.push({ u: o, base });
    }
    const live = [...groups.values()].filter((g) => g.units.length);
    if (!live.length) return null;
    const impact = new Map<string, number>();
    const delta = (p: Pos): number => {
      const k = posKey(p);
      const known = impact.get(k);
      if (known !== undefined) return known;
      let out = 0;
      // a wall only matters on a shortest way: manhattan distance to the tile (at least the cheapest step per tile) plus its goal distance cannot beat the unit's own distance
      const near = live.some((g) => g.field.has(k) && g.units.some((e) => dist(e.u.pos!, p) * minStepCost(data) + g.field.get(k)! <= e.base));
      if (near && !goals.some((g) => samePos(g, p)) && terrainAt(s, p) !== 'rockwall') {
        const idx = tileIndex(s, p);
        const was = s.terrain[idx]!;
        s.terrain[idx] = 'rockwall';
        try {
          for (const g of live) {
            const walled = distanceField(data, s, g.rep, goals);
            for (const e of g.units) {
              const d = walled.get(posKey(e.u.pos!));
              out = Math.max(out, d === undefined ? 1000 : d - e.base);
            }
          }
        } finally {
          s.terrain[idx] = was;
        }
      }
      impact.set(k, out);
      return out;
    };
    for (const pos of origins) {
      for (const at of castTargets(data, s, u, pos)) {
        const d = delta(at);
        if (d >= w.castWallDetour) plans.push({ to: pos, action: { kind: 'cast', at }, score: d });
      }
    }
  }
  const at = (p: Plan) => (p.action.kind === 'cast' ? p.action.at : p.to);
  plans.sort((a, b) => b.score - a.score || a.to[1] - b.to[1] || a.to[0] - b.to[0] || at(a)[1] - at(b)[1] || at(a)[0] - at(b)[0]);
  return plans[0] ?? null;
}

/** The exit of an escort goal (story 4.8); none for any other goal. */
function exitTiles(data: GameData, s: BattleState): Pos[] {
  const v = mapOf(data, s).objectives.victory; // an escort has no second phase (story 11.8)
  return v.type === 'escort' ? areaTiles(v.area) : [];
}

/**
 * Profile `follow` (story 4.8, escort NPC): stands still until a player unit is within `ai.followRadius`, then walks towards the
 * exit of the escort goal, always ending within that radius of a player unit and avoiding tiles that foes threaten
 * (`ai.followDanger` per foe on the path cost). It never attacks. Returns the tile to move to (null: stay).
 */
function followStep(data: GameData, s: BattleState, u: BattleUnit): Pos | null {
  const w = data.balance.ai;
  const radius = u.ai?.radius ?? w.followRadius;
  const guards = s.units.filter((o) => o.team === 'player' && active(o) && o.pos);
  const near = (p: Pos) => guards.some((g) => dist(g.pos!, p) <= radius);
  if (!u.pos || !near(u.pos)) return null;
  const goals = exitTiles(data, s);
  if (!goals.length) return null;
  const field = distanceField(data, s, u, goals);
  const danger = dangerMap(data, s, u);
  const cost = (p: Pos) => (field.get(posKey(p)) ?? Infinity) + w.followDanger * (danger.get(posKey(p)) ?? 0);
  let best: Pos = u.pos;
  let bestCost = cost(u.pos);
  for (const p of destinations(s, u, reachable(data, s, u))) {
    if (!near(p) && !goals.some((g) => samePos(g, p))) continue;
    const c = cost(p);
    if (c < bestCost) {
      best = p;
      bestCost = c;
    }
  }
  return samePos(best, u.pos) ? null : best;
}

function dangerMap(data: GameData, s: BattleState, u: BattleUnit): Map<string, number> {
  const m = new Map<string, number>();
  for (const o of hostileUnits(s, u)) {
    if (!active(o)) continue;
    for (const k of threatTiles(data, s, o, false, u)) m.set(k, (m.get(k) ?? 0) + 1);
  }
  return m;
}

/**
 * Wolfslauf / Weiterziehen for the AI (review R3): hit and run. After a real action the unit walks on up to its fixed number of
 * fields to the reachable tile that the fewest player units threaten; it stays where it is unless a tile is strictly safer than
 * its own. Ties go to the shorter walk, then to the lower tile key, so the choice is fixed (no randomness).
 */
function retreatAfterAction(data: GameData, real: BattleState, u: BattleUnit, events: GameEvent[]): void {
  const fields = afterActionMove(data, u, real);
  if (fields <= 0 || !active(u) || !u.pos || real.outcome) return;
  const s = enemyView(data, real, u.uid);
  const danger = dangerMap(data, s, u);
  const reach = reachable(data, s, u, u.pos, fields);
  let best: { to: Pos; danger: number; cost: number } | null = null;
  let bestDanger = danger.get(posKey(u.pos)) ?? 0;
  for (const to of destinations(s, u, reach)) {
    if (samePos(to, u.pos)) continue;
    const d = danger.get(posKey(to)) ?? 0;
    const cost = reach.get(posKey(to))?.cost ?? 0;
    const better = d < bestDanger || (best !== null && d === bestDanger && (cost < best.cost || (cost === best.cost && posKey(to) < posKey(best.to))));
    if (better) {
      best = { to, danger: d, cost };
      bestDanger = d;
    }
  }
  if (best) {
    enemyGo(data, real, s, u, best.to, events, fields);
    checkObjectives(data, real, events);
  }
}

/**
 * Story 10.5: walks `u` to `to` the way it planned on what it sees (`view`, from `enemyView`); the real board decides. A hidden shadow
 * on the way stops it on the last free tile before (it does not notice why: no ambush), a trap of its foes on the way stops it on the
 * trap, which springs (`doMove`). Returns whether the unit arrived at `to`. With nothing hidden the walk is the one it always was.
 */
function enemyGo(data: GameData, real: BattleState, view: BattleState, u: BattleUnit, to: Pos, events: GameEvent[], mov?: number): boolean {
  if (!u.pos || samePos(u.pos, to)) return true;
  if (view === real || view.units === real.units) return !doMove(data, real, u, to, events, mov) && samePos(u.pos, to);
  const way = pathTo(reachable(data, view, u, u.pos, mov), to);
  const walk = way.length ? walkPath(data, real, u, way, mov) : null;
  // a way the real board does not allow at all (it should not happen): the unit stays
  if (!walk) return false;
  const sprung = doMove(data, real, u, to, events, mov, walk);
  return !sprung && !walk.cut && samePos(u.pos, to);
}

/** After an interrupted walk (trap, hidden shadow, story 10.5): strike from where it stands if a target is in reach, else wait. */
function strikeFromHere(data: GameData, real: BattleState, u: BattleUnit): Action {
  if (!active(u) || !u.pos || real.outcome) return { kind: 'wait' };
  return attackPlans(data, enemyView(data, real, u.uid), u, [u.pos]).find((p) => p.score > -500)?.action ?? { kind: 'wait' };
}

function healPlan(data: GameData, s: BattleState, u: BattleUnit, origins: Pos[]): Plan | null {
  const below = data.balance.ai.supportHealBelowPercent;
  let best: Plan | null = null;
  for (const pos of origins) {
    for (const tid of staffTargets(data, s, u, pos)) {
      const t = getUnit(s, tid);
      const max = computeStats(data, t).maxHp;
      const pct = (t.hp * 100) / max;
      if (pct >= below) continue;
      const score = 100 - pct;
      if (!best || score > best.score) best = { to: pos, action: { kind: 'staff', target: tid }, score };
    }
  }
  return best;
}

/**
 * On `defend` and `survive` the player wins by waiting, so a foe must not wait for him: a `trigger` unit that nobody has come
 * close to wakes by itself and takes its `then` profile, at its own `wakeTurn` or else at `ai.sleeperWakePercent` of the
 * mission's rounds. A unit with its own `wakeTurn` wakes by it on any kind of mission.
 */
export function wakesByTime(data: GameData, s: BattleState, u: BattleUnit): boolean {
  // an own `wakeTurn` counts on every map (review 2026-12-04: it keeps the last sleepers of a rout from being chased through ten rounds)
  if (u.ai?.wakeTurn !== undefined) return s.turn >= u.ai.wakeTurn;
  // the map's goal, not the active one: after a change to escape (story 11.8) the rounds of the survive part still wake sleepers
  const v = mapOf(data, s).objectives.victory;
  if (v.type !== 'defend' && v.type !== 'survive') return false;
  return s.turn >= Math.ceil((v.turns * data.balance.ai.sleeperWakePercent) / 100);
}

/** A `trigger` unit that has not woken up yet (and does not by time either). */
export function asleep(data: GameData, s: BattleState, u: BattleUnit): boolean {
  return u.ai?.profile === 'trigger' && !u.ai.awake && !wakesByTime(data, s, u);
}

function wake(data: GameData, s: BattleState, u: BattleUnit): void {
  const ai = u.ai!;
  if (ai.profile !== 'trigger' || ai.awake) return;
  const r = ai.radius ?? 3;
  const near = hostileUnits(s, u).some((o) => o.pos && u.pos && dist(o.pos, u.pos) <= r);
  if (near || wakesByTime(data, s, u)) {
    ai.awake = true;
    ai.profile = ai.then ?? 'aggressive';
  }
}

/**
 * Decides and performs one unit's turn. It decides on what it sees (`enemyView`, story 10.5: no hidden shadows, no traps of its foes)
 * and acts on the real board (`real`).
 */
function aiAct(data: GameData, real: BattleState, u: BattleUnit, events: GameEvent[], spread: SpreadCount): void {
  if (!u.pos) return;
  const s = enemyView(data, real, u.uid);
  const ai = u.ai ?? { profile: 'aggressive' as const };
  if (waitsToJoin(u)) {
    events.push({ t: 'aiTurn', unit: u.uid });
    return applyAct(data, real, u, u.pos, { kind: 'wait' }, events);
  }
  if (u.ai) wake(data, s, u);
  const profile = u.ai?.profile ?? ai.profile;
  const here: Pos[] = [u.pos];
  const plansFrom = (origins: Pos[], only?: string) => attackPlans(data, s, u, origins, only, false, undefined, spread);
  const reach = reachable(data, s, u);
  const all = destinations(s, u, reach);
  let plan: Plan | null;
  const act = (p: Plan | null) => {
    events.push({ t: 'aiTurn', unit: u.uid });
    if (!p) return applyAct(data, real, u, u.pos!, { kind: 'wait' }, events);
    // stopped on the way (trap, hidden shadow): it decides anew from there without moving on (story 10.5 [ASSUMPTION])
    const action = enemyGo(data, real, s, u, p.to, events) ? p.action : strikeFromHere(data, real, u);
    if (active(u) && !real.outcome) {
      if (action.kind === 'attack' || action.kind === 'ballista') spread.set(action.target, (spread.get(action.target) ?? 0) + 1);
      doAction(data, real, u, action, events);
    }
    finishUnit(data, real, u, events);
    checkObjectives(data, real, events);
    if (action.kind !== 'wait') retreatAfterAction(data, real, u, events);
  };
  // a walk to the way out (flee, follow) that ends the unit's turn there; false when a trap or a hidden shadow stopped it before
  const arrive = (to: Pos): boolean => {
    const there = enemyGo(data, real, s, u, to, events);
    finishUnit(data, real, u, events);
    checkObjectives(data, real, events);
    return there;
  };
  const potion = u.bag.find((i) => itemDef(data, i).use?.heal && (i.charges ?? 1) > 0);
  if (potion && u.hp * 100 < computeStats(data, u).maxHp * data.balance.ai.selfHealBelowPercent) {
    return act({ to: u.pos, action: { kind: 'item', item: potion.uid }, score: 0 });
  }
  if (CAST_PROFILES.has(profile)) {
    // Wirken instead of attacking: hold-like profiles cast where they stand, the others from any tile they can reach
    const cast = castPlan(data, s, u, profile === 'aggressive' || profile === 'hunt' ? all : here);
    if (cast) return act(cast);
  }
  // Balliste (story 11.6): a crew fires when the shot beats its best attack; without a ballista nothing is planned here
  const spots = crewSpots(data, s, u);
  if (spots.length) {
    // a healer heals first when it can
    const healer = profile === 'support' || data.classes[u.classId]!.weaponGroups.includes('staff');
    const heal = healer ? healPlan(data, s, u, profile === 'support' ? all : here) : null;
    if (heal) return act(heal);
    let shots = ballistaPlans(data, s, u, spots.map((c) => c.from), false, undefined, spread);
    // a hunter shoots only at its target while the ballista reaches it, and weighs it against the blows at that target
    const prey = profile === 'hunt' && ai.target ? s.units.find((o) => (o.id === ai.target || o.uid === ai.target) && onMap(o)) : undefined;
    const atPrey = prey ? shots.filter((p) => p.action.kind === 'ballista' && p.action.target === prey.uid) : [];
    if (atPrey.length) shots = atPrey;
    const shot = shots[0];
    if (shot) {
      const best = plansFrom(profile === 'aggressive' || profile === 'hunt' ? all : here, atPrey.length ? prey!.uid : undefined)[0];
      if (!best || shot.score > best.score) return act(shot);
    }
  }
  switch (profile) {
    case 'trigger':
    case 'hold':
    case 'guard': {
      plan = plansFrom(here)[0] ?? null;
      if (!plan && data.classes[u.classId]!.weaponGroups.includes('staff')) plan = healPlan(data, s, u, here);
      return act(plan);
    }
    case 'support': {
      plan = healPlan(data, s, u, all) ?? plansFrom(here)[0] ?? null;
      return act(plan);
    }
    case 'raider': {
      const target = s.objects.find(
        (o) => o.type === 'village' && o.state === 'closed' && (!ai.target || o.id === ai.target),
      );
      const kill = plansFrom(all).find((p) => p.score > 40);
      if (kill) return act(kill);
      if (target && samePos(u.pos, target.at)) {
        target.state = 'razed';
        real.terrain[target.at[1] * real.width + target.at[0]] = 'ruins';
        events.push({ t: 'aiTurn', unit: u.uid });
        events.push({ t: 'razed', unit: u.uid, object: target.id });
        events.push({ t: 'terrain', at: target.at, terrain: 'ruins', cause: 'raze' });
        runTriggers(data, real, { kind: 'action', unit: u }, events);
        applyAct(data, real, u, u.pos, { kind: 'wait' }, events);
        return;
      }
      if (target) {
        if (reach.has(posKey(target.at)) && !s.units.some((o) => onMap(o) && samePos(o.pos, target.at))) {
          return act({ to: target.at, action: { kind: 'wait' }, score: 0 });
        }
        const to = bestApproach(data, s, u, [target.at]);
        return act(to ? { to, action: { kind: 'wait' }, score: 0 } : null);
      }
      break;
    }
    case 'flee': {
      const goals = ai.area ? areaTiles(ai.area) : [];
      // already standing in the way out: leave at once (a lieutenant called back while he is still at the edge)
      const to = u.pos && goals.some((g) => samePos(g, u.pos!)) ? u.pos : bestApproach(data, s, u, goals);
      if (to && ai.area && goals.some((g) => samePos(g, to))) {
        const out = arrive(to);
        if (!out || !active(u)) return;
        if (fleesAtZero(u)) {
          // a lieutenant who withdraws on his own (a map trigger set `flee`, story 9.9) is driven off like one who fell to 0 HP: loot, grudge, bounty, flee line
          withdraw(real, u, events);
          // weapon chronicle (story 16.5): the unit that drove him off scores the kill with its weapon
          const by = u.fledBy ? getUnit(real, u.fledBy) : undefined;
          if (by && by.team !== 'enemy' && u.team === 'enemy' && by.equip.mainHand) recordKill(data, by, u, by.equip.mainHand, events);
        } else {
          u.gone = 'escaped';
          events.push({ t: 'escaped', unit: u.uid });
        }
        return;
      }
      // the way out is blocked (a figure stands in it): fight where he stands, like `guard`, instead of idling
      if (!to) return act(plansFrom(here)[0] ?? null);
      return act({ to, action: { kind: 'wait' }, score: 0 });
    }
    case 'follow': {
      const to = followStep(data, s, u);
      if (to && exitTiles(data, s).some((g) => samePos(g, to))) {
        if (!arrive(to) || !active(u)) return;
        u.gone = 'escaped';
        events.push({ t: 'escaped', unit: u.uid });
        return;
      }
      return act(to ? { to, action: { kind: 'wait' }, score: 0 } : null);
    }
    case 'hunt': {
      const target = ai.target ? s.units.find((o) => (o.id === ai.target || o.uid === ai.target) && onMap(o)) : undefined;
      const plans = plansFrom(all);
      const onTarget = target ? plans.find((p) => p.action.kind === 'attack' && p.action.target === target.uid) : undefined;
      const kill = plans.find((p) => p.score > 40);
      plan = onTarget ?? kill ?? null;
      if (plan) return act(plan);
      if (target?.pos) {
        const to = bestApproach(data, s, u, neighbors(target.pos));
        return act(to ? { to, action: { kind: 'wait' }, score: 0 } : null);
      }
      break;
    }
    default:
      break;
  }
  // aggressive (and fallback)
  const plans = plansFrom(all);
  plan = plans.find((p) => p.score > -500) ?? plans[0] ?? null;
  if (plan) return act(plan);
  const goals = preyUnits(s, u)
    .filter(active)
    .flatMap((o) => neighbors(o.pos!));
  const to = bestApproach(data, s, u, goals);
  act(to ? { to, action: { kind: 'wait' }, score: 0 } : null);
}

/** Runs a whole AI phase deterministically (concept/06 §7). Order is fixed at phase start. */
export function runAiPhase(data: GameData, s: BattleState, team: Team, events: GameEvent[]): void {
  const ready = s.units.filter((u) => u.team === team && active(u) && !u.acted);
  // units that can kill first, then by distance to the nearest hostile
  const scored = ready.map((u) => {
    const v = enemyView(data, s, u.uid);
    const plans = attackPlans(data, v, u, destinations(v, u, reachable(data, v, u)));
    const canKill = plans.some((p) => p.action.kind === 'attack' && p.score > 40);
    const near = Math.min(
      ...hostileUnits(v, u)
        .filter((o) => o.pos)
        .map((o) => dist(o.pos!, u.pos!)),
      999,
    );
    return { u, canKill, near };
  });
  scored.sort(
    (a, b) => Number(b.canKill) - Number(a.canKill) || a.near - b.near || (a.u.uid < b.u.uid ? -1 : a.u.uid > b.u.uid ? 1 : 0),
  );
  const spread: SpreadCount = new Map();
  const stoodBefore = new Set(s.units.filter((o) => o.lastStandUsed).map((o) => o.uid));
  for (const { u } of scored) {
    if (s.outcome) return;
    if (!active(u) || u.acted || u.team !== team) continue;
    aiAct(data, s, u, events, spread);
    for (const o of s.units) if (o.lastStandUsed && !stoodBefore.has(o.uid)) spread.set(STOOD_PREFIX + o.uid, 1);
  }
}
