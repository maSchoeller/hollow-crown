import type { Pos } from '../defs';
import type { GameData } from '../gameData';
import type { MapDef } from '../mapDefs';
import { seedRng } from '../rng';
import type { BattleState, CampaignState, ObjectState } from '../state';
import { applyVillageAid } from '../rules/items';
import { clone, onDifficulty, pairKey, posKey } from '../util';
import { lockedMechanics, lockedRoles } from '../campaign/graph';
import { actOf, findNode, nodeAct } from '../campaign/acts';
import { applyTargetHp } from './difficultyMap';
import { atBattleLevel, enemyStatPercentOf, nodeLevel, positionOf, raiseMapChar } from '../campaign/position';
import { conditionContext, onConditions } from '../campaign/conditions';
import { isJoined, planLieutenants } from '../campaign/lieutenants';
import { relicStages } from '../campaign/relics';
import { battleUnitFromPlan, battleUnitFromRecord } from './create';
import { startBattle, type ApplyResult } from './apply';
import { parseLevels, parseTerrain } from './terrain';
import { deployRules, placementFor, type Deploy } from './deploy';

export { parseTerrain };

/**
 * The forced deploy of `map` that is in the company: a forced companion who fell or left is no longer forced (story 11.10, Ilka
 * in N4 and Jory in N6 only while they live). The one rule for the preparation, the default deploy and the battle.
 */
export function presentForced(map: Pick<MapDef, 'deploy'>, c: Pick<CampaignState, 'roster'>): string[] {
  return map.deploy.forced.filter((id) => c.roster.some((r) => r.id === id));
}

/** Units that must / can be deployed for a node. */
export function deployInfo(data: GameData, c: CampaignState, nodeId: string) {
  const node = findNode(data, nodeId)!;
  const map = data.maps[node.map]!;
  return { map, max: map.deploy.max, forced: presentForced(map, c) };
}

/**
 * Builds the battle state for a campaign node with the chosen units (concept/02 Vorbereitung): a list of ids on the default
 * fields, or a placement from the deploy screen (story 6.11). The battle RNG is derived from the campaign seed and the node so replays are reproducible.
 */
export function createBattle(data: GameData, c: CampaignState, nodeId: string, deployIds: Deploy): BattleState {
  const node = findNode(data, nodeId)!;
  const map = data.maps[node.map]!;
  const seed = (c.seed * 31 + c.completed.length * 7919 + node.id.length * 131) >>> 0;
  // every lieutenant of the map is scaled here, from the campaign, so those who arrive later are built the same (review R1);
  // one whose `requires` fails stays off the board and gets no plan either (story 11.10, Sable after E7)
  const lineUp = onConditions(conditionContext(data, c), map.units);
  // story 11.2: in an act with a position level the battle keeps P, so foes with `levelOffset` (also later ones) and companions stand on it
  const position = positionOf(data, nodeAct(data, node.id) ?? actOf(c)) ? nodeLevel(data, c, node) : undefined;
  // story 11.27: on a map with `lieutenantLevel: position` (act 2 finale) the lieutenants stand on P + their offset, not on the company
  const ltPosition = map.lieutenantLevel === 'position' ? position : undefined;
  const s = battleSkeleton(data, c, map, nodeId, seed, planLieutenants(data, c, { ...map, units: lineUp }, c.settings.difficulty, ltPosition));
  if (position !== undefined) s.positionLevel = position;
  deployPlayers(data, c, s, map, deployIds);
  placeMapUnits(data, c, s, map.units);
  finishSetup(data, s, map);
  return s;
}

/** The empty battle on `map`: terrain, objects, campaign settings and the plan of its lieutenants; no units yet. Shared by story nodes and haunts. */
export function battleSkeleton(data: GameData, c: CampaignState, map: MapDef, nodeId: string, seed: number, lieutenantPlan: BattleState['lieutenantPlan']): BattleState {
  const [w, h] = map.size;
  const objects: ObjectState[] = map.objects.map((o) => ({ id: o.id, type: o.type, at: [o.at[0], o.at[1]] as Pos, state: 'closed' }));
  const act = actOf(c);
  // story 11.9: awakened relics, from the campaign; left out while every relic sleeps, so older start states stay as they were
  const relics = relicStages(data, conditionContext(data, c));
  return {
    mapId: map.id,
    // act 1 leaves the field out, so the start states of act 1 stay as they were (story 11.1)
    ...(act > 1 ? { act } : {}),
    nodeId,
    turn: 1,
    phase: 'player',
    rng: seedRng(seed),
    width: w,
    height: h,
    terrain: parseTerrain(data, map.id),
    ...(map.levels?.length ? { levels: parseLevels(map) } : {}),
    timers: {},
    units: [],
    objects,
    loot: [],
    firedTriggers: [],
    reinforcementsDone: [],
    stats: { villagesVisited: [], chestsOpened: [], downs: 0, recruited: [] },
    outcome: null,
    settings: clone(c.settings),
    convoy: clone(c.convoy),
    goldGained: 0,
    materialsGained: {},
    itemsGained: [],
    supports: clone(c.supports),
    flags: Object.keys(c.flags),
    nextUid: c.nextUid,
    avatarName: c.avatar.name,
    locked: lockedMechanics(data, c),
    lockedRoles: lockedRoles(data, c),
    lieutenantPlan,
    ...(Object.keys(relics).length ? { relicStages: relics } : {}),
  };
}

/**
 * The company on the deploy slots of `map`: a list of ids goes on the default fields (forced units first, then the chosen ones, up
 * to the map's limit); a placement (story 6.11) puts every unit on its field, see `placementFor`.
 */
export function deployPlayers(data: GameData, c: CampaignState, s: BattleState, map: MapDef, deploy: Deploy): void {
  const known = (id: string) => c.roster.some((r) => r.id === id);
  // a forced unit who fell or left takes no place of the list (as before story 6.11)
  const d = deploy.some((x) => typeof x === 'string') ? (deploy as readonly string[]).filter((id) => !map.deploy.forced.includes(id)) : deploy;
  for (const { id, at } of placementFor(deployRules(map, presentForced(map, c)), d, known)) {
    const rec = c.roster.find((r) => r.id === id);
    if (!rec) continue;
    const unit = battleUnitFromRecord(data, rec, 'player', at);
    applyVillageAid(data, c.villageAid, unit.bag, actOf(c));
    s.units.push(unit);
  }
}

/**
 * The map's own units on the board at the campaign's difficulty and story (a recruited character and a lieutenant who joined stay off;
 * a unit with `requires` only appears when they hold, story 9.5).
 */
export function placeMapUnits(data: GameData, c: CampaignState, s: BattleState, defs: MapDef['units']): void {
  const pct = enemyStatPercentOf(data, s);
  onConditions(conditionContext(data, c), onDifficulty(defs, c.settings.difficulty)).forEach((def, i) => {
    if (def.char && c.roster.some((r) => r.id === def.char)) return; // already recruited
    if (def.lieutenant && isJoined(c, def.lieutenant)) return; // a lieutenant who joined the company stays off the board (story 3.7)
    const uid = def.id ?? def.char ?? `m${i}`;
    // a lieutenant is scaled to the company and its grudge (story 3.4); everything else is built as the map says
    const plan = def.lieutenant ? s.lieutenantPlan![def.lieutenant] : undefined;
    const unit = battleUnitFromPlan(data, atBattleLevel(data, def, s), s, def.team === 'enemy' ? pct : 0, uid, plan);
    raiseMapChar(data, unit, def.char, s.positionLevel);
    applyTargetHp(data, s, def, unit);
    s.units.push(unit);
  });
}

/** Support pairs the map starts with, and its burning tiles. */
export function finishSetup(data: GameData, s: BattleState, map: MapDef): void {
  const w = map.size[0];
  for (const p of map.pairs) {
    s.supports[pairKey(p.a, p.b)] = { points: data.balance.supports.thresholds[p.rank], rank: p.rank };
  }
  for (const eff of map.initialEffects) {
    for (const t of eff.tiles) {
      const idx = t[1] * w + t[0];
      s.timers[posKey(t)] = { kind: 'burning', turns: eff.turns, revertTo: s.terrain[idx]! };
      s.terrain[idx] = 'burning';
    }
  }
}

/** Creates the battle and plays the opening events. */
export function beginBattle(data: GameData, c: CampaignState, nodeId: string, deployIds: Deploy): ApplyResult {
  return startBattle(data, createBattle(data, c, nodeId, deployIds));
}

/** Swaps the deploy positions of two player units before the first move (preparation). */
export function swapDeploy(s: BattleState, a: string, b: string): BattleState {
  const st = clone(s);
  const ua = st.units.find((u) => u.uid === a);
  const ub = st.units.find((u) => u.uid === b);
  if (!ua?.pos || !ub?.pos) return s;
  const tmp = ua.pos;
  ua.pos = ub.pos;
  ub.pos = tmp;
  return st;
}
