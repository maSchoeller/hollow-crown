/** Balancing lab: the simple power figure of a unit, used for the army and the enemy summaries (same formula on both sides). */
import { computeStats, type BattleUnit, type GameData, type UnitRecord } from '../core';

/** maxHp and `power` = maxHp + str + mag + skl + spd + lck + def + res of the effective stats (`computeStats`: class, level, gear, forge, runes, skills, scars). */
export function unitFigures(data: GameData, u: UnitRecord | BattleUnit): { maxHp: number; power: number } {
  const e = computeStats(data, u);
  const s = e.stats;
  return { maxHp: e.maxHp, power: e.maxHp + s.str + s.mag + s.skl + s.spd + s.lck + s.def + s.res };
}

export const unitPower = (data: GameData, u: UnitRecord | BattleUnit): number => unitFigures(data, u).power;
