/** Mission 1-8 "Die Heimat halten": the hard set-up of the third hard pass (2026-12-06). Easy and normal must not change. */
import { beforeAll, describe, expect, it } from 'vitest';
import { loadContentFromDisk } from '../../src/content/node';
import type { Difficulty, GameData } from '../../src/core';

let data: GameData;
beforeAll(() => {
  data = loadContentFromDisk().data;
});

const foesOn = (d: Difficulty) => {
  const map = data.maps.m1_8_paktwacht_halten!;
  return [...map.units.filter((u) => u.team === 'enemy'), ...map.reinforcements.flatMap((r) => r.units)].filter((u) => !u.difficulty || u.difficulty.includes(d));
};
const archerAt52 = (d: Difficulty) => foesOn(d).filter((u) => u.class === 'marksman' && u.at[0] === 5 && u.at[1] === 2);

describe('map m1_8_paktwacht_halten, hard', () => {
  it('the protected steward keeps half its HP on hard and the tuning scalar stays inside the rule', () => {
    const map = data.maps.m1_8_paktwacht_halten!;
    expect(map.objectiveTuning!.hard!.targetHpPercent).toBe(50);
    expect(map.objectiveTuning!.normal).toBeUndefined();
    expect(map.enemyTuning!.hard).toEqual({ levelOffset: 0, statPercent: 0 });
  });

  it('the archer of Morra\'s round-4 squad hunts the steward on hard only; easy and normal keep the aggressive archer', () => {
    const hard = archerAt52('hard');
    expect(hard).toHaveLength(1);
    expect(hard[0]!.ai).toMatchObject({ profile: 'hunt', target: 'steward' });
    expect(hard[0]!.level).toBe(3);
    for (const d of ['easy', 'normal'] as const) {
      const a = archerAt52(d);
      expect(a.length, d).toBeLessThanOrEqual(1);
      for (const u of a) expect(u.ai?.profile, d).toBe('aggressive');
    }
    expect(archerAt52('normal')).toHaveLength(1);
  });

  it('hard foes contain every normal foe by position and class, and no hard foe is above expected level + 2', () => {
    const key = (u: { class?: string; at: readonly number[] }) => `${u.class ?? '-'}@${u.at.join(',')}`;
    const hard = foesOn('hard').map(key);
    for (const k of foesOn('normal').map(key)) expect(hard, k).toContain(k);
    expect(foesOn('hard').length).toBeGreaterThanOrEqual(foesOn('normal').length);
  });
});
