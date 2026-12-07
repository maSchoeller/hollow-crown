import type { Pos } from '../defs';
import { resolvedMap } from '../battle/difficultyMap';
import type { GameData } from '../gameData';
import type { GameEvent } from '../events';
import { availableActions, hasKey, mustStayForRest } from '../battle/actions';
import { activeVictory } from '../battle/activeVictory';
import { chestHuntPending, chestProgress } from '../battle/objectives';
import { applyCommand } from '../battle/apply';
import type { Command } from '../battle/commands';
import { itemDef } from '../rules/items';
import { COST_SCALE, minStepCost, destinations, levelStep, levelsLink, moveCost, reachable, stepCost, threatTiles } from '../rules/movement';
import { isScout } from '../rules/scout';
import { computeStats } from '../rules/stats';
import type { BattleState, BattleUnit } from '../state';
import { active, areaTiles, dist, inBounds, neighbors, posKey, samePos, tileIndex } from '../util';
import { asleep, attackPlans, ballistaPlans, bestApproach } from './ai';
import { wardLine } from './wardLine';
import { guardFor, guardPlans } from './autoGuard';
import { enemyView } from './enemyView';
import { trapTiles } from '../rules/traps';
import type { SimBattleStyle } from '../balanceDefs';
import { STANDARD_STYLE, type AutoStyle, type ResolvedStyle, type UnitCtx } from './autoCtx';
import { planKind, pursueStep, supportAtEnd, supportBeforeAttack, supportPlans } from './autoSupport';
import { adjustPlans, approachTags, focusTags, planThreat, rosterFor, safestTile, tileBonus, unitDanger, updatePhase } from './autoTactics';
import { sideChestHunt, sideExplain, sidePlans, sideSteering, type SideLog } from './autoSide';
import { hash32, nextFloat, nextInt, seedRng } from '../rng';
import type { AiCandidate, AiExplain, AutoStopped, AutoTrace } from './trace';
import type { AiDecision } from './trace';

export { STANDARD_STYLE, type AutoStyle } from './autoCtx';

/** Farther than any walk of a unit plus any walk and reach of a foe, boosts included. */
const DANGER_REACH = 26;

function dangerCounts(data: GameData, s: BattleState): Map<string, number> {
  const m = new Map<string, number>();
  const company = s.units.filter((o) => o.team === 'player' && active(o) && o.pos);
  for (const o of s.units) {
    if (o.team !== 'enemy' || !active(o)) continue;
    // only tiles a unit can walk to this turn are ever asked for: a foe further off cannot threaten one (saves most of the work on a large map)
    if (!company.some((p) => dist(p.pos!, o.pos!) <= DANGER_REACH)) continue;
    const hold = staysPut(data, s, o);
    // each foe reaches what it can on the board it sees (story 10.5: past a hidden shadow)
    for (const k of threatTiles(data, enemyView(data, s, o.uid), o, !!hold)) m.set(k, (m.get(k) ?? 0) + 1);
  }
  return m;
}

/**
 * Movement-cost distance of every tile to the nearest goal (units ignored), so a fence or a wall is walked around, not
 * stared at. With `doorsOpen` the closed doors count as floor: the field shows the way once somebody has opened them.
 */
function walkField(data: GameData, s: BattleState, u: BattleUnit, goals: Pos[], doorsOpen: boolean, blocked?: Set<string>): Map<string, number> {
  const out = new Map<string, number>();
  const mt = data.classes[u.classId]!.moveType;
  const over = doorsOpen ? Object.fromEntries(Object.values(data.terrain).filter((t) => t.opensTo).map((t) => [t.id, 1])) : undefined;
  const buckets: Pos[][] = [];
  for (const g of goals) {
    if (!inBounds(s, g)) continue;
    out.set(posKey(g), 0);
    (buckets[0] ??= []).push(g);
  }
  for (let b = 0; b < buckets.length; b++) {
    const c = b / COST_SCALE;
    for (const p of buckets[b] ?? []) {
      if (out.get(posKey(p)) !== c) continue;
      const enter = c + Math.max(minStepCost(data), moveCost(data, s, u, p, over) ?? 1);
      for (const n of neighbors(p)) {
        if (stepCost(data, s, u, p, n, over) === null) continue;
        // a climb up or down a ladder costs the same both ways
        const total = enter + levelStep(data, s, p, n, mt)!;
        const k = posKey(n);
        if (blocked?.has(k) || (out.get(k) ?? Infinity) <= total) continue;
        out.set(k, total);
        (buckets[total * COST_SCALE] ??= []).push(n);
      }
    }
  }
  return out;
}

/**
 * Steps to the closest target around walls (story 9.8, treasure hunts in rooms): breadth-first from the targets over every tile a foot unit
 * could ever stand on; closed doors count as open because the hunt opens them. Straight-line distance gets stuck behind a wall.
 */
function walkDistances(data: GameData, s: BattleState, targets: Pos[]): Map<string, number> {
  const out = new Map<string, number>();
  const queue: Pos[] = [];
  for (const t of targets) {
    out.set(posKey(t), 0);
    queue.push(t);
  }
  for (let i = 0; i < queue.length; i++) {
    const c = queue[i]!;
    for (const n of neighbors(c)) {
      if (!inBounds(s, n) || out.has(posKey(n))) continue;
      const terrain = data.terrain[s.terrain[n[1] * s.width + n[0]]!];
      if (!terrain?.opensTo && terrain?.cost.foot == null) continue;
      if (!levelsLink(data, s, n, c, 'foot')) continue;
      out.set(posKey(n), out.get(posKey(c))! + 1);
      queue.push(n);
    }
  }
  return out;
}

/** The closed door the way along `field` (doors counted as floor) runs into first, starting at `from`; null when it meets none. */
function doorOnTheWay(s: BattleState, field: Map<string, number>, from: Pos): { id: string; at: Pos } | null {
  let p = from;
  let v = field.get(posKey(p));
  while (v !== undefined && v > 0) {
    const door = s.objects.find((o) => o.type === 'door' && o.state === 'closed' && samePos(o.at, p));
    if (door) return { id: door.id, at: door.at };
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
  return null;
}

/**
 * The lever that opens the closed gate between the seizer and the goal, and who goes for it: a lord keeps out of danger, so the healthy unit closest
 * by walking takes this errand. Null when the way to the goal is free, no lever opens it, or nobody is left to go.
 */
function gateErrand(data: GameData, s: BattleState, goal: Pos[]): { uid: string; lever: { id: string; at: Pos } } | null {
  if (!s.objects.some((o) => o.type === 'door' && o.state === 'closed')) return null;
  const seizer = s.units.find((o) => o.team === 'player' && active(o) && o.pos && o.flags.includes('seizer'));
  if (!seizer) return null;
  const closed = (id: string) => s.objects.some((o) => o.id === id && o.type === 'door' && o.state === 'closed');
  const lever = s.objects.find((o) => o.type === 'lever' && o.state === 'closed' && data.maps[s.mapId]!.objects.find((m) => m.id === o.id)?.links?.some(closed));
  if (!lever || walkField(data, s, seizer, goal, false).has(posKey(seizer.pos!))) return null;
  const walk = walkDistances(data, s, neighbors(lever.at).filter((p) => inBounds(s, p) && data.terrain[s.terrain[p[1] * s.width + p[0]]!]?.cost.foot != null));
  const able = s.units.filter((o) => o.team === 'player' && active(o) && o.pos && walk.has(posKey(o.pos)));
  const others = able.filter((o) => !o.flags.includes('mustSurvive'));
  // nobody else is left: the lords go themselves
  const runner = (others.length ? others : able).sort((a, b) => walk.get(posKey(a.pos!))! - walk.get(posKey(b.pos!))! || (a.uid < b.uid ? -1 : 1))[0];
  return runner ? { uid: runner.uid, lever: { id: lever.id, at: lever.at } } : null;
}

/** Foes that stay where they are until somebody comes close (hold, guard, a trigger not yet awake). */
const staysPut = (data: GameData, s: BattleState, o: BattleUnit): boolean => !!o.ai && (o.ai.profile === 'hold' || o.ai.profile === 'guard' || asleep(data, s, o));

/**
 * The foe will do nothing next phase: it stays put (hold, guard, a trigger not yet awake), or it would move but has no attack
 * to make and no tile that brings it closer (e.g. a foe fenced off from the player it wants to reach).
 */
function idleFoe(data: GameData, s: BattleState, o: BattleUnit): boolean {
  if (staysPut(data, s, o)) return true;
  if (attackPlans(data, s, o, destinations(s, o, reachable(data, s, o))).length) return false;
  const goals = s.units.filter((p) => p.team === 'player' && active(p) && p.pos).flatMap((p) => neighbors(p.pos!));
  return !bestApproach(data, s, o, goals);
}

function approach(s: BattleState, u: BattleUnit, dests: Pos[], targets: Pos[], danger: Map<string, number>, maxDanger: number, field?: Map<string, number>, bonus?: (p: Pos) => number): Pos {
  let best = u.pos!;
  let bestScore = Infinity;
  for (const p of dests) {
    const d = danger.get(posKey(p)) ?? 0;
    if (d > maxDanger) continue;
    const manhattan = Math.min(...targets.map((t) => dist(p, t)), 999);
    const near = field ? (field.get(posKey(p)) ?? 500 + manhattan) : manhattan;
    const score = bonus ? near * 10 + d - bonus(p) : near * 10 + d;
    if (score < bestScore) {
      best = p;
      bestScore = score;
    }
  }
  return best;
}

/**
 * defend (story 9.9 follow-up): the line the company holds in front of the ward. The tankiest non-lord units (as many as the line has tiles)
 * take one tile each, the nearest first; everybody else waits behind the line, close to it. Null while there is no narrow line (an open
 * village) or a foe already stands on or behind it: then the company crowds and meets the foes at the ward as before.
 */
function holdLine(data: GameData, s: BattleState, ward: BattleUnit | undefined, enemies: BattleUnit[]): { posts: Map<string, Pos>; cut: Pos[]; inside: Set<string> } | null {
  if (!ward?.pos) return null;
  const line = wardLine(data, s, ward.pos, enemies.map((o) => o.pos!));
  if (!line) return null;
  const cutKeys = new Set(line.cut.map(posKey));
  if (enemies.some((o) => cutKeys.has(posKey(o.pos!)) || line.inside.has(posKey(o.pos!)))) return null;
  const toughness = (u: BattleUnit) => {
    const st = computeStats(data, u, { state: s });
    return st.maxHp + st.stats.def + st.stats.res;
  };
  const company = s.units
    .filter((u) => u.team === 'player' && active(u) && u.pos)
    .map((u) => ({ u, vip: u.flags.includes('mustSurvive'), t: toughness(u) }))
    .sort((a, b) => Number(a.vip) - Number(b.vip) || b.t - a.t || (a.u.uid < b.u.uid ? -1 : 1));
  const holders = company.slice(0, line.cut.length).map((c) => c.u);
  const walk = line.cut.map((tile) => walkDistances(data, s, [tile]));
  const posts = new Map<string, Pos>();
  const freeTiles = new Set(line.cut.map((_, i) => i));
  while (freeTiles.size && holders.length > posts.size) {
    let best: { uid: string; i: number; d: number } | null = null;
    for (const h of holders) {
      if (posts.has(h.uid)) continue;
      for (const i of freeTiles) {
        const d = walk[i]!.get(posKey(h.pos!)) ?? 999;
        if (!best || d < best.d) best = { uid: h.uid, i, d };
      }
    }
    if (!best) break;
    posts.set(best.uid, line.cut[best.i]!);
    freeTiles.delete(best.i);
  }
  return { posts, cut: line.cut, inside: line.inside };
}

/**
 * Treasure hunt (story 9.8): who goes to which lock, who fetches which key. Greedy by walking distance around walls, stable order
 * (shortest way first, ties by unit id), each lock has at most one opener and each key at most one fetcher.
 * `lock`: unit uid -> the closest shut lock no other opener is closer to. `loot`: unit uid -> the key on the ground it fetches
 * (the unit with room in its bag that is closest by foot; those without a key themselves first).
 */
export function treasurePlan(data: GameData, s: BattleState, openable: Set<string>): { lock: Map<string, Pos>; loot: Map<string, Pos> } {
  const lock = new Map<string, Pos>();
  const loot = new Map<string, Pos>();
  const units = s.units.filter((o) => o.team === 'player' && active(o) && o.pos);
  const canOpen = (o: BattleUnit) => isScout(data, s, o) || !!hasKey(data, o);
  const locks = s.objects.filter((o) => openable.has(o.id));
  const pairs: Array<{ d: number; uid: string; id: string; at: Pos }> = [];
  for (const l of locks) {
    const field = walkDistances(data, s, [l.at]);
    for (const u of units) {
      const d = canOpen(u) ? field.get(posKey(u.pos!)) : undefined;
      if (d !== undefined) pairs.push({ d, uid: u.uid, id: l.id, at: l.at });
    }
  }
  const order = (a: { d: number; uid: string; id: string }, b: { d: number; uid: string; id: string }) =>
    a.d - b.d || (a.uid < b.uid ? -1 : a.uid > b.uid ? 1 : a.id < b.id ? -1 : 1);
  const takenLocks = new Set<string>();
  for (const p of pairs.sort(order)) {
    if (lock.has(p.uid) || takenLocks.has(p.id)) continue;
    lock.set(p.uid, p.at);
    takenLocks.add(p.id);
  }
  // openers left over (more keys than locks) head for the closest lock all the same
  for (const p of pairs) if (!lock.has(p.uid)) lock.set(p.uid, p.at);
  const keys = s.loot.filter((l) => itemDef(data, l.item).use?.open);
  const fetchers = units.filter((o) => !o.acted);
  const fetched = new Set<number>();
  // keys already in the company's bags count first: loot is only fetched while the charges in hand fall short of the locks still shut
  const inHand = units.reduce((n, o) => n + (isScout(data, s, o) ? locks.length : o.bag.reduce((m, i) => m + (itemDef(data, i).use?.open ? (i.charges ?? 1) : 0), 0)), 0);
  let need = locks.length - inHand;
  for (const round of [false, true]) {
    const found: Array<{ d: number; uid: string; id: string; i: number }> = [];
    keys.forEach((k, i) => {
      const field = walkDistances(data, s, [k.at]);
      for (const u of fetchers) {
        const d = canOpen(u) === round ? field.get(posKey(u.pos!)) : undefined;
        if (d !== undefined) found.push({ d, uid: u.uid, id: String(i), i });
      }
    });
    for (const p of found.sort(order)) {
      if ((round && need <= 0) || loot.has(p.uid) || fetched.has(p.i)) continue;
      need--;
      loot.set(p.uid, keys[p.i]!.at);
      fetched.add(p.i);
    }
  }
  return { lock, loot };
}

/** A visit or talk this unit can do this turn without stepping into more than `maxDanger` threats. `chests`: the chests of a treasure hunt it may open. */
function errand(data: GameData, s: BattleState, u: BattleUnit, dests: Pos[], danger: Map<string, number>, maxDanger: number, chests?: Set<string>): Command | null {
  for (const p of dests) {
    const d = danger.get(posKey(p)) ?? 0;
    for (const o of availableActions(data, s, u, p)) {
      // story 4.8: a scout opens the chest from next to it, a unit with a key stands on it
      if (chests && o.object && chests.has(o.object) && d <= maxDanger) {
        if (o.kind === 'open') return { type: 'act', unit: u.uid, to: p, action: { kind: 'open', object: o.object } };
        if (o.kind === 'chest') return { type: 'act', unit: u.uid, to: p, action: { kind: 'chest' } };
        // story 9.8: a closed door is a lock of the hunt as well (a scout opens it from next to it, a unit with a key from next to it)
        if (o.kind === 'door') return { type: 'act', unit: u.uid, to: p, action: { kind: 'door', object: o.object } };
      }
      if (o.kind === 'visit' && d <= maxDanger) return { type: 'act', unit: u.uid, to: p, action: { kind: 'visit' } };
      // talking turns the foe at once, so its own threat does not count
      if (o.kind === 'talk' && o.targets?.[0] && d <= maxDanger + 1)
        return { type: 'act', unit: u.uid, to: p, action: { kind: 'talk', target: o.targets[0] } };
    }
  }
  return null;
}

/**
 * Picks a command for the player side (simulator / tests), playing like a careful human:
 * visit villages and talk to recruitable foes, heal when low, attack the best target without walking
 * into crowds, Lucan walks to reach/seize goals, protect units that must survive. Deterministic.
 */
export function autoCommand(data: GameData, s: BattleState, profile?: AutoStyle, explain?: AiExplain): Command {
  const style: ResolvedStyle = { ...STANDARD_STYLE, ...profile };
  // a mistake (novice): drawn only when the profile makes them, so every other profile leaves its stream alone
  const slip = (): boolean => !!profile?.rng && style.mistakes > 0 && nextFloat(profile.rng) < style.mistakes;
  const map = resolvedMap(data, s);
  const v = activeVictory(map, s);
  const goal = v.type === 'reach' || v.type === 'seize' || v.type === 'escape' ? areaTiles(v.area) : null;
  const dangerAll = dangerCounts(data, s);
  const enemies = s.units.filter((o) => o.team === 'enemy' && active(o) && o.pos);
  const villages = s.objects.filter((o) => o.type === 'village' && o.state === 'closed').map((o) => o.at);
  const recruitable = (u: BattleUnit) =>
    enemies.filter((o) => o.recruit && (o.recruit.by === 'any' || o.recruit.by.includes(u.id))).map((o) => o.pos!);
  // story 4.8: the chests of a treasure hunt still shut, and the escort NPC with the radius it follows within
  // T6-13F6: once the goal chests are open while the side objective `open_chests` still runs, the hunt goes on for every chest
  const secured = v.type === 'treasure' && chestProgress(s, v.chests).have >= v.chests.length;
  const wanted = v.type !== 'treasure' ? [] : secured && chestHuntPending(data, s) ? s.objects.filter((o) => o.type === 'chest').map((o) => o.id) : v.chests;
  // a collector (profile `chests`) hunts the shut chests of any map as a treasure hunt
  const sideHunt = sideChestHunt(data, s, style);
  const hunted = (style.chests || sideHunt) && v.type !== 'treasure' ? s.objects.filter((o) => o.type === 'chest' && o.state === 'closed').map((o) => o.id) : [];
  const openable =
    v.type === 'treasure'
      ? new Set([...wanted, ...s.objects.filter((o) => o.type === 'door').map((o) => o.id)].filter((id) => s.objects.some((o) => o.id === id && o.state === 'closed')))
      : hunted.length
        ? new Set(hunted)
        : undefined;
  const npc = v.type === 'escort' ? s.units.find((o) => o.id === v.unit && active(o) && o.pos) : undefined;
  const defended = v.type === 'defend' ? s.units.find((o) => (o.id === v.unit || o.uid === v.unit) && active(o) && o.pos) : undefined;
  const line = holdLine(data, s, defended, enemies);
  const plan0 = openable?.size ? treasurePlan(data, s, openable) : undefined;
  const gate = v.type === 'seize' ? gateErrand(data, s, goal!) : null;
  // downed allies of the company: a careful player carries them off before they bleed out (Standard death mode)
  const downedAllies = s.units.filter((o) => o.team === 'player' && o.downed && o.pos && !o.gone);
  const rescuer = (() => {
    if (!downedAllies.length) return undefined;
    const spot = downedAllies[0]!.pos!;
    return s.units
      .filter((o) => o.team === 'player' && active(o) && o.pos && !o.acted && !o.flags.includes('mustSurvive'))
      .sort((a, b) => dist(a.pos!, spot) - dist(b.pos!, spot) || (a.uid < b.uid ? -1 : 1))[0]?.uid;
  })();
  // the player decides on downed foes and danger avoidance itself when the profile says so; the difficulty flags are the enemy's
  const over = style.finishDowned !== undefined || style.dangerAware !== undefined ? { finishDowned: style.finishDowned, dangerAware: style.dangerAware } : undefined;
  // guard track (knob `guardWard`): who keeps a foe off a unit whose death loses, who fells or blocks a foe at it; null without the knob
  const guard = guardFor(data, s, style, over);
  // support track: the follow-up of a hit-and-run attack comes before anybody else is evaluated
  const follow = pursueStep(data, s, style, dangerAll, explain);
  // a post does not follow up: the hit-and-run step would take it off the tile that keeps a foe from the ward
  if (follow && !(guard && follow.type === 'pursue' && (guard.posts.has(follow.unit) || guard.blockOf(follow.unit)))) return follow;
  for (const u of rosterFor(data, s, style)) {
    if (u.team !== 'player' || !active(u) || u.acted || !u.pos) continue;
    // tactics track: the danger map this unit plays by; side track: what the side objectives change for it (neutral by default)
    const danger = unitDanger(data, s, u, style, dangerAll);
    const steer = sideSteering(data, s, u, style);
    // the explain sink of this unit carries the side-objective tags (neutral without the knob)
    if (explain && style.sideObjectives) explain = sideExplain(explain, data, s, steer, style, () => hpPct);
    const lowHp = style.lowHp + steer.lowHp;
    const healBelow = style.healBelow + steer.healBelow;
    const errandDanger = style.errandDanger + steer.errandDanger;
    const dangerShift = style.dangerShift + steer.dangerShift;
    // the hooks see the unit as it is when they are called (dests change while the unit is evaluated)
    const ctx = (): UnitCtx => ({ data, s, u, style, ...(explain ? { explain } : {}), dests, danger, hpPct, vip, enemies });
    const reach = reachable(data, s, u);
    let dests = destinations(s, u, reach);
    const vip = u.flags.includes('mustSurvive');
    const st = computeStats(data, u, { state: s });
    const hpPct = (u.hp * 100) / st.maxHp;
    const isGoalUnit =
      goal && (v.type !== 'reach' || !v.unit || v.unit === u.id) && (v.type !== 'seize' || u.flags.includes('seizer'));
    // the lord leaves last: until then he walks up to the exit but keeps its tiles free for the others
    if (isGoalUnit && v.type === 'escape' && mustStayForRest(s, u, v)) {
      const exit = new Set(goal.map(posKey));
      dests = dests.filter((p) => !exit.has(posKey(p)));
    }
    // only the seizer may take the seat: anybody else standing on it would keep it from him for ever
    if (goal && v.type === 'seize' && !isGoalUnit) {
      const off = dests.filter((p) => !goal.some((g) => samePos(g, p)));
      if (off.length) dests = off;
    }
    // guard track: a post stays on its tile and a blocker goes to the tile it closes; everything below (errands, potions, support, approach)
    // then runs from those tiles. Only an attack may leave a post (it pays `leaveCost` in `guardPlans`), so it keeps the full list
    const attackDests = dests;
    const guardOn = !isGoalUnit && !vip ? guard : null;
    const guardKill = guardOn?.killOf(u.uid);
    const guardBlock = guardKill ? undefined : guardOn?.blockOf(u.uid);
    const guardPost = !!guardOn?.posts.has(u.uid);
    if (guardBlock) dests = [guardBlock];
    else if (guardPost) dests = [u.pos];
    if (isGoalUnit) {
      const onGoal = dests.find((p) => goal.some((g) => posKey(g) === posKey(p)));
      if (onGoal) {
        const action = v.type === 'seize' ? { kind: 'seize' as const } : v.type === 'escape' ? { kind: 'escape' as const } : { kind: 'wait' as const };
        explain?.({ unit: u.uid, kind: 'goal', to: onGoal, note: action.kind });
        return { type: 'act', unit: u.uid, to: onGoal, action };
      }
    }
    // rescue: whoever can carry a downed ally off this turn does so, unless the tile is too dangerous or it would leave the line
    if (downedAllies.length) {
      const risk = vip ? 0 : data.balance.ai.rescueMaxDanger;
      const held = line?.posts.get(u.uid);
      const fits = (to: Pos) => !line || (held ? posKey(to) === posKey(held) : line.inside.has(posKey(to)));
      let pick: { to: Pos; danger: number; action: Command & { type: 'act' } } | null = null;
      for (const p of dests) {
        const d = danger.get(posKey(p)) ?? 0;
        if (d > risk || !fits(p) || (pick && d >= pick.danger)) continue;
        for (const o of availableActions(data, s, u, p)) {
          const target = o.kind === 'rescue' || o.kind === 'farRescue' ? o.targets?.[0] : undefined;
          if (!target) continue;
          pick = {
            to: p,
            danger: d,
            action: { type: 'act', unit: u.uid, to: p, action: o.kind === 'rescue' ? { kind: 'rescue', target } : { kind: 'farRescue', target } },
          };
          break;
        }
      }
      if (pick) {
        const a = pick.action.action as { kind: string; target?: string };
        explain?.({ unit: u.uid, kind: 'rescue', target: a.target, to: pick.to, note: `${a.kind} danger=${pick.danger}` });
        return pick.action;
      }
    }
    const job = line || steer.dropErrands || guardKill || guardBlock ? null : errand(data, s, u, dests, danger, vip ? 0 : errandDanger, sideHunt && !style.chests && isGoalUnit ? undefined : openable);
    if (job) {
      if (explain) {
        const a = (job as Command & { type: 'act' }).action as { kind: string; target?: string };
        explain({ unit: u.uid, kind: 'errand', target: a.target, to: (job as Command & { type: 'act' }).to, note: a.kind });
      }
      return job;
    }
    if (gate?.uid === u.uid) {
      const beside = dests.find((p) => availableActions(data, s, u, p).some((a) => a.kind === 'lever' && a.object === gate.lever.id));
      if (beside) {
        explain?.({ unit: u.uid, kind: 'lever', to: beside, note: `gate ${gate.lever.id}` });
        return { type: 'act', unit: u.uid, to: beside, action: { kind: 'lever', object: gate.lever.id } };
      }
    }
    const potion = u.bag.find((i) => itemDef(data, i).use?.heal && (i.charges ?? 1) > 0);
    if (hpPct < healBelow && potion) {
      const safe = approach(s, u, dests, [u.pos], danger, 0);
      explain?.({ unit: u.uid, kind: 'heal', to: safe, note: `hp ${Math.round(hpPct)}% < ${healBelow}%` });
      return { type: 'act', unit: u.uid, to: safe, action: { kind: 'item', item: potion.uid } };
    }
    // support track: heal, cast, give, throw before the unit attacks
    const support = supportBeforeAttack(ctx());
    if (support) return support;
    const spare = new Set(recruitable(u).map(posKey));
    const post = line?.posts.get(u.uid);
    // holding the line: the holders fight only from their tile, the rest from behind the line
    const placed = (to: Pos) => (!line ? true : post ? posKey(to) === posKey(post) : line.inside.has(posKey(to)));
    // a ballista shot counts like an attack and is taken when it scores better (story 11.6)
    // the support track's plans (aim, command) come first: on a tie of the score they win (aiming on the spot beats walking to the same result)
    const planList = [...supportPlans(ctx()), ...attackPlans(data, s, u, guardBlock ? dests : attackDests, undefined, !!explain, over), ...ballistaPlans(data, s, u, dests, !!explain, over)]
      // the units that fell a foe at a ward fight wherever they must, not only behind the line
      .filter((p) => placed(p.to) || (!!guardKill && p.action.kind === 'attack' && p.action.target === guardKill))
      .filter((p) => (p.action.kind !== 'attack' && p.action.kind !== 'ballista') || !spare.has(posKey(s.units.find((o) => o.uid === (p.action as { target: string }).target)!.pos!)))
      // damage model: the foe an attack kills does not count at its tile, and a unit that must survive takes no attack on a lethal tile
      .map((p) => ({ p, pt: planThreat(ctx(), p) }))
      .filter(({ pt }) => !pt?.lethal)
      .map(({ p, pt }) => {
        const threat = (pt ? pt.danger : danger.get(posKey(p.to)) ?? 0) * (vip || hpPct < lowHp ? 12 : 4) * style.dangerWeight;
        return { ...p, score: p.score - threat, ...(p.parts ? { parts: { ...p.parts, threat: -threat } } : {}) };
      });
    // tactics track: focus bonus and the like on the finished plans
    const plans = guardPlans(data, s, u, guardOn, adjustPlans(ctx(), sidePlans(data, s, u, style, planList))).sort((a, b) => b.score - a.score);
    let plan = plans.find((p) => p.score > 0);
    let slipped = false;
    // a mistake: the second or third best plan instead of the best
    if (plan && plans.length > 1 && slip()) {
      const alt = plans.slice(1, 3);
      plan = alt[nextInt(profile!.rng!, alt.length)]!;
      slipped = true;
    }
    // the way to the goal runs around walls and around foes that stay put; where they bar every way, the goal unit fights its way through
    const goalWay = isGoalUnit ? walkField(data, s, u, goal!, false, new Set(enemies.filter((o) => staysPut(data, s, o)).map((o) => posKey(o.pos!)))) : undefined;
    const barred = !!goalWay && !goalWay.has(posKey(u.pos));
    if (plan && !(isGoalUnit && plan.score < 30 && !barred)) {
      if (explain) {
        const chosen = plan;
        const focusTagList = [...focusTags(ctx(), chosen), ...(chosen.parts?.guardKill ? ['guard:kill'] : []), ...(chosen.parts?.guardWeaken ? ['guard:weaken'] : [])];
        const rejected: AiCandidate[] = plans.filter((p) => p !== chosen).slice(0, 3).map((p) => ({ to: p.to, action: p.action, score: p.score }));
        explain({
          unit: u.uid,
          kind: planKind(plan.action),
          target: (plan.action as { target?: string }).target,
          to: plan.to,
          score: plan.score,
          ...(plan.note ? { note: plan.note } : {}),
          ...(plan.parts ? { parts: plan.parts } : {}),
          ...(rejected.length ? { rejected } : {}),
          ...(slipped || focusTagList.length ? { tags: [...(slipped ? ['mistake'] : []), ...focusTagList] } : {}),
        });
      }
      return { type: 'act', unit: u.uid, to: plan.to, action: plan.action };
    }
    const ward = defended ?? steer.ward;
    // the unit closest to an unvisited village heads there; a unit that can recruit seeks its target
    const nearestTo = (p: Pos) =>
      s.units
        .filter((o) => o.team === 'player' && active(o) && o.pos && !o.acted)
        .sort((a, b) => dist(a.pos!, p) - dist(b.pos!, p))[0]?.uid;
    // defend: while a foe is within `ai.wardGuardRadius` of the ward, the company meets it there instead of running errands
    const guarding = !!ward && !steer.ignoreGuard && enemies.some((o) => dist(o.pos!, ward.pos!) <= data.balance.ai.wardGuardRadius);
    // treasure (story 9.8): a key dropped by a foe lies on the ground until somebody steps on it; the closest unit with room in its bag fetches it
    // (a full bag sends the pick-up to the convoy, out of reach during the battle)
    const keyLoot = openable ? s.loot.filter((l) => itemDef(data, l.item).use?.open).map((l) => l.at) : [];
    const fetchAt = plan0?.loot.get(u.uid);
    const errands = guarding || steer.dropErrands
      ? []
      : [...villages.filter((p) => nearestTo(p) === u.uid), ...(plan0 ? (fetchAt ? [fetchAt] : []) : keyLoot.filter((p) => nearestTo(p) === u.uid)), ...recruitable(u), ...steer.errands];
    // treasure: whoever can open a chest heads for the lock the allocation gave it
    const lockAt = plan0?.lock.get(u.uid);
    const keys = lockAt ? [lockAt] : [];
    const nearWard = guarding ? [...enemies].sort((a, b) => dist(a.pos!, ward!.pos!) - dist(b.pos!, ward!.pos!)).map((o) => o.pos!) : [];
    // one healthy unit (the closest) walks to a downed ally when nothing more urgent calls
    const fetch = rescuer === u.uid && hpPct >= lowHp ? downedAllies.map((o) => o.pos!) : [];
    // treasure, no foe left: whoever has no key, no room and no errand walks on towards the locks and keys still open, but not onto the tiles next to a lock
    const treasureIdle = openable ? s.objects.filter((o) => openable.has(o.id)).map((o) => o.at) : [];
    const idleHunt = !!openable && !enemies.length && treasureIdle.length > 0;
    const targets = isGoalUnit
      ? goal!
      : errands.length
        ? errands
        : keys.length
          ? keys
          : nearWard.length
            ? [ward!.pos!]
            : fetch.length
              ? fetch
              : ward
                ? [ward.pos!]
                : idleHunt
                  ? treasureIdle
                  : enemies.map((o) => o.pos!);
    if (line) {
      // the line: a holder walks to its tile, everybody else stands as close behind the line as it can (a tile of the line is for its holder)
      const reserved = new Set(line.cut.map(posKey));
      const free = dests.filter((p) => !reserved.has(posKey(p)) || (post && posKey(p) === posKey(post)));
      const behind = free.filter((p) => line.inside.has(posKey(p)));
      const aim = post ? [post] : line.cut;
      const to = approach(s, u, post ? free : behind.length ? behind : free, aim, danger, 99, walkDistances(data, s, aim));
      explain?.({ unit: u.uid, kind: 'wait', to, note: post ? 'hold line post' : 'behind the line', ...(guardBlock || guardPost ? { tags: [guardBlock ? 'guard:block' : 'guard:post'] } : {}) });
      return { type: 'act', unit: u.uid, to, action: { kind: 'wait' } };
    }
    if (npc && v.type === 'escort') {
      // escort: walk to the exit but end the turn within the radius the NPC follows in; too far off, walk back to it
      const radius = data.balance.ai.followRadius;
      const close = dests.filter((p) => dist(p, npc.pos!) <= radius);
      const lead = close.length ? approach(s, u, close, areaTiles(v.area), danger, vip || hpPct < lowHp ? 0 : 1) : null;
      const to = lead ?? approach(s, u, dests, [npc.pos!], danger, 1);
      explain?.({ unit: u.uid, kind: 'wait', to, note: lead ? 'escort leads to exit' : 'escort returns to the npc', ...(guardBlock || guardPost ? { tags: [guardBlock ? 'guard:block' : 'guard:post'] } : {}) });
      return { type: 'act', unit: u.uid, to, action: { kind: 'wait' } };
    }
    let maxDanger =
      guarding && hpPct >= lowHp
        ? vip
          ? 1
          : 2
        : errands.length && hpPct >= lowHp
          ? Math.max(0, errandDanger - 1)
          : vip || hpPct < lowHp
            ? 0
            : isGoalUnit
              ? 2
              : 1;
    // a careful player keeps further off the foes' reach, a bold one charges into it
    if (!vip) maxDanger = Math.max(0, maxDanger + dangerShift);
    let aim = targets.length ? targets : [u.pos];
    let field: Map<string, number> | undefined = goalWay && (barred ? walkField(data, s, u, goal!, false) : goalWay);
    const hunting = !isGoalUnit && !errands.length && !keys.length && !ward;
    // siege: the foes that are left never come and the victory needs them down; whoever is healthy takes the risk of their reach
    const siege =
      hunting &&
      enemies.length > 0 &&
      (v.type === 'seize' ? enemies.every((o) => staysPut(data, s, o)) : (v.type === 'rout' || v.type === 'boss') && enemies.every((o) => idleFoe(data, s, o)));
    if (siege) {
      const alone = v.type === 'seize' && !s.units.some((o) => o.team === 'player' && active(o) && o.pos && !o.flags.includes('mustSurvive'));
      if ((!vip || alone) && hpPct >= lowHp) maxDanger = Infinity;
      field = walkField(data, s, u, aim, false);
    }
    // a map with levels: a foe on the wall above is reached over its stairs, not by standing under it
    if (hunting && !field && s.levels) field = walkField(data, s, u, aim, false);
    if (gate?.uid === u.uid && hpPct >= lowHp) {
      maxDanger = Infinity;
      aim = [gate.lever.at];
      field = walkField(data, s, u, aim, false);
    }
    if (targets.length && s.objects.some((o) => o.type === 'door' && o.state === 'closed') && !walkField(data, s, u, targets, false).has(posKey(u.pos))) {
      // nothing the unit heads for is reachable on foot: a closed door may be in the way
      const open = walkField(data, s, u, targets, true);
      const door = open.has(posKey(u.pos)) ? doorOnTheWay(s, open, u.pos) : null;
      // a lever opens it too: whoever is nearest walks there and pulls it
      const lever = door ? s.objects.find((o) => o.type === 'lever' && o.state === 'closed' && data.maps[s.mapId]!.objects.find((m) => m.id === o.id)?.links?.includes(door.id)) : undefined;
      if (lever) {
        for (const p of dests) {
          if ((danger.get(posKey(p)) ?? 0) > maxDanger) continue;
          if (availableActions(data, s, u, p).some((a) => a.kind === 'lever' && a.object === lever.id)) {
            explain?.({ unit: u.uid, kind: 'lever', to: p, note: `opens door ${door!.id}` });
            return { type: 'act', unit: u.uid, to: p, action: { kind: 'lever', object: lever.id } };
          }
        }
        aim = [lever.at];
        field = walkField(data, s, u, aim, false);
      } else if (door) {
        const canOpen = (o: BattleUnit) => isScout(data, s, o) || !!hasKey(data, o);
        const company = s.units.some((o) => o.team === 'player' && active(o) && o.pos && canOpen(o));
        const keyAt = s.loot.filter((l) => itemDef(data, l.item).use?.open).map((l) => l.at);
        if (canOpen(u)) {
          for (const p of dests) {
            if ((danger.get(posKey(p)) ?? 0) > maxDanger) continue;
            const o = availableActions(data, s, u, p).find((a) => (a.kind === 'open' || a.kind === 'door') && a.object === door.id);
            if (o) {
              explain?.({ unit: u.uid, kind: 'door', to: p, note: `${o.kind} ${door.id}` });
              return { type: 'act', unit: u.uid, to: p, action: o.kind === 'open' ? { kind: 'open', object: door.id } : { kind: 'door', object: door.id } };
            }
          }
          aim = [door.at];
          field = walkField(data, s, u, aim, false);
        } else if (!company && keyAt.length) {
          // a key lies on the ground (a thief dropped it): somebody picks it up
          aim = keyAt;
          field = walkField(data, s, u, aim, false);
        } else {
          // the others gather in front of the door and leave the tiles next to it to the one who opens it
          field = open;
          if (company) {
            const next = new Set(neighbors(door.at).map(posKey));
            const rest = dests.filter((p) => !next.has(posKey(p)));
            if (rest.length) dests = rest;
          }
        }
      }
    }
    // treasure hunts in rooms (story 9.8): steps around walls, closed doors counted open
    field ??= openable && targets.length ? walkDistances(data, s, targets) : undefined;
    if (idleHunt && !isGoalUnit && !errands.length && !keys.length && !ward) {
      const blocked = new Set([...treasureIdle, ...keyLoot, ...treasureIdle.flatMap(neighbors)].map(posKey));
      const rest = dests.filter((p) => !blocked.has(posKey(p)));
      if (rest.length) dests = rest;
    }
    // tactics track: terrain tie-break (not for goal units), and a unit that must survive leaves a tile it cannot make safe for the safest one
    const bonus = isGoalUnit ? undefined : tileBonus(ctx());
    let to = safestTile(ctx(), approach(s, u, dests, aim, danger, maxDanger, field, bonus), maxDanger, aim);
    // a mistake: any tile the unit can stop on
    const slippedMove = dests.length > 1 && slip();
    if (slippedMove) to = dests[nextInt(profile!.rng!, dests.length)]!;
    const trap = trapSpot(data, s, u, to, enemies);
    // support track: rally, cheer or command from the tile instead of a plain wait
    const closing = trap ? null : supportAtEnd(ctx(), to);
    if (closing) return closing;
    if (explain) {
      const why = isGoalUnit ? 'goal' : errands.length ? 'errands' : keys.length ? 'locks' : nearWard.length || ward ? 'ward' : fetch.length ? 'downed ally' : idleHunt ? 'treasure' : 'enemies';
      const limit = maxDanger === Infinity ? 'inf' : String(maxDanger);
      const moveTags = [...(slippedMove ? [] : approachTags(ctx(), to, (d, b) => approach(s, u, dests, aim, d, maxDanger, field, b), dangerAll, bonus)), ...(guardBlock ? ['guard:block'] : guardPost ? ['guard:post'] : [])];
      explain({ unit: u.uid, kind: trap ? 'trap' : 'approach', to, note: `towards ${why}, maxDanger ${limit}${siege ? ', siege' : ''}${trap ? `, trap at ${trap[0]},${trap[1]}` : ''}`, ...(slippedMove || moveTags.length ? { tags: [...(slippedMove ? ['mistake'] : []), ...moveTags] } : {}) });
    }
    return { type: 'act', unit: u.uid, to, action: trap ? { kind: 'trap', at: trap } : { kind: 'wait' } };
  }
  explain?.({ kind: 'endPhase' });
  return { type: 'endPhase' };
}

/**
 * Fallensteller (story 10.5) when no attack is worth it: a trap on the free tile next to `to` closest to the nearest foe (ties: the
 * smallest tile index), so `pnpm sim` measures the class. Null for a unit that lays no traps or with no foe left.
 */
export function trapSpot(data: GameData, s: BattleState, u: BattleUnit, to: Pos, enemies: BattleUnit[]): Pos | null {
  if (!enemies.length) return null;
  let best: { at: Pos; d: number } | null = null;
  for (const at of trapTiles(data, s, u, to)) {
    const d = Math.min(...enemies.map((o) => dist(o.pos!, at)));
    if (!best || d < best.d || (d === best.d && tileIndex(s, at) < tileIndex(s, best.at))) best = { at, d };
  }
  return best?.at ?? null;
}

/**
 * Plays a battle to the end with autoCommand; returns the final state, the command log and why it stopped. `profile`
 * (`pnpm sim --profile`): a profile that makes mistakes draws them from a stream seeded from the start state's RNG, which it
 * only reads. `trace` (optional, for a recorded re-run of one battle) is told every command with its own events, the state
 * after it and the decision behind it; without it the loop does the same work as before (one branch per command).
 */
export function autoplay(
  data: GameData,
  start: BattleState,
  maxCommands = 2000,
  profile?: Partial<SimBattleStyle>,
  trace?: AutoTrace,
): { state: BattleState; log: Command[]; events: GameEvent[]; stopped: AutoStopped; side?: SideLog } {
  const style: AutoStyle | undefined = profile && {
    ...profile,
    ...(profile.mistakes ? { rng: seedRng(hash32((start.rng[0] ^ start.rng[2]) >>> 0, (start.rng[1] ^ start.rng[3]) >>> 0)) } : {}),
    // side track: what was pursued and what was given up (only with the knob)
    ...(profile.sideObjectives ? { sideLog: {} } : {}),
  };
  let s = start;
  const log: Command[] = [];
  const events: GameEvent[] = [];
  let decision: AiDecision | undefined;
  const explain: AiExplain | undefined = trace?.onStep ? (d) => void (decision = d) : undefined;
  trace?.onStart?.(start);
  let lastEvents: readonly GameEvent[] | undefined;
  // tactics knobs: a player phase in which nobody moved or acted twice in a row means everybody waits for a danger that never leaves (a
  // hold foe that bars the way); the units then accept one more point of danger per further idle phase, like a player who loses patience
  const patience = style && (style.dangerModel === 'damage' || style.focusFire) ? data.balance.simulation.player.stall.rounds : 0;
  const baseShift = style?.dangerShift ?? STANDARD_STYLE.dangerShift;
  let idle = 0;
  let moved = false;
  for (let i = 0; i < maxCommands && !s.outcome; i++) {
    // tactics track: the shared plan of the phase (only with focus fire on)
    if (style?.focusFire) {
      const plan = updatePhase(data, s, style, style.phase, lastEvents);
      if (plan) style.phase = plan;
    }
    if (patience) style!.dangerShift = baseShift + Math.max(0, idle - patience + 1);
    const cmd = autoCommand(data, s, style, explain);
    if (patience) {
      if (cmd.type === 'endPhase') {
        idle = moved ? 0 : idle + 1;
        moved = false;
      } else if (cmd.type !== 'act' || cmd.action.kind !== 'wait' || !samePos(s.units.find((o) => o.uid === cmd.unit)?.pos ?? cmd.to, cmd.to)) moved = true;
    }
    const turn = s.turn;
    const phase = s.phase;
    const r = applyCommand(data, s, cmd);
    s = r.state;
    log.push(cmd);
    events.push(...r.events);
    lastEvents = r.events;
    if (trace?.onStep) {
      trace.onStep({ index: i, command: cmd, turn, phase, events: r.events, state: s, ...(decision ? { decision } : {}) });
      decision = undefined;
    }
    if (s.turn > 40) break;
  }
  return { state: s, log, events, stopped: s.outcome ? 'outcome' : s.turn > 40 ? 'turnLimit' : 'commandLimit', ...(style?.sideLog ? { side: style.sideLog } : {}) };
}
