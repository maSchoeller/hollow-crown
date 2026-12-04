/**
 * Balancing lab: army sources. `buildSynthetic` turns the roster of a node (everyone who joined before it) into the army a cell asks for:
 * levelled with the game's own level-up dice, promoted, geared, and changed by `ArmyPatch` operations. Every id is checked against the
 * content, every failure is an `ArmyError` naming the operation. Deterministic: the dice come from the campaign's seeded RNG.
 */
import {
  addToBag,
  bagIsFull,
  canEquip,
  classSkillIds,
  effectiveLevel,
  findNode,
  itemCategory,
  itemDef,
  levelCap,
  levelUp,
  loadoutSlots,
  newItem,
  nodeAct,
  nodeLevel,
  otherProPath,
  pairKey,
  promote,
  promotionTargets,
  runeFits,
  runeSlotCount,
  scarDef,
  slotsOf,
  type CampaignState,
  type EquipSlot,
  type GameData,
  type ItemInstance,
  type UnitRecord,
} from '../../src/core';
import { unitFigures } from '../../src/lab/balancePower';
import type { ArmyPatch, ArmySource, CellArmy, PatchSlot, UnitSelector, UnitSummary } from '../../src/lab/balanceTypes';

export class ArmyError extends Error {}

type Synthetic = Extract<ArmySource, { kind: 'synthetic' }>;

const fail = (op: string, msg: string): never => {
  throw new ArmyError(`army patch ${op}: ${msg}`);
};

/** Roster units a selector names (roster order kept; top/bottom by effective level, ties in roster order). */
export function selectUnits(data: GameData, c: CampaignState, sel: UnitSelector | undefined, op: string): UnitRecord[] {
  if (sel === undefined || sel === 'all') return [...c.roster];
  if (Array.isArray(sel))
    return sel.map((id) => c.roster.find((u) => u.id === id) ?? fail(op, `unit "${id}" is not in the company at this node (${c.roster.map((u) => u.id).join(', ')})`));
  if ('class' in sel) {
    if (!data.classes[sel.class]) fail(op, `unknown class "${sel.class}"`);
    return c.roster.filter((u) => u.classId === sel.class);
  }
  const ranked = c.roster.map((u, i) => ({ u, i, l: effectiveLevel(data, u) })).sort((a, b) => ('top' in sel ? b.l - a.l : a.l - b.l) || a.i - b.i);
  return ranked.slice(0, 'top' in sel ? sel.top : sel.bottom).map((x) => x.u);
}

const levelMax = (data: GameData) => data.balance.levels.max;
const maxUpgrade = (data: GameData) => Math.max(0, ...data.balance.economy.upgradeCost.map((x) => x.level));

/** Raises a unit to `level` with the game's level-up (never lowers). */
export function raiseTo(data: GameData, c: CampaignState, u: UnitRecord, level: number): void {
  while (u.level < level) levelUp(data, u, c.rng);
}

const itemIn = (u: UnitRecord, slot: PatchSlot, op: string): ItemInstance => u.equip[slot] ?? fail(op, `${u.id} has nothing in ${slot}`);

function checkItemExtras(data: GameData, inst: ItemInstance, op: string): void {
  const d = itemDef(data, inst);
  for (const a of inst.affixes) {
    const def = data.affixes[a];
    if (!def) fail(op, `unknown affix "${a}"`);
    else if (!def.appliesTo.includes(itemCategory(d) as never)) fail(op, `affix "${a}" does not apply to ${d.id}`);
  }
  const n = runeSlotCount(data, inst);
  if (inst.runes.filter(Boolean).length > n) fail(op, `${d.id} has ${n} rune slot(s)`);
  for (const r of inst.runes) {
    if (!r) continue;
    const rd = data.runes[r];
    if (!rd) fail(op, `unknown rune "${r}"`);
    else if (!runeFits(data, d, rd)) fail(op, `rune "${r}" does not fit ${d.id}`);
  }
  if (inst.upgrade > maxUpgrade(data)) fail(op, `upgrade ${inst.upgrade} is above the maximum ${maxUpgrade(data)}`);
  if (inst.upgrade > 0 && !['weapon', 'armor', 'shield'].includes(itemCategory(d) ?? '')) fail(op, `${d.id} cannot be forged`);
}

export interface PatchResult {
  /** deploy order to hand to `beginBattle`; undefined = roster order */
  deploy?: string[];
}

/** Applies the patches in order to `c` (mutates). Returns the deploy plan of the last `deploy` operation. */
export function applyPatches(data: GameData, c: CampaignState, patches: ArmyPatch[]): PatchResult {
  const result: PatchResult = {};
  for (const p of patches) {
    const op = p.op;
    switch (p.op) {
      case 'level':
        if (p.level > levelMax(data)) fail(op, `level ${p.level} is above levels.max ${levelMax(data)}`);
        for (const u of selectUnits(data, c, p.units, op)) raiseTo(data, c, u, p.level);
        break;
      case 'promote':
        for (const u of selectUnits(data, c, p.units, op)) {
          const targets = promotionTargets(data, u.classId);
          if (!targets.length) {
            if (Array.isArray(p.units)) fail(op, `${u.id} (${u.classId}) has no promotion path`);
            continue;
          }
          const to = p.path === 'a' ? targets[0]! : p.path === 'b' ? targets[targets.length - 1]! : p.path;
          if (!targets.includes(to)) fail(op, `${u.id}: ${to} is no promotion target of ${u.classId} (${targets.join(', ')})`);
          promote(data, u, to);
        }
        break;
      case 'secondPath':
        for (const u of selectUnits(data, c, p.units, op)) {
          if (data.classes[u.classId]?.tier !== 'pro') {
            if (Array.isArray(p.units)) fail(op, `${u.id} is not promoted`);
            continue;
          }
          if (otherProPath(data, u.classId) !== p.classId) fail(op, `${p.classId} is not the other path of ${u.classId} (${otherProPath(data, u.classId) ?? 'none'})`);
          u.secondPath = p.classId;
        }
        break;
      case 'equip': {
        const d = data.items[p.item] ?? fail(op, `unknown item "${p.item}"`);
        for (const u of selectUnits(data, c, p.units, op)) {
          const inst = newItem(c, { def: p.item, upgrade: p.upgrade, affixes: p.affixes, runes: p.runes?.filter((r): r is string => !!r) }, data);
          if (p.runes) inst.runes = [...p.runes];
          const slot: EquipSlot = (p.slot as EquipSlot | undefined) ?? slotsOf(data, inst)[0] ?? fail(op, `${d.id} has no equipment slot`);
          if (slot === 'mainHand' && d.twoHanded) delete u.equip.offHand;
          const err = canEquip(data, u, inst, slot, classSkillIds(data, u));
          if (err) fail(op, `${u.id} cannot hold ${d.id} in ${slot}: ${err}`);
          checkItemExtras(data, inst, op);
          u.equip[slot] = inst;
        }
        break;
      }
      case 'upgrade':
        if (p.level > maxUpgrade(data)) fail(op, `level ${p.level} is above the forge maximum ${maxUpgrade(data)}`);
        for (const u of selectUnits(data, c, p.units, op)) {
          const inst = itemIn(u, p.slot, op);
          inst.upgrade = p.level;
          checkItemExtras(data, inst, op);
        }
        break;
      case 'rune':
        for (const u of selectUnits(data, c, p.units, op)) {
          const inst = itemIn(u, p.slot, op);
          inst.runes = [...p.runes];
          checkItemExtras(data, inst, op);
        }
        break;
      case 'affix':
        for (const u of selectUnits(data, c, p.units, op)) {
          const inst = itemIn(u, p.slot, op);
          inst.affixes = [...p.affixes];
          checkItemExtras(data, inst, op);
        }
        break;
      case 'skill': {
        if (!data.skills[p.skill]) fail(op, `unknown skill "${p.skill}"`);
        const as = p.as ?? 'both';
        for (const u of selectUnits(data, c, p.units, op)) {
          if (as !== 'loadout' && !u.mastered.includes(p.skill)) u.mastered.push(p.skill);
          if (as !== 'mastered' && !u.loadout.includes(p.skill)) {
            if (u.loadout.length >= loadoutSlots(data, u)) fail(op, `${u.id}: the loadout is full (${loadoutSlots(data, u)} slots)`);
            u.loadout.push(p.skill);
          }
        }
        break;
      }
      case 'trait':
        for (const t of p.traits) if (!data.traits[t]) fail(op, `unknown trait "${t}"`);
        for (const u of selectUnits(data, c, p.units, op)) u.traits = [...new Set([...(u.traits ?? []), ...p.traits])];
        break;
      case 'heritage':
        if (data.skills[p.skill]?.source !== 'heritage') fail(op, `"${p.skill}" is no heritage skill`);
        for (const u of selectUnits(data, c, p.units, op)) u.heritage = { skill: p.skill, from: 'lab' };
        break;
      case 'support': {
        const key = c.supports[p.pair] ? p.pair : Object.keys(c.supports).find((k) => k === p.pair.replace('_', '|') || k === pairKey(...(p.pair.split(/[|_]/) as [string, string])));
        if (!key) fail(op, `no support pair "${p.pair}" (${Object.keys(c.supports).join(', ')})`);
        else c.supports[key] = { points: data.balance.supports.thresholds[p.rank], rank: p.rank };
        break;
      }
      case 'room': {
        const room = data.rooms[p.room] ?? fail(op, `unknown room "${p.room}"`);
        if (p.level > 1 + room.levels.length) fail(op, `${room.id} goes up to level ${1 + room.levels.length}`);
        c.home.rooms[p.room] = p.level;
        break;
      }
      case 'sparks':
        if (!data.items.ember_spark) fail(op, 'no ember_spark item');
        for (let i = 0; i < p.count; i++) c.convoy.push(newItem(c, 'ember_spark', data));
        break;
      case 'consumable': {
        const d = data.items[p.item] ?? fail(op, `unknown item "${p.item}"`);
        for (let i = 0; i < (p.count ?? 1); i++) {
          if (p.units === undefined) c.convoy.push(newItem(c, p.item, data));
          else
            for (const u of selectUnits(data, c, p.units, op)) {
              const inst = newItem(c, p.item, data);
              if (bagIsFull(data, u.bag, inst)) fail(op, `${u.id}: the bag is full, cannot take ${d.id}`);
              addToBag(data, u.bag, inst);
            }
        }
        break;
      }
      case 'gold':
        c.gold = p.amount;
        break;
      case 'material':
        if (data.items[p.id]?.kind !== 'material') fail(op, `"${p.id}" is no material`);
        c.materials[p.id] = p.count;
        break;
      case 'scar':
        if (!scarDef(data, p.scar)) fail(op, `unknown scar "${p.scar}"`);
        for (const u of selectUnits(data, c, p.units, op)) if (!u.scars.includes(p.scar)) u.scars.push(p.scar);
        break;
      case 'grudge': {
        if (!data.lieutenants?.[p.lieutenant]) fail(op, `unknown lieutenant "${p.lieutenant}" (${Object.keys(data.lieutenants ?? {}).join(', ')})`);
        const prev = c.lieutenants?.[p.lieutenant];
        c.lieutenants = { ...(c.lieutenants ?? {}), [p.lieutenant]: { met: true, encounters: prev?.encounters ?? 1, routs: prev?.routs ?? 0, signatureDropped: prev?.signatureDropped ?? false, ...(prev?.target ? { target: prev.target } : {}), grudge: p.grudge } };
        break;
      }
      case 'deploy': {
        const ids = c.roster.map((u) => u.id);
        for (const id of p.units ?? []) if (!ids.includes(id)) fail(op, `unit "${id}" is not in the company (${ids.join(', ')})`);
        const ranked = c.roster
          .map((u, i) => ({ id: u.id, i, l: effectiveLevel(data, u) }))
          .sort((a, b) => (p.strategy === 'strongest' ? b.l - a.l : p.strategy === 'weakest' ? a.l - b.l : 0) || a.i - b.i)
          .map((x) => x.id);
        const order = [...(p.units ?? []), ...ranked.filter((id) => !(p.units ?? []).includes(id))];
        result.deploy = p.max ? order.slice(0, p.max) : order;
        break;
      }
    }
  }
  return result;
}

/** Level of a synthetic spec at a node: the number, or the node's expected level plus offset (at least 1). */
export function syntheticLevel(data: GameData, c: CampaignState, nodeId: string, spec: Synthetic): number {
  if (typeof spec.level === 'number') return spec.level;
  const node = findNode(data, nodeId);
  if (!node) throw new ArmyError(`no campaign node "${nodeId}"`);
  return Math.max(1, nodeLevel(data, c, node) + spec.level.expectedOffset);
}

/**
 * The synthetic army on `c` (a `campaignAt` company: everyone who joined before the node): level → promotion → gear tiers → patches.
 * Returns the deploy order when a `deploy` patch asked for one.
 */
export function buildSynthetic(data: GameData, c: CampaignState, nodeId: string, spec: Synthetic): PatchResult {
  const requested = syntheticLevel(data, c, nodeId, spec);
  // the game never lets a unit past the act's cap (act 1: 10): a bigger army is clamped, the cell gets `level:aboveCap` (see `syntheticFlags`)
  const level = Math.min(requested, levelCap(data, nodeAct(data, nodeId) ?? 1));
  if (level > levelMax(data)) throw new ArmyError(`synthetic level ${level} is above levels.max ${levelMax(data)}`);
  for (const u of c.roster) raiseTo(data, c, u, level);
  if (spec.promote)
    for (const u of c.roster) {
      const paths = promotionTargets(data, u.classId);
      if (u.level >= data.balance.levels.promoteFrom && paths.length) promote(data, u, paths[spec.promote === 'b' ? paths.length - 1 : 0]!);
    }
  const tiers = spec.gear;
  if (tiers) {
    const max = maxUpgrade(data);
    for (const [k, v] of Object.entries(tiers))
      if ((v ?? 0) > max) throw new ArmyError(`gear.${k} ${v} is above the forge maximum ${max}`);
    for (const u of c.roster)
      for (const [slot, inst] of Object.entries(u.equip) as Array<[EquipSlot, ItemInstance | undefined]>) {
        if (!inst) continue;
        const cat = itemCategory(itemDef(data, inst));
        if (slot === 'mainHand' && cat === 'weapon' && tiers.weaponUpgrade !== undefined) inst.upgrade = tiers.weaponUpgrade;
        if ((cat === 'armor' || cat === 'shield') && tiers.armorUpgrade !== undefined) inst.upgrade = tiers.armorUpgrade;
      }
  }
  return applyPatches(data, c, spec.patch ?? []);
}

/**
 * Verdict flags of a synthetic army: `level:aboveCap` when the requested level is above the act's level cap (the army is clamped to
 * it), `level:belowUnit` when a unit of the company is already above the requested level (levelling only goes up, so it stays).
 */
export function syntheticFlags(data: GameData, c: CampaignState, nodeId: string, spec: Synthetic): string[] {
  const requested = syntheticLevel(data, c, nodeId, spec);
  const flags: string[] = [];
  if (requested > levelCap(data, nodeAct(data, nodeId) ?? 1)) flags.push('level:aboveCap');
  if (c.roster.some((u) => u.level > requested)) flags.push('level:belowUnit');
  return flags;
}

/** Per-unit summaries of a company; `deployed` lists the unit ids that go into the battle. */
export function unitSummaries(data: GameData, units: UnitRecord[], deployed: Set<string>): UnitSummary[] {
  return units.map((u) => {
    const main = u.equip.mainHand;
    const f = unitFigures(data, u);
    return {
      id: u.id,
      classId: u.classId,
      level: u.level,
      effectiveLevel: effectiveLevel(data, u),
      maxHp: f.maxHp,
      power: f.power,
      ...(main ? { mainHand: { def: main.def, upgrade: main.upgrade } } : {}),
      deployed: deployed.has(u.id),
    };
  });
}

export function emptyArmy(): CellArmy {
  return { levelAvg: 0, expectedLevel: 0, powerAvg: 0, deployedAvg: 0, units: [] };
}
