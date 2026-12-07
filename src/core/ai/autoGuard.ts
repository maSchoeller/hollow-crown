/**
 * GUARD TRACK of the simulated player (knob `guardWard`, numbers in `simulation.player.guard`; design round 4, 2026-12-06): the player
 * looks after the units whose death loses the battle (the defended ward, a non-player unit in a `unit_dies` defeat, the escort NPC, an open
 * `protect_npc` side objective). The lord and the avatar (`mustSurvive`) and player units in a `unit_dies` defeat are NOT guarded here:
 * they act for themselves and have their own caution (danger weight 12, safest tile).
 *
 * What a player sees is all it uses: positions, HP, weapons, terrain and the danger range of the foes it can see (not shadows, not
 * fogged tiles). It never reads `ai.target` of a foe, and `ai.profile` only for the visible fact that a foe stands still (hold/guard): a threat is "this foe reaches an attack tile on the ward in its next
 * phase". Three reactions, all as plan scores or as a restriction of the tiles a unit may stop on (no new command is ever made):
 *  - kill (guardWard >= 0.5): when the units that reach a threatening foe deal enough to fell it, each contributor gets `killBonus` on
 *    that attack, and the ward-line filter of the dispatcher is lifted for it; a foe that cannot be felled is weakened (`weakenBonus`).
 *  - block (>= 1.5): the free tiles a foe could strike the ward from (at most `block`) are filled by units that reach them, all or none.
 *  - post (>= 1): a unit whose tile keeps a foe off the ward (it counts as a post when the foe would threaten the ward with the unit
 *    taken off the board; an occupied tile is never in `threatTiles`, so this must be a counterfactual) stays on it. A unit counts by its
 *    body or by its hold zone, and units that only keep the foe out together (each alone is redundant) are posts as a minimal group: potion, errand,
 *    scouting and the like are all done from the tile, and an attack that leaves it pays `leaveCost` unless it fells the foe the tile
 *    kept out.
 * Level 2 (optimizer) uses the wider `reach` numbers (levels below use the average player's). With the knob at 0 `guardFor` returns null before it reads anything. No RNG, no
 * clock; every counterfactual runs on a shallow copy of the state (never on the live one), results are cached per state object.
 */
import type { Pos } from '../defs';
import type { GameData } from '../gameData';
import { resolvedMap } from '../battle/difficultyMap';
import { activeVictory } from '../battle/activeVictory';
import type { BattleState, BattleUnit } from '../state';
import { active, dist, isHostile, onMap, posKey, samePos } from '../util';
import { expectedDamage, forecast } from '../rules/combat';
import { combinedRange, destinations, reachable, strikeTiles, threatTiles } from '../rules/movement';
import { shadowHidden } from '../rules/stealth';
import { visibleTiles, fogOn } from '../rules/vision';
import { asleep, attackPlans, type Plan, type ScoreOverride } from './ai';
import type { ResolvedStyle } from './autoCtx';
import { enemyView } from './enemyView';
import { isGoalUnit, sideStates } from './autoSide';

export interface Guard {
  /** the level of the knob this was made for */
  level: number;
  /** own units that keep a foe off a ward by standing where they are: uid -> the foes their tile keeps out */
  posts: ReadonlyMap<string, ReadonlySet<string>>;
  /** the foe `uid` is meant to fell this phase (the units that reach it deal enough together) */
  killOf(uid: string): string | undefined;
  /** the tile `uid` is meant to stand on to close it to a foe */
  blockOf(uid: string): Pos | undefined;
  /** a foe that can hit a ward and is not felled: hits on it are worth something */
  weakens(foeUid: string): boolean;
  /** whether the post `uid` may leave its tile for an attack on `target` (it fells the foe the tile kept out) */
  mayLeaveFor(uid: string, target: string): boolean;
}

interface Threat {
  foe: BattleUnit;
  ward: BattleUnit;
}

const standsStill = (u: BattleUnit) => !!u.ai && (u.ai.profile === 'hold' || u.ai.profile === 'guard');

/** The units whose death loses the battle and that the company can look after (see the header). */
export function guardedUnits(data: GameData, s: BattleState): BattleUnit[] {
  const map = resolvedMap(data, s);
  const v = activeVictory(map, s);
  const ids = new Set<string>();
  if (v.type === 'defend' || v.type === 'escort') ids.add(v.unit);
  for (const d of map.objectives.defeat) if (d.type === 'unit_dies') ids.add(d.unit);
  for (const st of sideStates(data, s)) if (st.status === 'open' && st.def.type === 'protect_npc' && st.def.unit) ids.add(st.def.unit);
  if (!ids.size) return [];
  return s.units
    .filter((o) => o.team !== 'player' && o.team !== 'enemy' && active(o) && o.pos && !o.flags.includes('mustSurvive') && (ids.has(o.id) || ids.has(o.uid)))
    .sort((a, b) => (a.uid < b.uid ? -1 : a.uid > b.uid ? 1 : 0));
}

const cache = new WeakMap<BattleState, { data: GameData; level: number; finishDowned: unknown; dangerAware: unknown; guard: Guard | null }>();

/** The guard of this state, or null when the knob is off or there is nothing to guard / nobody near it. */
export function guardFor(data: GameData, s: BattleState, style: ResolvedStyle, over?: ScoreOverride): Guard | null {
  if (!(style.guardWard > 0)) return null;
  const hit = cache.get(s);
  if (hit && hit.data === data && hit.level === style.guardWard && hit.finishDowned === over?.finishDowned && hit.dangerAware === over?.dangerAware) return hit.guard;
  const guard = build(data, s, style, over);
  cache.set(s, { data, level: style.guardWard, finishDowned: over?.finishDowned, dangerAware: over?.dangerAware, guard });
  return guard;
}

/** Foes of `ward` the player sees and that act next phase, near enough to matter. */
function foesNear(data: GameData, s: BattleState, ward: BattleUnit, radius: number, seen: Set<string> | null): BattleUnit[] {
  return s.units.filter(
    (o) =>
      onMap(o) &&
      active(o) &&
      isHostile(o.team, ward.team) &&
      dist(o.pos!, ward.pos!) <= radius &&
      !asleep(data, s, o) &&
      !shadowHidden(data, s, o) &&
      (!seen || seen.has(posKey(o.pos!))),
  );
}

/** The foes (of `foes`) that reach an attack tile on `ward` next phase on the board `s`. */
function hitting(data: GameData, s: BattleState, ward: BattleUnit, foes: BattleUnit[]): BattleUnit[] {
  const k = posKey(ward.pos!);
  return foes.filter((f) => threatTiles(data, enemyView(data, s, f.uid), f, standsStill(f)).has(k));
}

/** The tiles `foe` could stand on next phase and hit `ward` from, on the board `board` (units on it block, so an occupied tile is never in the list). */
function attackTiles(data: GameData, board: BattleState, foe: BattleUnit, ward: BattleUnit): Pos[] {
  const view = enemyView(data, board, foe.uid);
  const range = combinedRange(data, view, foe);
  if (!range) return [];
  const from = standsStill(foe) ? [foe.pos!] : destinations(view, foe, reachable(data, view, foe));
  return from.filter((o) => strikeTiles(data, view, foe, o, range).some((p) => samePos(p, ward.pos!)));
}

function build(data: GameData, s: BattleState, style: ResolvedStyle, over?: ScoreOverride): Guard | null {
  const tune = data.balance.simulation.player.guard;
  const level = style.guardWard;
  const reach = level >= 2 ? tune.reach.optimizer : tune.reach.average;
  const wards = guardedUnits(data, s).slice(0, tune.maxGuarded);
  if (!wards.length) return null;
  const seen = fogOn(data, s) ? visibleTiles(data, s, 'player') : null;
  const threats: Threat[] = [];
  const posts = new Map<string, Set<string>>();
  const holders = new Set<string>();
  // own units that could be a post: not the lord (he acts for himself), not a unit that walks to the goal (the dispatcher never steers it), still able to move (or the one that follows up after its hit)
  const mine = s.units
    .filter((o) => o.team === 'player' && active(o) && o.pos && !o.flags.includes('mustSurvive') && (!o.acted || s.pursue?.unit === o.uid) && !isGoalUnit(data, s, o))
    .sort((a, b) => (a.uid < b.uid ? -1 : a.uid > b.uid ? 1 : 0));
  for (const ward of wards) {
    const foes = foesNear(data, s, ward, tune.foeRadius, seen);
    if (!foes.length) continue;
    const now = hitting(data, s, ward, foes);
    for (const f of now) threats.push({ foe: f, ward });
    if (level < 1) continue;
    // posts, as a counterfactual (an occupied tile is never an attack tile on the board as it is): with the units that can still move off
    // the board, which tiles could each foe strike the ward from? A unit standing on one of them holds a post when taking only it off
    // the board opens that tile to the foe too
    const movable = new Set(mine.map((o) => o.uid));
    const bare = { ...s, units: s.units.filter((o) => !movable.has(o.uid)) };
    const threatening = new Set(now.map((f) => f.uid));
    for (const f of foes) {
      const open = new Set(attackTiles(data, bare, f, ward).map(posKey));
      if (!open.size) continue;
      // the units that are the block against this foe: by their body (standing on an attack tile) or by their hold zone (a unit next to
      // the lane ends the foe's move); the foe cannot reach the ward now
      const near = mine.filter((p) => dist(p.pos!, ward.pos!) <= tune.postRadius);
      const blocks: BattleUnit[] = [];
      if (threatening.has(f.uid)) {
        // the foe reaches the ward anyway: a unit on an attack tile is no post (the tile is one of several), but a block must not take it off its tile
        for (const p of near) if (open.has(posKey(p.pos!))) holders.add(p.uid);
      } else {
        const without = (out: Set<string>) => ({ ...s, units: s.units.filter((o) => !out.has(o.uid)) });
        const opens = (out: Set<string>) => attackTiles(data, without(out), f, ward).length > 0;
        for (const p of near) if (opens(new Set([p.uid]))) blocks.push(p);
        if (!blocks.length && near.length) {
          // each one alone is redundant (two vanguards whose zones both stop the foe): the group is the block. Put the units back one at a
          // time until the foe is out again, then take out every one that is not needed
          const out = new Set(near.map((o) => o.uid));
          const group: BattleUnit[] = [];
          for (const p of near) {
            out.delete(p.uid);
            group.push(p);
            if (!opens(out)) break;
          }
          if (!opens(out)) {
            for (const p of [...group]) {
              out.add(p.uid);
              if (opens(out)) out.delete(p.uid);
              else group.splice(group.indexOf(p), 1);
            }
            blocks.push(...group);
          }
        }
      }
      // a ring of more blocks than a player can hold is not held: the company fights the foes as they come
      if (blocks.length > reach.block) {
        for (const p of blocks) holders.add(p.uid);
        continue;
      }
      for (const p of blocks) {
        const set = posts.get(p.uid) ?? new Set<string>();
        set.add(f.uid);
        posts.set(p.uid, set);
      }
    }
  }
  if (!threats.length && !posts.size) return null;

  // the foes to deal with, the weakest first (a unique list, at most `maxThreats`)
  const order = new Map<string, Threat>();
  for (const t of [...threats].sort((a, b) => a.foe.hp - b.foe.hp || (a.foe.uid < b.foe.uid ? -1 : 1))) if (!order.has(t.foe.uid)) order.set(t.foe.uid, t);
  const list = [...order.values()].slice(0, tune.maxThreats);

  const kill = new Map<string, string>();
  const killed = new Set<string>();
  const blocks = new Map<string, Pos>();
  let planned = false;
  // the kill and block plans cost an attack search for every unready unit: made once per state and only when a foe can hit a ward
  const plan = () => {
    if (planned) return;
    planned = true;
    if (!list.length) return;
    const ready = mine.filter((o) => !o.acted);
    for (const t of list) {
      const f = t.foe;
      const contributors: Array<{ uid: string; dealt: number }> = [];
      for (const v of ready) {
        if (kill.has(v.uid)) continue;
        const opens = posts.get(v.uid);
        // a post fights from its tile unless the foe it keeps out is this one alone (it may go for that foe)
        const from = opens && !(opens.size === 1 && opens.has(f.uid)) ? [v.pos!] : destinations(s, v, reachable(data, s, v));
        const plans = attackPlans(data, s, v, from, f.uid, false, over)
          .sort((a, b) => b.score - a.score)
          .slice(0, tune.plansPerUnit);
        let best = 0;
        for (const p of plans) {
          if (p.action.kind !== 'attack') continue;
          best = Math.max(best, expectedDamage(forecast(data, s, v.uid, f.uid, p.action.weapon, p.to)).dealt);
        }
        if (best > 0) contributors.push({ uid: v.uid, dealt: best });
      }
      contributors.sort((a, b) => b.dealt - a.dealt || (a.uid < b.uid ? -1 : 1));
      const team: string[] = [];
      let sum = 0;
      for (const c of contributors) {
        if (team.length >= reach.attackers || sum >= f.hp) break;
        team.push(c.uid);
        sum += c.dealt;
      }
      if (sum >= f.hp && team.length) {
        for (const uid of team) kill.set(uid, f.uid);
        killed.add(f.uid);
      }
    }
    if (level < 1.5) return;
    // block: the free tiles the foe could hit the ward from, all of them or none
    const walks = new Map<string, Map<string, number>>();
    const walkOf = (v: BattleUnit) => {
      let w = walks.get(v.uid);
      if (!w) {
        const r = reachable(data, s, v);
        w = new Map(destinations(s, v, r).map((p) => [posKey(p), r.get(posKey(p))?.cost ?? 0] as const));
        walks.set(v.uid, w);
      }
      return w;
    };
    const used = new Set<string>();
    const filled = new Set<string>();
    for (const t of list) {
      const f = t.foe;
      if (killed.has(f.uid)) continue;
      const view = enemyView(data, s, f.uid);
      const range = combinedRange(data, view, f);
      if (!range) continue;
      const from = standsStill(f) ? [f.pos!] : destinations(view, f, reachable(data, view, f));
      const tiles = from.filter((o) => strikeTiles(data, view, f, o, range).some((p) => samePos(p, t.ward.pos!)));
      // the foe already stands on an attack tile (or there are too many): nothing to fill
      if (!tiles.length || tiles.some((p) => samePos(p, f.pos!)) || tiles.length > reach.block) continue;
      const free = ready.filter((o) => !kill.has(o.uid) && !posts.has(o.uid) && !holders.has(o.uid) && !used.has(o.uid));
      const pick = new Map<string, string>();
      const taken = new Set<string>();
      const candidates = (p: Pos) => free.filter((o) => !taken.has(o.uid) && walkOf(o).has(posKey(p)));
      for (const p of [...tiles].sort((a, b) => candidates(a).length - candidates(b).length || (posKey(a) < posKey(b) ? -1 : posKey(a) > posKey(b) ? 1 : 0))) {
        if (filled.has(posKey(p))) continue;
        const c = candidates(p).sort((a, b) => walkOf(a).get(posKey(p))! - walkOf(b).get(posKey(p))! || (a.uid < b.uid ? -1 : 1))[0];
        if (!c) {
          pick.clear();
          break;
        }
        taken.add(c.uid);
        pick.set(posKey(p), c.uid);
      }
      for (const [k, uid] of pick) {
        used.add(uid);
        filled.add(k);
        const [x, y] = k.split(',').map(Number) as Pos;
        blocks.set(uid, [x!, y!]);
      }
    }
  };
  const foeOf = (uid: string) => list.some((t) => t.foe.uid === uid);
  return {
    level,
    posts,
    killOf(uid) {
      plan();
      return kill.get(uid);
    },
    blockOf(uid) {
      plan();
      return blocks.get(uid);
    },
    weakens(foeUid) {
      plan();
      return foeOf(foeUid) && !killed.has(foeUid);
    },
    mayLeaveFor(uid, target) {
      plan();
      const opens = posts.get(uid);
      return !opens || (opens.size === 1 && opens.has(target));
    },
  };
}

/**
 * The attack plans of unit `u` with the guard's bonuses and costs: `killBonus` on a hit that is part of a kill on a foe at a ward,
 * `weakenBonus` (scaled by the share of its HP the hit removes) on any other hit on such a foe, and `leaveCost` off a plan that takes a
 * post off its tile (unless it fells the foe the tile kept out). Neutral without a guard.
 */
export function guardPlans<T extends Plan>(data: GameData, s: BattleState, u: BattleUnit, g: Guard | null, plans: T[]): T[] {
  if (!g || !u.pos) return plans;
  const tune = data.balance.simulation.player.guard;
  const target = g.killOf(u.uid);
  const post = g.posts.has(u.uid);
  return plans.map((p) => {
    let add = 0;
    const parts: Record<string, number> = {};
    if (p.action.kind === 'attack') {
      const tid = p.action.target;
      if (tid === target) {
        add += tune.killBonus;
        parts.guardKill = tune.killBonus;
      } else if (g.weakens(tid)) {
        const foe = s.units.find((o) => o.uid === tid);
        const dealt = foe ? expectedDamage(forecast(data, s, u.uid, tid, p.action.weapon, p.to)).dealt : 0;
        if (foe && dealt > 0) {
          const bonus = tune.weakenBonus * Math.min(1, dealt / Math.max(1, foe.hp));
          add += bonus;
          parts.guardWeaken = bonus;
        }
      }
    }
    if (post && !samePos(p.to, u.pos!) && !(p.action.kind === 'attack' && g.mayLeaveFor(u.uid, p.action.target))) {
      add -= tune.leaveCost;
      parts.guardLeave = -tune.leaveCost;
    }
    if (!add) return p;
    return { ...p, score: p.score + add, ...(p.parts ? { parts: { ...p.parts, ...parts } } : {}) };
  });
}
