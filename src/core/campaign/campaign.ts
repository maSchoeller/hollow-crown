import type { Stats, WeaponType } from '../defs';
import { resolvedMap } from '../battle/difficultyMap';
import type { GameData } from '../gameData';
import type { Reward, SideObjectiveDef } from '../mapDefs';
import type { Effect, TavernDef } from '../storyDefs';
import type { GameEvent } from '../events';
import { newItem, recordFromChar, autoEquip, genericStats } from '../battle/create';
import { hauntAnchorGone } from '../battle/hauntMap';
import { sideObjectiveDone, sideSubject } from '../battle/objectives';
import { rollAffixes } from '../loot';
import { nextInt, pick, roll1, seedRng } from '../rng';
import { deathless } from '../rules/effects';
import { allItems, itemDef, maxCharges, stackKeys } from '../rules/items';
import { expPercent, grantSp, levelCap } from '../rules/progression';
import type { AvatarSettings, BattleSettings, BattleState, BattleUnit, CampaignState, ItemInstance, ReserveGain, UnitRecord } from '../state';
import { clone } from '../util';
import { conditionContext, evalConditions } from './conditions';
import { availableNodes, enterNextAct, noteRoles, storyCount } from './graph';
import { actCampaign, actOf, campaignOfAct, findNode } from './acts';
import { nodeLevel, positionNow, raiseOnJoin } from './position';
import { availableSupportTalks, goodTraitChance, griefMissions, tavernOfferCount, traitsOfKind } from './camp';
import { applyLieutenantOutcome, bountyMaterialId, lieutenantState, payBounties } from './lieutenants';
import { hauntGold, hauntHalved } from './haunts';
import { trainReserve } from './training';
import { merchantLevel } from './aid';
import { parseHauntMapId } from '../battle/hauntMap';
import { emptyHistory } from './history';

export const SAVE_VERSION = 1;

export function newCampaign(data: GameData, seed: number, settings: BattleSettings, avatar: AvatarSettings): CampaignState {
  const c: CampaignState = {
    version: SAVE_VERSION,
    act: 1,
    actTitleSeen: 1,
    seed,
    rng: seedRng(seed ^ 0x5eed),
    settings: clone(settings),
    avatar: clone(avatar),
    roster: [],
    fallen: [],
    heritageGiven: [],
    reserveLast: [],
    emberShop: { sold: 0, lastSoldAtStory: null },
    convoy: [],
    gold: campaignOfAct(data, 1).startGold,
    materials: {},
    flags: {},
    left: [],
    stance: { warm: 0, sober: 0, defiant: 0 },
    chronicle: [],
    choices: {},
    decisions: [],
    scenesSeen: [],
    backupReminded: [],
    priceMods: [],
    villageAid: null,
    completed: [],
    quests: [],
    rolesSeen: [],
    supports: {},
    nextUid: 1,
    offers: [],
    home: { kind: campaignOfAct(data, 1).home, rooms: {} },
    tavern: [],
    tavernWish: null,
    day: { last: null, pending: [] },
    haunts: [],
    hauntLast: {},
    hauntsSinceStory: 0,
    history: emptyHistory('start'),
  };
  for (const def of Object.values(data.chars)) {
    if (def.joins !== 'prologue') continue;
    c.roster.push(recordFromChar(data, def, c, avatar));
  }
  noteRoles(data, c);
  for (const ref of campaignOfAct(data, 1).startConvoy) c.convoy.push(newItem(c, ref, data));
  for (const key of Object.keys(data.supports)) c.supports[key] = { points: 0, rank: null };
  return c;
}

/** Fills fields a saved campaign may lack (architecture §8.7: new persisted fields get a default on load). */
export function normalizeCampaign(data: GameData, c: CampaignState): CampaignState {
  const old = c as unknown as {
    flags: unknown;
    left?: string[];
    stance?: CampaignState['stance'];
    chronicle?: string[];
    scenesSeen?: string[];
    backupReminded?: number[];
    priceMods?: CampaignState['priceMods'];
    quests?: string[];
    rolesSeen?: string[];
    available?: string[];
    choices?: Record<string, string>;
    decisions?: CampaignState['decisions'];
  };
  // story 4.3: the graph replaces the stored list of available nodes
  const { available: _available, ...rest } = old as unknown as CampaignState & { available?: string[] };
  const out: CampaignState = {
    ...rest,
    // story 11.1: saves from before the acts are in act 1 (the move on is caught up below)
    act: c.act ?? 1,
    // story 11.3: the title card of act 1 is never shown (the prologue opens it); older saves have seen none since
    actTitleSeen: (c as Partial<CampaignState>).actTitleSeen ?? 1,
    // format 2 as the PoC wrote it kept a list of flag names
    flags: Array.isArray(old.flags) ? Object.fromEntries((old.flags as string[]).map((f) => [f, true as const])) : c.flags,
    left: old.left ?? [],
    stance: old.stance ?? { warm: 0, sober: 0, defiant: 0 },
    chronicle: old.chronicle ?? [],
    scenesSeen: old.scenesSeen ?? [],
    backupReminded: old.backupReminded ?? [],
    priceMods: old.priceMods ?? [],
    villageAid: (c as Partial<CampaignState>).villageAid ?? null,
    home: c.home ?? { kind: 'camp', rooms: {} },
    // keys stack into one bag entry (key ring, decision 2026-10-27); older saves held one entry per key
    // story 10.2: promotion gain and second pro path, absent in saves from before the academy
    // story 10.7: lessons of the memorial hall, absent in saves from before them
    // story 10.10: the gear template of the convoy of level 2, absent in saves from before it
    // story 10.12: the traits of a mercenary, absent in saves from before the tavern gave them
    roster: c.roster.map((u) => ({ ...u, bag: stackKeys(data, u.bag), promotionGain: u.promotionGain ?? {}, secondPath: u.secondPath ?? null, heritage: u.heritage ?? null, gearTemplate: u.gearTemplate ?? null, traits: u.traits ?? [] })),
    heritageGiven: (c as Partial<CampaignState>).heritageGiven ?? [],
    // story 10.8: the reserve of the last mission, absent in saves from before the training ground
    reserveLast: (c as Partial<CampaignState>).reserveLast ?? [],
    // story 10.9: the merchant's ember sparks, absent in saves from before them
    emberShop: (c as Partial<CampaignState>).emberShop ?? { sold: 0, lastSoldAtStory: null },
    tavern: (c.tavern ?? []).map((u) => ({ ...u, bag: stackKeys(data, u.bag), traits: u.traits ?? [] })),
    // story 10.11: the wished-for role of the tavern of level 3, absent in saves from before it
    tavernWish: (c as Partial<CampaignState>).tavernWish ?? null,
    // §6.2b: the play history, absent in saves from before format 4 (the migration marks it, a checkpoint may still lack it)
    history: c.history ?? emptyHistory('migrated'),
    // pairs of content added since the save (a later act) start empty
    supports: { ...Object.fromEntries(Object.keys(data.supports).map((k) => [k, { points: 0, rank: null }])), ...c.supports },
    quests: old.quests ?? [],
    choices: old.choices ?? {},
    decisions: old.decisions ?? [],
    rolesSeen: [...(old.rolesSeen ?? [])],
    day: c.day ?? { last: null, pending: [] },
    // story 5.5
    // a haunt whose anchor is gone lapses (prologue, 1-6 and 1-7 got noHaunts on 2026-11-06)
    haunts: (c.haunts ?? []).filter((h) => !hauntAnchorGone(data, h.map, h.variant)),
    hauntLast: Object.fromEntries(Object.entries(c.hauntLast ?? {}).filter(([map]) => !data.maps[map]?.noHaunts)),
    hauntsSinceStory: c.hauntsSinceStory ?? 0,
    // story 3.3: lieutenants of older saves hold only `met`
    ...(c.lieutenants ? { lieutenants: Object.fromEntries(Object.entries(c.lieutenants).map(([id]) => [id, lieutenantState(c, id)])) } : {}),
  };
  noteRoles(data, out);
  // a save that finished an act's finale while the next act was not in the build ("coming soon") moves on now (story 11.1)
  enterNextAct(data, out);
  return out;
}

/** Old class id → its replacement, from `legacyIds` in classes.yaml. */
function legacyClassIds(data: GameData): Map<string, string> {
  const out = new Map<string, string>();
  for (const cls of Object.values(data.classes)) for (const old of cls.legacyIds ?? []) out.set(old, cls.id);
  return out;
}

function renameClasses<T extends { classId: string }>(units: T[], map: Map<string, string>): T[] {
  return units.map((u) => (map.has(u.classId) ? { ...u, classId: map.get(u.classId)! } : u));
}

/** Saves written before story 2.2 name the old weapon classes (`mercenary` …); they map onto the roles that replaced them. */
export function renameLegacyClasses(data: GameData, c: CampaignState): CampaignState {
  const map = legacyClassIds(data);
  return { ...c, roster: renameClasses(c.roster, map), tavern: renameClasses(c.tavern, map) };
}

/**
 * Same for a saved battle's start state. The command log refers to units by id, but the new classes differ in skills and
 * movement (fighter → vanguard, …), so an old log may no longer replay: `restore` (app/state/flow.ts) then reports the
 * rejected command as a fault and the player lands on the fault screen instead of a half-restored battle.
 */
export function renameLegacyBattleClasses(data: GameData, s: BattleState): BattleState {
  return { ...s, units: renameClasses(s.units, legacyClassIds(data)) };
}

export interface UnitResult {
  id: string;
  nameKey: string;
  name?: string;
  levelBefore: number;
  levelAfter: number;
  exp: number;
  /** stands at the act's level cap after the mission (further EP were forfeited) */
  capped?: boolean;
  mastered: string[];
  portrait?: string;
  classId?: string;
}

/** A company member who died in the mission; drives the farewell card (story 6.7). */
export interface FallenResult {
  id: string;
  nameKey: string;
  name?: string;
  portrait?: string;
  classId?: string;
  /** hired in the tavern: short farewell without last line and grief */
  mercenary?: boolean;
  /** surviving support partners who now grieve, with the missions the penalty lasts */
  grief?: Array<{ id: string; missions: number }>;
}

/** Bounty for a lieutenant driven off in a mission, and the grudge it leaves (Epic 3 fills this; empty until then). */
export interface BountyResult {
  id: string;
  nameKey: string;
  name?: string;
  portrait?: string;
  /** paid in gold; not part of `BattleResult.gold` (loot and bounty are shown apart) */
  gold: number;
  /** grudge level after this mission */
  grudge: number;
  /** material of the act paid with it (not part of `BattleResult.materials`) */
  material?: { id: string; count: number };
  /** his signature item, when it fell (already in the convoy; not part of `BattleResult.items`) */
  signature?: ItemInstance;
}

export interface BattleResult {
  outcome: 'victory' | 'defeat';
  nodeId: string;
  turns: number;
  side: Array<{ id: string; type: SideObjectiveDef['type']; done: boolean; reward: Reward; turns?: number; nameKey?: string; weaponType?: WeaponType }>;
  gold: number;
  materials: Record<string, number>;
  items: ItemInstance[];
  units: UnitResult[];
  fallen: FallenResult[];
  /** lieutenants driven off (bounty + new grudge); empty while there are none */
  bounty: BountyResult[];
  scars: Array<{ id: string; scar: string }>;
  recruited: string[];
  supportsReady: string[];
  /** items handed to company members by the node (campaign.yaml `grants`) */
  granted: Array<{ id: string; item: ItemInstance }>;
  /** effects of the node's own reward that were applied (campaign.yaml `effects`, e.g. `setHome`); absent when there were none */
  effects?: Effect[];
  /** EP the training ground gave the reserve (story 10.8), in company order; empty without an open training ground */
  reserve: ReserveGain[];
  /** set when the battle was a haunt (story 5.6): gold and bounty were halved, units above the expected level earned fewer EP */
  haunt?: { id: string; variant: string; halved: boolean; catchUp: boolean };
}

function refill(data: GameData, villageAid: number | null, items: ItemInstance[], act: number): void {
  for (const i of items) {
    const d = itemDef(data, i);
    if (d.refillAfterMission && d.charges) i.charges = maxCharges(data, villageAid, d, act);
  }
}

function toRecord(u: BattleUnit): UnitRecord {
  const rec: UnitRecord = {
    id: u.id,
    charId: u.charId,
    name: u.name,
    nameKey: u.nameKey,
    classId: u.classId,
    level: u.level,
    exp: u.exp,
    stats: clone(u.stats),
    growth: clone(u.growth),
    gained: clone(u.gained),
    expected: clone(u.expected),
    affinity: u.affinity,
    personalSkill: u.personalSkill,
    flags: [...u.flags],
    equip: clone(u.equip),
    bag: clone(u.bag),
    scars: [...u.scars],
    mastered: [...u.mastered],
    loadout: [...u.loadout],
    sp: clone(u.sp),
    portrait: u.portrait,
    sprite: u.sprite,
    grief: u.grief,
    promotionGain: clone(u.promotionGain ?? {}),
    secondPath: u.secondPath ?? null,
    heritage: u.heritage ? { ...u.heritage } : null,
    gearTemplate: u.gearTemplate ? clone(u.gearTemplate) : null,
    traits: [...(u.traits ?? [])],
  };
  return rec;
}

/**
 * Applies a finished battle to the campaign (concept/07 §6 Ergebnis). Victory commits everything;
 * a defeat leaves the campaign as it was before the battle.
 */
export function finishBattle(data: GameData, c0: CampaignState, s: BattleState): { campaign: CampaignState; result: BattleResult } {
  const node = findNode(data, s.nodeId)!;
  const map = resolvedMap(data, s);
  const haunt = s.hauntId ? c0.haunts.find((h) => h.id === s.hauntId) : undefined;
  const result: BattleResult = {
    outcome: s.outcome === 'victory' ? 'victory' : 'defeat',
    nodeId: s.nodeId,
    turns: s.turn,
    side: [],
    gold: 0,
    materials: {},
    items: [],
    units: [],
    fallen: [],
    bounty: [],
    scars: [],
    recruited: [],
    supportsReady: [],
    granted: [],
    reserve: [],
  };
  if (result.outcome === 'defeat') return { campaign: c0, result };
  const c = clone(c0);
  const rng = clone(s.rng);
  const events: GameEvent[] = [];
  c.convoy = clone(s.convoy);
  c.nextUid = s.nextUid;
  const scarIds = actCampaign(data, c0).scars.map((x) => x.id);
  // an escorted NPC joins like any third-party character, unless the goal says `join: false` (story 4.8)
  const victory = map.objectives.victory; // `join` belongs to an escort, which has no second phase (story 11.8)
  const stays = victory.type === 'escort' && victory.join === false ? victory.unit : undefined;
  // a guest (story 11.10) stays behind; talked over in the battle he is of team `player` by then
  const playerUnits = s.units.filter((u) => u.team === 'player' || (u.team === 'other' && !u.generic && !u.guest && u.gone !== 'dead' && u.id !== stays));
  for (const u of playerUnits) {
    const before = c0.roster.find((r) => r.id === u.id);
    const isNew = !before;
    if (isNew && (u.generic || !data.chars[u.id])) continue;
    // downed at the end of the mission: dies, except on `noDeath` maps (tutorial) where it returns like a casualty
    const spared = deathless(data, s, u);
    const dies = u.gone === 'dead' || (u.downed && !u.gone && !spared);
    if (dies) {
      c.roster = c.roster.filter((r) => r.id !== u.id);
      const mercenary = !u.charId;
      c.fallen.push({ id: u.id, nameKey: u.nameKey, name: u.name, node: s.nodeId, classId: u.classId, portrait: u.portrait, ...(mercenary ? { mercenary: true as const } : {}) });
      result.fallen.push({ id: u.id, nameKey: u.nameKey, name: u.name, portrait: u.portrait, classId: u.classId, mercenary });
      c.convoy.push(...allItems(u));
      continue;
    }
    if (u.gone === 'rescued' && s.settings.deathMode === 'standard' && !map.noDeath) {
      const free = scarIds.filter((x) => !u.scars.includes(x));
      if (free.length) {
        const scar = pick(rng, free);
        u.scars.push(scar);
        result.scars.push({ id: u.id, scar });
      }
    }
    if (u.pos || u.gone === 'rescued' || u.gone === 'escaped' || u.gone === 'retreated') {
      grantSp(data, u, data.balance.skills.spPerMissionEnd, events);
    }
    refill(data, c.villageAid, allItems(u), actOf(c));
    if (u.grief && u.grief > 0) u.grief -= 1;
    const rec = toRecord(u);
    if (u.team === 'other') {
      // NPC allies with a story character join after the mission (e.g. Liora), exactly once: a replay finds her in the roster already
      if (!isNew) continue;
      const def = data.chars[u.id]!;
      const fresh = recordFromChar(data, def, c);
      raiseOnJoin(data, def, fresh, s.positionLevel);
      fresh.equip = rec.equip;
      fresh.bag = rec.bag;
      c.roster.push(fresh);
      result.recruited.push(u.id);
      continue;
    }
    if (isNew) {
      c.roster.push(rec);
      result.recruited.push(u.id);
    } else {
      c.roster = c.roster.map((r) => (r.id === u.id ? rec : r));
    }
    result.units.push({
      id: u.id,
      nameKey: u.nameKey,
      name: u.name,
      levelBefore: before?.level ?? u.levelAtExpStart ?? u.level,
      levelAfter: u.level,
      exp: u.battleExp ?? 0,
      capped: u.level >= levelCap(data, s.act) && levelCap(data, s.act) < data.balance.levels.max,
      portrait: u.portrait,
      classId: u.classId,
      mastered: events.filter((e) => e.t === 'mastered' && e.unit === u.uid).map((e) => (e as { skill: string }).skill),
    });
  }
  // training ground (story 10.8): the reserve learns along, with the battle RNG after the deployed figures
  result.reserve = trainReserve(data, c, s, result.units, rng);
  c.reserveLast = clone(result.reserve);
  // grief: every surviving fixed support partner of a fallen companion from support rank C (GDD: −10 hit; a healer of
  // level 3 shortens new grief to 2 missions, story 10.11)
  for (const f of result.fallen) {
    if (f.mercenary) continue;
    f.grief = [];
    for (const { key, pair: [a, b] } of Object.values(data.supports)) {
      const partner = a === f.id ? b : b === f.id ? a : null;
      const rec = partner ? c.roster.find((r) => r.id === partner) : undefined;
      if (!rec) continue;
      if (!(s.supports[key] ?? c.supports[key])?.rank) continue;
      rec.grief = Math.max(rec.grief ?? 0, griefMissions(data, c));
      f.grief.push({ id: rec.id, missions: rec.grief });
    }
  }
  // lieutenants: met, encounters, and the grudge of those driven off (story 3.3)
  const lieutenantOutcomes = applyLieutenantOutcome(data, c, s);
  // side objectives
  for (const o of map.objectives.side) {
    const done = sideObjectiveDone(data, s, o);
    result.side.push({ id: o.id, type: o.type, done, reward: o.reward, turns: o.turns, ...sideSubject(map, o) });
    if (!done) continue;
    if (o.reward.gold) s.goldGained += o.reward.gold;
    for (const [id, n] of Object.entries(o.reward.material ?? {})) s.materialsGained[id] = (s.materialsGained[id] ?? 0) + n;
    if (o.reward.item) {
      const inst = newItem(c, o.reward.item, data);
      c.convoy.push(inst);
      result.items.push(inst);
    }
  }
  for (const g of s.hauntId ? [] : (node.grants ?? [])) {
    const rec = c.roster.find((r) => r.id === g.unit);
    const inst = newItem(c, g.item, data);
    if (rec) c.convoy.push(...autoEquip(data, rec, [inst]));
    else c.convoy.push(inst);
    result.granted.push({ id: g.unit, item: inst });
  }
  // a haunt pays a share of the story maps' gold, halved from the `halveFromNth`-th since the last story mission (story 5.6)
  const halved = !!s.hauntId && hauntHalved(data, c0);
  const base = s.hauntId ? (halved ? Math.round(hauntGold(data, actOf(c0)) / 2) : hauntGold(data, actOf(c0))) : map.goldReward;
  const gold = base + s.goldGained;
  c.gold += gold;
  result.gold = gold;
  for (const [id, n] of Object.entries(s.materialsGained)) c.materials[id] = (c.materials[id] ?? 0) + n;
  result.materials = { ...s.materialsGained };
  result.items.push(...s.itemsGained);
  // supports: keep only company pairs
  for (const key of Object.keys(c.supports)) {
    const st = s.supports[key];
    if (st) c.supports[key] = clone(st);
  }
  result.supportsReady = availableSupportTalks(data, c).map((x) => x.key);
  for (const f of s.flags) c.flags[f] ??= true;
  if (!s.hauntId && !c.completed.includes(s.nodeId)) c.completed.push(s.nodeId);
  noteRoles(data, c);
  // bounty and signature drop of the lieutenants driven off: the last draws from the battle RNG (story 3.5)
  result.bounty = payBounties(data, c, s, lieutenantOutcomes, rng, halved ? 50 : 100);
  if (s.hauntId) {
    // the haunt's own share of the act's material, then its consequences: it is gone, the variant is noted, the count goes up
    const cfg = data.balance.haunt;
    const mat = haunt ? bountyMaterialId(data, haunt.lt) : undefined;
    const count = cfg.material.min + nextInt(rng, cfg.material.max - cfg.material.min + 1);
    if (mat && count > 0) {
      c.materials[mat] = (c.materials[mat] ?? 0) + count;
      result.materials[mat] = (result.materials[mat] ?? 0) + count;
    }
    c.haunts = c.haunts.filter((h) => h.id !== s.hauntId);
    const where = parseHauntMapId(s.mapId);
    if (where) c.hauntLast[where.map] = where.variant;
    c.hauntsSinceStory += 1;
    result.haunt = {
      id: s.hauntId,
      variant: where?.variant ?? '',
      halved,
      catchUp: s.units.some((u) => u.team === 'player' && (u.battleExp ?? 0) > 0 && expPercent(data, s, u) < cfg.expPct),
    };
  } else {
    c.hauntsSinceStory = 0;
  }
  c.rng = rng;
  if (!s.hauntId) {
    refreshOffers(data, c, currentTier(data, c));
    refreshTavern(data, c);
  }
  // dead units' gear in the convoy gets refilled as well
  refill(data, c.villageAid, c.convoy, actOf(c));
  return { campaign: c, result };
}

/** One mercenary offer of the kind `kind`, near the expected level of the next mission (drawn from `c.rng`). */
function makeOffer(data: GameData, c: CampaignState, kind: TavernDef['classes'][number], expected: number): UnitRecord {
  const tav = data.balance.economy.tavern;
  const level = Math.max(1, expected - nextInt(c.rng, tav.levelSpread + 1));
  const cls = data.classes[kind.class]!;
  // two offers (or an offer and a hired mercenary) never share a name while the list has names left
  const taken = new Set([...c.tavern, ...c.roster].map((u) => u.nameKey));
  const freeNames = tav.names.filter((n) => !taken.has(n));
  const zero = { hp: 0, str: 0, mag: 0, skl: 0, spd: 0, lck: 0, def: 0, res: 0 };
  const rec: UnitRecord = {
    id: `merc${c.nextUid++}`,
    nameKey: pick(c.rng, freeNames.length ? freeNames : tav.names),
    classId: kind.class,
    level,
    exp: 0,
    stats: genericStats(data, kind.class, level, 0),
    growth: clone(cls.growth),
    gained: { ...zero },
    expected: { ...zero },
    flags: [],
    equip: {},
    bag: [],
    scars: [],
    mastered: [],
    loadout: [],
    sp: {},
    promotionGain: {},
    secondPath: null,
    heritage: null,
    traits: rollTraits(data, c),
  };
  autoEquip(data, rec, kind.items.map((id) => newItem(c, id, data)));
  return rec;
}

/**
 * The traits of one offer (story 10.12): `economy.tavern.traitCount` many, each place with `goodTraitChance` of the
 * tavern's level from the good traits and otherwise from the bad ones, never the same trait twice. Draws from `c.rng`
 * in a fixed order (count, then per place kind and trait), so a replay gets the same mercenaries.
 */
function rollTraits(data: GameData, c: CampaignState): string[] {
  const [min, max] = data.balance.economy.tavern.traitCount;
  const chance = goodTraitChance(data, c);
  const n = min + nextInt(c.rng, Math.max(0, max - min) + 1);
  const out: string[] = [];
  for (let i = 0; i < n; i++) {
    const good = roll1(c.rng, chance);
    const free = traitsOfKind(data, good ? 'good' : 'bad').filter((id) => !out.includes(id));
    if (!free.length) continue;
    out.push(pick(c.rng, free));
  }
  return out;
}

/**
 * Tavern offers of a chapter (story 6.4): `tavernOfferCount` mercenaries (by tavern level, story 10.1) near the level of the
 * next mission. A wished-for role (tavern level 3, story 10.11) is sure to be among them: if none was drawn, an offer of that
 * role replaces the first one. The wish is used up by this round either way.
 */
export function refreshTavern(data: GameData, c: CampaignState): void {
  const tav = data.balance.economy.tavern;
  const ctx = conditionContext(data, c);
  const classes = tav.classes.filter((k) => evalConditions(ctx, k.requires));
  const next = availableNodes(data, c).find((n) => n.kind === 'story') ?? availableNodes(data, c)[0];
  const expected = next ? nodeLevel(data, c, next) : Math.max(1, ...c.roster.map((u) => u.level));
  const wish = c.tavernWish;
  c.tavernWish = null;
  c.tavern = [];
  if (!classes.length) return;
  for (let i = 0, n = tavernOfferCount(data, c); i < n; i++) c.tavern.push(makeOffer(data, c, pick(c.rng, classes), expected));
  const roleOf = (classId: string): string | undefined => data.classes[classId]?.role;
  if (!wish || !c.tavern.length || c.tavern.some((u) => roleOf(u.classId) === wish)) return;
  const wanted = classes.filter((k) => roleOf(k.class) === wish);
  if (!wanted.length) return;
  // the replaced offer goes first, so the rule "no name twice" still sees the offers that stay
  c.tavern.shift();
  c.tavern.unshift(makeOffer(data, c, pick(c.rng, wanted), expected));
}

/** Merchant special offers: 1–2 affixed items per chapter (concept/07 §1). */
export function refreshOffers(data: GameData, c: CampaignState, tier: number): void {
  const stock = merchantStock(data, tier, actOf(c), merchantLevel(data, c)).filter((id) => {
    const d = data.items[id]!;
    return ['weapon', 'armor', 'shield', 'accessory', 'tome'].includes(d.kind);
  });
  c.offers = [];
  if (!stock.length) return;
  const n = 1 + nextInt(c.rng, 2);
  for (let i = 0; i < n; i++) {
    const id = pick(c.rng, stock);
    const inst = newItem(c, id, data);
    inst.affixes = rollAffixes(data, c.rng, id, 'rare');
    c.offers.push(inst);
  }
}

/**
 * Items of the merchant up to `tier`, from the merchant of act `act` (story 11.1: each act has its own tiers); a list with
 * `roomLevel` only once the merchant has that level (`level`, story 10.9, default 1).
 */
export function merchantStock(data: GameData, tier: number, act = 1, level = 1): string[] {
  const out = new Set<string>();
  for (const s of campaignOfAct(data, act).merchant) if (s.tier <= tier && (s.roomLevel ?? 1) <= level) for (const id of s.items) out.add(id);
  return [...out];
}

/** What the merchant of the running campaign sells now: its act, its tier and its level (story 10.9). */
export const shopStock = (data: GameData, c: CampaignState): string[] => merchantStock(data, currentTier(data, c), actOf(c), merchantLevel(data, c));

/**
 * The shop tier: the highest `merchantTier` of the finished nodes of the running act, or a tier whose `storyCount` of finished story
 * missions is reached (each act starts its merchant anew, story 11.1).
 */
export function currentTier(data: GameData, c: CampaignState): number {
  let t = 0;
  const camp = actCampaign(data, c);
  for (const id of c.completed) {
    const n = camp.nodes.find((x) => x.id === id);
    if (n) t = Math.max(t, n.merchantTier);
  }
  const done = storyCount(data, c);
  for (const m of camp.merchant) if (m.storyCount !== undefined && done >= m.storyCount) t = Math.max(t, m.tier);
  return t;
}

export function addToRoster(data: GameData, c: CampaignState, charId: string): void {
  const def = data.chars[charId];
  if (!def || c.roster.some((r) => r.id === charId)) return;
  const rec = recordFromChar(data, def, c, c.avatar);
  // story 11.2: a companion of an act with a position level joins one below the position of the act now
  raiseOnJoin(data, def, rec, positionNow(data, c));
  c.roster.push(rec);
}

export function statTotal(s: Stats): number {
  return s.hp + s.str + s.mag + s.skl + s.spd + s.lck + s.def + s.res;
}

export { autoEquip };
