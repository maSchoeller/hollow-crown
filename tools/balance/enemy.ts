/**
 * Balancing lab: the enemy side of a mission on one difficulty, read from the real battle set-up (`beginBattle`): level bonus,
 * stat percent, difficulty tags and lieutenants are all applied by the game's own code. Reinforcement waves and trigger spawns are
 * played onto a copy of the start state with `spawnUnits`, as the game does.
 */
import { beginBattle, clone, onDifficulty, spawnUnits, type BattleUnit, type DeathMode, type Difficulty, type GameData, type GameEvent } from '../../src/core';
import { mapForDifficulty } from '../../src/core/battle/difficultyMap';
import { campaignAt } from '../simMap';
import { unitFigures } from '../../src/lab/balancePower';
import type { CellEnemy, EnemyUnitSummary } from '../../src/lab/balanceTypes';

const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);

function summary(data: GameData, u: BattleUnit): EnemyUnitSummary {
  return { id: u.id, classId: u.classId, level: u.level, power: unitFigures(data, u).power, ...(u.boss ? { boss: true } : {}), ...(u.lieutenant ? { lieutenant: u.lieutenant } : {}) };
}

/** The enemy of `nodeId` against a fresh roster (see `CellEnemy.note`). */
export function enemySummary(data: GameData, nodeId: string, difficulty: Difficulty, death: DeathMode = 'standard', seed = 1): CellEnemy {
  const c = campaignAt(data, seed, nodeId, difficulty, death);
  const start = beginBattle(data, c, nodeId, c.roster.map((u) => u.id)).state;
  const map = mapForDifficulty(data.maps[start.mapId]!, difficulty);
  const units = start.units.filter((u) => u.team === 'enemy').map((u) => summary(data, u));

  const later: Array<{ turn?: number; source: 'reinforcement' | 'trigger'; defs: typeof map.units }> = [
    ...map.reinforcements.map((r) => ({ turn: r.turn, source: 'reinforcement' as const, defs: r.units })),
    ...map.triggers.flatMap((t) => t.then.flatMap((a) => (a.action === 'spawn' ? [{ source: 'trigger' as const, defs: a.units }] : []))),
  ];
  const waves: CellEnemy['reinforcements']['waves'] = [];
  const reinf: EnemyUnitSummary[] = [];
  for (const w of later) {
    const s = clone(start);
    const before = new Set(s.units.map((u) => u.uid));
    const events: GameEvent[] = [];
    spawnUnits(data, s, onDifficulty(w.defs, difficulty), w.source === 'reinforcement', events);
    const spawned = s.units.filter((u) => !before.has(u.uid) && u.team === 'enemy');
    waves.push({ ...(w.turn !== undefined ? { turn: w.turn } : {}), count: spawned.length, source: w.source });
    reinf.push(...spawned.map((u) => summary(data, u)));
  }

  const tags: Record<string, number> = {};
  const tag = (d: { difficulty?: Difficulty[]; team: string }) => {
    if (d.team !== 'enemy') return;
    const k = d.difficulty ? [...d.difficulty].sort().join('+') : 'all';
    tags[k] = (tags[k] ?? 0) + 1;
  };
  for (const d of map.units) tag(d);
  for (const w of later) for (const d of w.defs) tag(d);

  return {
    count: units.length,
    levelAvg: mean(units.map((u) => u.level)),
    power: units.reduce((a, u) => a + u.power, 0),
    reinforcements: { count: reinf.length, levelAvg: mean(reinf.map((u) => u.level)), power: reinf.reduce((a, u) => a + u.power, 0), waves },
    byDifficultyTag: tags,
    units,
    note: 'made against a fresh roster: lieutenants scale with the company, see army.levelAvg for the real one',
  };
}
