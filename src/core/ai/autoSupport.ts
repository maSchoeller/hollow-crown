/**
 * SUPPORT TRACK of the simulated player (knobs `staves`, `staffHealBelow`, `spells`, `aim`, `support`, `hitAndRun`, `items`,
 * `allyHeal`; design research/ai-realism-design.md section 2). `autoCommand` (autoplay.ts) is the dispatcher and calls the four
 * hooks below; every hook returns "no decision" (`null` or an empty list) while its knob is off, so the old play is untouched.
 * Rules for every branch: build commands from the game's own queries (`availableActions`, `staffTargets`, `castTargets`,
 * `pursueReach` ...) so they are legal by construction; never touch the mistakes stream; explain each decision with the trace kind
 * of this track (`staff`, `cast`, `aim`, `rally`, `command`, `cheer`, `pursue`, `give`, `item`; German text in src/lab/describe.ts).
 * The simulated player sees through fog like the rest of `autoCommand` (the one documented exception to "same information").
 */
import { aimTargets, availableActions, cheerReach, classPreview, itemTargets, skillUsable, staffTargets } from '../battle/actions';
import type { Command } from '../battle/commands';
import type { Pos } from '../defs';
import type { GameData } from '../gameData';
import { castSource, castTargets, fireArea } from '../rules/cast';
import { expectedDamage, forecast } from '../rules/combat';
import { fleesAtZero } from '../rules/effects';
import { healStaff, staffHeal } from '../rules/heal';
import { bagIsFull, itemDef } from '../rules/items';
import { destinations, pursueReach, reachable } from '../rules/movement';
import { classActionId } from '../rules/roles';
import { activeSkillIds, skillRadius } from '../rules/skills';
import { computeStats } from '../rules/stats';
import type { BattleState, BattleUnit } from '../state';
import { active, dist, getUnit, isHostile, neighbors, posKey, samePos } from '../util';
import { asleep, attackPlans, classPlans, type ClassShot, type Plan, type ScoreOverride } from './ai';
import type { ResolvedStyle, UnitCtx } from './autoCtx';
import type { AiDecisionKind, AiExplain } from './trace';

const NO_PLANS: readonly Plan[] = Object.freeze([]);

/** The trace kind a plan of the dispatcher is explained with: `aim` and `command` plans are this track's, everything else an attack. */
export function planKind(action: Plan['action']): AiDecisionKind {
  return action.kind === 'aim' ? 'aim' : action.kind === 'command' ? 'command' : 'attack';
}

/** How much threat the unit accepts on a tile for a support action: the same limit the movement fallback uses (vip and hurt units none). */
function dangerLimit(c: UnitCtx): number {
  if (c.vip) return 0;
  return c.hpPct < c.style.lowHp ? 0 : Math.max(0, 1 + c.style.dangerShift);
}

const threat = (c: UnitCtx, p: Pos): number => c.danger.get(posKey(p)) ?? 0;

/**
 * A sleeping foe is counted as staying put by the danger map, but it wakes when a unit of the player comes within its radius (the
 * default is `ai.radius ?? 3`) and then strikes in the same phase. A unit that must not fall stays out of those radii.
 */
function wakesFoe(c: UnitCtx, p: Pos): boolean {
  return c.s.units.some((o) => o.team === 'enemy' && active(o) && o.pos && asleep(c.data, c.s, o) && dist(o.pos, p) <= (o.ai?.radius ?? 3));
}
const tileLess = (a: Pos, b: Pos): number => a[1] - b[1] || a[0] - b[0];
const pctOf = (data: GameData, o: BattleUnit): number => (o.hp * 100) / computeStats(data, o).maxHp;

/** What `scoreContext` is told about the player's own flags (the knobs `finishDowned` / `dangerAware`), as the dispatcher passes it. */
const scoreOver = (style: ResolvedStyle): ScoreOverride | undefined =>
  style.finishDowned !== undefined || style.dangerAware !== undefined ? { finishDowned: style.finishDowned, dangerAware: style.dangerAware } : undefined;

/** Foes of the unit that it may talk over instead of fighting: a support action must not burn or shoot them. */
const recruitable = (c: UnitCtx): Set<string> =>
  new Set(c.enemies.filter((o) => o.recruit && (o.recruit.by === 'any' || o.recruit.by.includes(c.u.id))).map((o) => o.uid));

const healPotion = (data: GameData, u: BattleUnit) => u.bag.find((i) => itemDef(data, i).use?.heal && (i.charges ?? 1) > 0);

/** Best attack score an ally could reach from where it can walk to (what a rally, a cheer or a command is worth to it); -Infinity without a plan. */
function bestPlan(c: UnitCtx, ally: BattleUnit): number {
  const dests = destinations(c.s, ally, reachable(c.data, c.s, ally));
  return attackPlans(c.data, c.s, ally, dests, undefined, false, scoreOver(c.style))[0]?.score ?? -Infinity;
}

// ---------------------------------------------------------------------------------------------------------------------------------
// Hook 0: hit and run
// ---------------------------------------------------------------------------------------------------------------------------------

/**
 * Hook 0, called once at the top of `autoCommand`, before any unit is evaluated: the hit-and-run follow-up (`pursue` command) of a
 * player unit whose attack opened `s.pursue`: the reachable free tile with strictly less threat than the unit's own (ties: shorter
 * walk, then the tile index). `danger` is the dispatcher's count map for all units. No safer tile = no command (the next command
 * of any unit ends the chance, as for a human who does not follow up).
 */
export function pursueStep(data: GameData, s: BattleState, style: ResolvedStyle, danger: Map<string, number>, explain?: AiExplain): Command | null {
  if (!style.hitAndRun || !s.pursue) return null;
  const u = s.units.find((o) => o.uid === s.pursue!.unit);
  if (!u || u.team !== 'player' || !active(u) || !u.pos) return null;
  const reach = pursueReach(data, s, u);
  if (!reach) return null;
  const here = danger.get(posKey(u.pos)) ?? 0;
  if (here <= 0) return null;
  let best: { to: Pos; d: number; cost: number } | null = null;
  for (const to of destinations(s, u, reach)) {
    if (samePos(to, u.pos)) continue;
    const d = danger.get(posKey(to)) ?? 0;
    if (d >= here) continue;
    const cost = reach.get(posKey(to))?.cost ?? 0;
    if (!best || d < best.d || (d === best.d && (cost < best.cost || (cost === best.cost && tileLess(to, best.to) < 0)))) best = { to, d, cost };
  }
  if (!best) return null;
  explain?.({ unit: u.uid, kind: 'pursue', to: best.to, note: `danger ${here} -> ${best.d}` });
  return { type: 'pursue', unit: u.uid, to: best.to };
}

// ---------------------------------------------------------------------------------------------------------------------------------
// Hook 1: before the attack
// ---------------------------------------------------------------------------------------------------------------------------------

/** `allyHeal`: a unit with a healing potion hands it to a hurt neighbour without one (a free `trade`; no command heals an ally with an item). */
function give(c: UnitCtx): Command | null {
  const { data, s, u, style } = c;
  if (!style.allyHeal || u.freeUsed.trade || !u.pos || c.hpPct < style.healBelow) return null;
  const potion = healPotion(data, u);
  if (!potion) return null;
  let pick: { o: BattleUnit; pct: number } | null = null;
  for (const p of neighbors(u.pos)) {
    const o = s.units.find((x) => active(x) && x.pos && samePos(x.pos, p));
    if (!o || o.team !== u.team || o.uid === u.uid) continue;
    const pct = pctOf(data, o);
    if (pct >= style.healBelow || healPotion(data, o) || bagIsFull(data, o.bag, potion)) continue;
    if (!pick || pct < pick.pct || (pct === pick.pct && o.uid < pick.o.uid)) pick = { o, pct };
  }
  if (!pick) return null;
  c.explain?.({ unit: u.uid, kind: 'give', target: pick.o.uid, note: `hp ${Math.round(pick.pct)}% < ${style.healBelow}%` });
  return { type: 'trade', unit: u.uid, with: pick.o.uid, ops: [{ item: potion.uid, to: pick.o.uid, slot: 'bag' }] };
}

/**
 * `staves`: heal the hurt ally below `staffHealBelow` that is lowest in HP share, from a tile with acceptable threat (the healer plays
 * safe), when the heal restores at least `min(5, staff power)` HP. The shape of the enemy's `healPlan`, with the player's danger limit.
 */
function heal(c: UnitCtx): Command | null {
  const { data, s, u, style } = c;
  if (!style.staves || !u.pos) return null;
  const staff = healStaff(data, u);
  if (!staff || itemDef(data, staff).kind !== 'staff') return null;
  const st = computeStats(data, u, { state: s });
  const power = (itemDef(data, staff).heal ?? 0) + st.stats.mag + st.skills.healBonus;
  const limit = dangerLimit(c);
  let best: { to: Pos; target: BattleUnit; pct: number; gain: number; d: number } | null = null;
  for (const to of c.dests) {
    const d = threat(c, to);
    if (d > limit) continue;
    for (const tid of staffTargets(data, s, u, to)) {
      const t = getUnit(s, tid);
      const pct = pctOf(data, t);
      if (pct >= style.staffHealBelow) continue;
      const gain = staffHeal(data, s, u, t, staff).heals.reduce((n, h) => n + h.amount, 0);
      if (gain < Math.min(5, power)) continue;
      const better =
        !best ||
        pct < best.pct ||
        (pct === best.pct && (d < best.d || (d === best.d && (to[1] < best.to[1] || (to[1] === best.to[1] && to[0] < best.to[0])))));
      if (better) best = { to, target: t, pct, gain, d };
    }
  }
  if (!best) return null;
  c.explain?.({ unit: u.uid, kind: 'staff', target: best.target.uid, to: best.to, score: best.pct, note: `hp ${Math.round(best.pct)}% < ${style.staffHealBelow}%, heals ${best.gain}` });
  return { type: 'act', unit: u.uid, to: best.to, action: { kind: 'staff', target: best.target.uid } };
}

/** `items`: a unit that burns or is slowed under threat drinks a cure item (self only; the ally cure needs a target the AI never looks for). */
function cure(c: UnitCtx): Command | null {
  const { data, u, style } = c;
  if (!style.items || !u.pos || !u.status.some((x) => x.id === 'burning' || x.id === 'slowed') || threat(c, u.pos) <= 0) return null;
  const item = u.bag.find((i) => {
    const use = itemDef(data, i).use;
    return !!use?.cureStatus && use.target !== 'ally' && (i.charges ?? 1) > 0;
  });
  if (!item) return null;
  // the calmest tile it can reach (the unit drinks where it ends its move)
  let to = u.pos;
  let d = threat(c, u.pos);
  for (const p of c.dests) {
    const dp = threat(c, p);
    if (dp < d || (dp === d && dist(p, u.pos) < dist(to, u.pos)) || (dp === d && dist(p, u.pos) === dist(to, u.pos) && tileLess(p, to) < 0)) {
      to = p;
      d = dp;
    }
  }
  const status = u.status.find((x) => x.id === 'burning' || x.id === 'slowed')!.id;
  c.explain?.({ unit: u.uid, kind: 'item', to, note: `cure ${status}` });
  return { type: 'act', unit: u.uid, to, action: { kind: 'item', item: item.uid } };
}

/**
 * `spells`: fire on a cluster. The enemy elementalist's rule (`castPlan`, ai.ts) with the player's roles: from a tile with acceptable
 * threat, cast when the burn area (target plus the flammable tiles the fire spreads to) holds at least `ai.castMinTargets` foes more
 * than own units, recruitable foes and bystanders counted as friends, unless the unit's best attack kills for sure (`ai.castLethalChance`).
 * No water, wind or earth: no rule of thumb for a human (product question 7 of the design).
 */
function cast(c: UnitCtx): Command | null {
  const { data, s, u, style } = c;
  if (!style.spells || !u.pos || classActionId(data, u, s) !== 'cast') return null;
  const { src } = castSource(data, s, u);
  if (!src || src.element !== 'fire') return null;
  const w = data.balance.ai;
  const limit = dangerLimit(c);
  const origins = c.dests.filter((p) => threat(c, p) <= limit);
  if (!origins.length) return null;
  const spare = recruitable(c);
  const foes = s.units.filter((o) => active(o) && o.pos && isHostile(o.team, u.team) && !o.untargetable && !spare.has(o.uid));
  const others = s.units.filter((o) => active(o) && o.pos && !foes.includes(o));
  // a sure kill by weapon needs no spell
  const attacks = attackPlans(data, s, u, origins, undefined, false, scoreOver(style));
  const sure = attacks.find((p) => p.score > -500) ?? attacks[0];
  if (sure && sure.action.kind === 'attack' && expectedDamage(forecast(data, s, u.uid, sure.action.target, sure.action.weapon, sure.to)).killChance * 100 >= w.castLethalChance) return null;
  let best: { to: Pos; at: Pos; net: number; d: number } | null = null;
  for (const to of origins) {
    for (const at of castTargets(data, s, u, to)) {
      const keys = new Set(fireArea(data, s, at).map(posKey));
      const inside = (o: BattleUnit) => keys.has(posKey(o.uid === u.uid ? to : o.pos!));
      const net = foes.filter(inside).length - others.filter(inside).length;
      if (net < w.castMinTargets) continue;
      const d = threat(c, to);
      const better =
        !best ||
        net > best.net ||
        (net === best.net && (d < best.d || (d === best.d && (tileLess(to, best.to) < 0 || (samePos(to, best.to) && tileLess(at, best.at) < 0)))));
      if (better) best = { to, at, net, d };
    }
  }
  if (!best) return null;
  c.explain?.({ unit: u.uid, kind: 'cast', to: best.to, score: best.net, note: `fire net=${best.net} at ${best.at[0]},${best.at[1]}` });
  return { type: 'act', unit: u.uid, to: best.to, action: { kind: 'cast', at: best.at } };
}

/**
 * `items`: a thrown damage item (fire bomb) when it kills for sure: its flat damage reaches `simulation.player.bombMinKill` times the
 * target's HP, the target is no recruit and no lieutenant (it would flee instead of dying), no attack of the unit kills as surely,
 * and the fire it lights stays off own units. Bombs are rare (nobody carries one into a battle unless the home heuristic packs it).
 */
function bomb(c: UnitCtx): Command | null {
  const { data, s, u, style } = c;
  if (!style.items || !u.pos) return null;
  const bombs = u.bag.filter((i) => !!itemDef(data, i).use?.damage && (i.charges ?? 1) > 0);
  if (!bombs.length) return null;
  const limit = dangerLimit(c);
  const spare = recruitable(c);
  const minKill = data.balance.simulation.player.bombMinKill;
  let best: { to: Pos; item: string; target: BattleUnit; d: number } | null = null;
  for (const item of bombs) {
    const use = itemDef(data, item).use!;
    for (const to of c.dests) {
      const d = threat(c, to);
      if (d > limit) continue;
      for (const tid of itemTargets(data, s, u, to, item.uid)) {
        const t = getUnit(s, tid);
        if (t.uid === u.uid || !t.pos || spare.has(t.uid) || fleesAtZero(t) || use.damage! < t.hp * minKill) continue;
        // the fire (bomb: ignite) may spread to flammable neighbours: no own unit or bystander in the burn area
        if (use.terrain === 'ignite') {
          const area = new Set(fireArea(data, s, t.pos).map(posKey));
          if (s.units.some((o) => active(o) && o.pos && !isHostile(o.team, u.team) && area.has(posKey(o.uid === u.uid ? to : o.pos)))) continue;
        }
        // a weapon that kills as surely makes the bomb a waste
        const surely = attackPlans(data, s, u, [to], tid).some((p) => p.action.kind === 'attack' && expectedDamage(forecast(data, s, u.uid, tid, p.action.weapon, p.to)).killChance >= 0.999);
        if (surely) continue;
        if (!best || d < best.d || (d === best.d && (tileLess(to, best.to) < 0 || (samePos(to, best.to) && t.hp > best.target.hp)))) best = { to, item: item.uid, target: t, d };
      }
    }
  }
  if (!best) return null;
  c.explain?.({ unit: u.uid, kind: 'item', target: best.target.uid, to: best.to, note: `bomb kills hp ${best.target.hp}` });
  return { type: 'act', unit: u.uid, to: best.to, action: { kind: 'item', item: best.item, target: best.target.uid } };
}

/**
 * Hook 1, called for every unit after the self-potion check and before the attack plans: in this order the potion hand-over
 * (`trade`, free), staff heal, cure item, fire spell, thrown item. A returned command ends this `autoCommand` call; the free
 * `trade` ends nothing, the next call goes on with the same unit.
 */
export function supportBeforeAttack(c: UnitCtx): Command | null {
  const s = c.style;
  if (!(s.allyHeal || s.staves || s.items || s.spells)) return null;
  return give(c) ?? heal(c) ?? cure(c) ?? cast(c) ?? bomb(c);
}

// ---------------------------------------------------------------------------------------------------------------------------------
// Hook 2: extra plans
// ---------------------------------------------------------------------------------------------------------------------------------

/** `aim` (marksman): from the tile it stands on, every shot `aim` offers (more reach, more hit), scored like attacks from there. */
function aimShots(c: UnitCtx): readonly Plan[] {
  const { data, s, u, style } = c;
  if (!style.aim || !u.pos || u.moved || classActionId(data, u, s) !== 'aim') return NO_PLANS;
  const targets = aimTargets(data, s, u, u.pos);
  if (!Object.keys(targets).length) return NO_PLANS;
  const spare = recruitable(c);
  const plain = new Set(Object.keys(availableActions(data, s, u, u.pos).find((o) => o.kind === 'attack')?.weapons ?? {}));
  const shots: ClassShot[] = [];
  for (const [target, weapons] of Object.entries(targets)) {
    if (spare.has(target)) continue;
    for (const weapon of weapons) {
      const prev = classPreview(data, s, u, u.pos, { kind: 'aim', target, weapon });
      if (prev?.kind !== 'aim') continue;
      shots.push({ action: { kind: 'aim', target, weapon }, target, forecast: prev.forecast, note: plain.has(target) ? 'better hit' : 'beyond range' });
    }
  }
  return classPlans(data, s, u, u.pos, shots, !!c.explain, scoreOver(style));
}

/**
 * `support` (tactician): `command` as a plan from a tile next to an ally that has acted, scored with the best attack the refreshed ally
 * would have (at least `simulation.player.commandMinScore`), so it competes with the tactician's own attack. It only fires once the
 * ally has acted, i.e. when the tactician is evaluated late in the activation order.
 */
function commandPlans(c: UnitCtx): readonly Plan[] {
  const { data, s, u, style } = c;
  if (!style.support || !u.pos) return NO_PLANS;
  const id = activeSkillIds(data, u, s).find((k) => data.skills[k]!.trigger === 'action' && data.skills[k]!.effect.refreshAction && skillUsable(data, u, k, s));
  if (!id) return NO_PLANS;
  const min = data.balance.simulation.player.commandMinScore;
  const acted = s.units.filter((o) => active(o) && o.pos && o.acted && o.team === u.team && o.uid !== u.uid);
  const worth = new Map<string, number>();
  const plans: Plan[] = [];
  const limit = dangerLimit(c);
  for (const to of c.dests) {
    if (!acted.some((o) => dist(o.pos!, to) === 1)) continue;
    // integration: the ally's attack score is large, so the danger discount of the plan list cannot hold back a unit that must not fall
    if (threat(c, to) > limit) continue;
    // a lord who walks up to command would wake the sleepers around the tile
    if (c.vip && wakesFoe(c, to)) continue;
    const opt = availableActions(data, s, u, to).find((o) => o.kind === 'command');
    for (const target of opt?.targets ?? []) {
      if (!worth.has(target)) worth.set(target, bestPlan(c, getUnit(s, target)));
      const score = worth.get(target)!;
      if (score >= min) plans.push({ to, action: { kind: 'command', target }, score, note: `ally score ${Math.round(score)}` });
    }
  }
  return plans;
}

/** Hook 2, called for every unit when the attack plans are built: extra plans that join the normal list and compete on score (`aim`, `command`). */
export function supportPlans(c: UnitCtx): readonly Plan[] {
  if (!c.style.aim && !c.style.support) return NO_PLANS;
  const aim = aimShots(c);
  const cmd = commandPlans(c);
  return aim.length || cmd.length ? [...aim, ...cmd] : NO_PLANS;
}

// ---------------------------------------------------------------------------------------------------------------------------------
// Hook 3: closing the move
// ---------------------------------------------------------------------------------------------------------------------------------

/** `rally` (captain): instead of a plain wait, when enough unacted allies stand around the end tile and a fight is near them. */
function rally(c: UnitCtx, to: Pos): Command | null {
  const { data, s, u } = c;
  const id = activeSkillIds(data, u, s).find((k) => data.skills[k]!.trigger === 'action' && data.skills[k]!.area && skillUsable(data, u, k, s));
  if (!id) return null;
  const radius = skillRadius(data, u, id, s);
  const near = s.units.filter((o) => active(o) && o.pos && !o.acted && o.team === u.team && o.uid !== u.uid && dist(o.pos, to) <= radius);
  if (near.length < data.balance.simulation.player.rallyMinAllies) return null;
  // a fight is near: one of them is under threat or has something to hit
  const imminent = near.some((o) => threat(c, o.pos!) > 0) || near.some((o) => bestPlan(c, o) > 0);
  if (!imminent || !availableActions(data, s, u, to).some((o) => o.kind === 'rally')) return null;
  c.explain?.({ unit: u.uid, kind: 'rally', to, note: `allies ${near.length}` });
  return { type: 'act', unit: u.uid, to, action: { kind: 'rally' } };
}

/** `cheer` (minstrel): the ally (two for a bard) with the best attack to come, +1 move and +hit for it. */
function cheer(c: UnitCtx, to: Pos): Command | null {
  const { data, s, u } = c;
  const opt = availableActions(data, s, u, to).find((o) => o.kind === 'cheer');
  if (!opt?.targets?.length) return null;
  const ranked = opt.targets
    .map((uid) => ({ uid, score: bestPlan(c, getUnit(s, uid)) }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score || (a.uid < b.uid ? -1 : 1));
  if (!ranked.length) return null;
  const n = cheerReach(data, s, u).targets;
  const first = ranked[0]!;
  const second = n >= 2 ? ranked[1] : undefined;
  c.explain?.({ unit: u.uid, kind: 'cheer', target: first.uid, to, note: `score ${Math.round(first.score)}${second ? `, second ${second.uid}` : ''}` });
  return { type: 'act', unit: u.uid, to, action: second ? { kind: 'cheer', target: first.uid, second: second.uid } : { kind: 'cheer', target: first.uid } };
}

/** Hook 3, called at the end of the movement fallback, after the unit chose the tile `to` and no trap was laid: a support action there instead of `wait`. `null` = plain `wait`. */
export function supportAtEnd(c: UnitCtx, to: Pos): Command | null {
  if (!c.style.support) return null;
  return rally(c, to) ?? cheer(c, to);
}

