import type { Difficulty } from '../defs';
import type { GameData } from '../gameData';
import type { DefeatDef, MapDef, MapUnitDef, ObjectiveDef, SideObjectiveDef } from '../mapDefs';
import type { BattleState, BattleUnit } from '../state';
import { maxHp } from '../rules/stats';

/** The objectives of a map as one difficulty plays them. */
export interface ResolvedObjectives {
  victory: ObjectiveDef;
  defeat: DefeatDef[];
  side: SideObjectiveDef[];
}

/**
 * The map's objectives for `difficulty` (Architektur §5.3b, 2026-12-05): `objectiveTuning.<difficulty>` replaces the round count of a
 * `defend`/`survive`/`treasure` goal (`victoryTurns`) and sets the round limit (`deadline`, a `turn_limit` defeat) and the round count of named `turn_limit` side objectives (`sideTurns`). Without an entry
 * for the difficulty, the map's own objectives come back unchanged (same object). A pure function of map and difficulty.
 */
export function objectivesOf(map: MapDef, difficulty: Difficulty): ResolvedObjectives {
  const t = map.objectiveTuning?.[difficulty];
  if (!t) return map.objectives;
  let victory = map.objectives.victory;
  if (t.victoryTurns !== undefined && (victory.type === 'defend' || victory.type === 'survive' || victory.type === 'treasure')) {
    victory = { ...victory, turns: t.victoryTurns };
  }
  let defeat = map.objectives.defeat;
  if (t.deadline !== undefined) {
    const limit: DefeatDef = { type: 'turn_limit', turns: t.deadline };
    defeat = defeat.some((d) => d.type === 'turn_limit') ? defeat.map((d) => (d.type === 'turn_limit' ? limit : d)) : [...defeat, limit];
  }
  let side = map.objectives.side;
  const st = t.sideTurns;
  if (st) side = side.map((o) => (o.type === 'turn_limit' && st[o.id] !== undefined ? { ...o, turns: st[o.id] } : o));
  return { ...map.objectives, victory, defeat, side };
}

/** The id of the unit whose loss loses the battle through the goal (`defend`, `escort`), the target `targetHpPercent` weakens. */
export function protectedUnitIds(map: MapDef): string[] {
  const v = map.objectives.victory;
  const ids = v.type === 'defend' || v.type === 'escort' ? [v.unit] : [];
  return [...ids, ...map.objectives.defeat.flatMap((d) => (d.type === 'unit_dies' ? [d.unit] : []))];
}

/** `targetHpPercent` of the map for `difficulty` applied to unit `def`: 100 for every unit but the protected one, and without tuning. */
export function targetHpPercentOf(map: MapDef | undefined, difficulty: Difficulty, def: Pick<MapUnitDef, 'id' | 'team'>): number {
  const p = map?.objectiveTuning?.[difficulty]?.targetHpPercent;
  if (p === undefined || def.team === 'enemy' || !def.id) return 100;
  return protectedUnitIds(map!).includes(def.id) ? p : 100;
}

/**
 * The map as `difficulty` plays it: the resolved objectives, and waves tagged for other difficulties emptied (not removed, the indices
 * in `reinforcementsDone` stay valid) and triggers tagged for other difficulties removed (they are keyed by id). A map without `objectiveTuning` for the difficulty and without tags is returned as is.
 */
export function mapForDifficulty(map: MapDef, difficulty: Difficulty): MapDef {
  const waveOut = (r: MapDef['reinforcements'][number]) => !!r.difficulty && !r.difficulty.includes(difficulty);
  const trigOut = (t: MapDef['triggers'][number]) => !!t.difficulty && !t.difficulty.includes(difficulty);
  const tagged = map.reinforcements.some(waveOut) || map.triggers.some(trigOut);
  const objectives = objectivesOf(map, difficulty);
  if (!tagged && objectives === map.objectives) return map;
  return {
    ...map,
    objectives,
    reinforcements: map.reinforcements.map((r) => (waveOut(r) ? { ...r, units: [], announce: false } : r)),
    // triggers are keyed by id, not index: a tagged-out one is dropped so it cannot mark its id fired for a same-id twin
    triggers: map.triggers.filter((t) => !trigOut(t)),
  };
}

/** The battle's map for its difficulty (`mapForDifficulty`); the one place the rules read objectives, waves and triggers from. */
export function resolvedMap(data: GameData, s: Pick<BattleState, 'mapId' | 'settings'>): MapDef {
  return mapForDifficulty(data.maps[s.mapId]!, s.settings.difficulty);
}

/** Weakens a freshly built protected unit to the map's `targetHpPercent` for the battle's difficulty (its maximum HP, it starts at full). Mutates `u`. */
export function applyTargetHp(data: GameData, s: Pick<BattleState, 'mapId' | 'settings'>, def: Pick<MapUnitDef, 'id' | 'team'>, u: BattleUnit): void {
  const pct = targetHpPercentOf(s.mapId ? data.maps[s.mapId] : undefined, s.settings.difficulty, def);
  if (pct === 100) return;
  u.stats.hp = Math.max(1, Math.round((u.stats.hp * pct) / 100));
  u.hp = maxHp(data, u);
}
