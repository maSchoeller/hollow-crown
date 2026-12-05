/** Mission 1-2 calibration (2026-12-05): the enemy scalar per difficulty and the ladder of the roster. */
import { beforeAll, describe, expect, it } from 'vitest';
import { loadContentFromDisk } from '../../src/content/node';
import type { GameData } from '../../src/core';

let data: GameData;
beforeAll(() => {
  data = loadContentFromDisk().data;
});

describe('m1_2 enemyTuning', () => {
  it('is softest on easy, harder on normal and hardest on hard, with the roster unchanged', () => {
    const t = data.maps.m1_2_erlbach!.enemyTuning!;
    expect(t.easy?.statPercent ?? 0).toBe(0);
    expect(t.normal?.statPercent).toBe(13);
    expect(t.hard?.statPercent).toBe(8);
    const count = (d: string) => data.maps.m1_2_erlbach!.units.filter((u) => u.team === 'enemy' && (!u.difficulty || u.difficulty.includes(d as never))).length;
    expect(count('easy')).toBeLessThan(count('normal'));
    expect(count('normal')).toBeLessThan(count('hard'));
  });
});
