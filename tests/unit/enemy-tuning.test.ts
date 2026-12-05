/** The calibration scalar of a mission (map `enemyTuning`): stat percent and level offset per difficulty, shown on 1-1. */
import { beforeAll, describe, expect, it } from 'vitest';
import { loadContentFromDisk } from '../../src/content/node';
import { atBattleLevel, enemyStatPercentOf } from '../../src/core/campaign/position';
import type { GameData } from '../../src/core';

let data: GameData;
beforeAll(() => {
  data = loadContentFromDisk().data;
});

const settings = (difficulty: 'easy' | 'normal' | 'hard') => ({ difficulty }) as never;

describe('map enemyTuning', () => {
  it('adds the map percent to the difficulty percent and the level offset to enemy levels only', () => {
    const m12Normal = data.maps.m1_2_erlbach!.enemyTuning?.normal?.statPercent;
    const map = data.maps.m1_1_steckbriefe!;
    map.enemyTuning = { normal: { levelOffset: 1, statPercent: 8 } };
    const base = data.balance.difficulty.normal.enemyStatPercent;
    const s = { settings: settings('normal'), mapId: 'm1_1_steckbriefe', act: 1 } as never;
    expect(enemyStatPercentOf(data, s)).toBe(base + 8);
    expect(enemyStatPercentOf(data, { ...(s as object), mapId: 'm1_2_erlbach' } as never)).toBe(base + (m12Normal ?? 0));
    const foe = map.units.find((u) => u.id === 'h1')!;
    const bonus = data.balance.difficulty.normal.enemyLevelBonus?.[0] ?? 0;
    expect(atBattleLevel(data, foe, s).level).toBe((foe.level ?? 1) + bonus + 1);
    expect(atBattleLevel(data, { ...foe, team: 'player' }, s).level).toBe(foe.level);
  });
});

describe('m1_1 calibration (2026-12-05)', () => {
  it('softens normal and hard slightly, keeps easy, and hard stays above normal in count and strength', () => {
    const fresh = loadContentFromDisk().data;
    const map = fresh.maps.m1_1_steckbriefe!;
    const t = map.enemyTuning!;
    expect(t.easy).toMatchObject({ levelOffset: 0, statPercent: 0 });
    expect(t.normal!.statPercent).toBeLessThanOrEqual(0);
    expect(t.hard!.statPercent).toBeLessThanOrEqual(0);
    const stat = (d: 'easy' | 'normal' | 'hard') => fresh.balance.difficulty[d].enemyStatPercent + (t[d]?.statPercent ?? 0);
    expect(stat('easy')).toBeLessThan(stat('normal'));
    expect(stat('normal')).toBeLessThan(stat('hard'));
    const count = (d: string) => map.units.filter((u) => u.team === 'enemy' && (!u.difficulty || u.difficulty.includes(d as never))).length;
    expect(count('easy')).toBeLessThan(count('normal'));
    expect(count('normal')).toBeLessThan(count('hard'));
  });
});
