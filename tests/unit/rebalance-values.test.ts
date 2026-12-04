/** Product-owner decisions of 2026-12-04 (D2 normal finishes no downed companions, D3 stronger triangle, D4 faster first level-ups): the content values. */
import { beforeAll, describe, expect, it } from 'vitest';
import { loadContentFromDisk } from '../../src/content/node';
import type { GameData } from '../../src/core';

let data: GameData;
beforeAll(() => {
  data = loadContentFromDisk().data;
});

describe('decisions 2026-12-04 (values)', () => {
  it('D2: easy and normal never finish off downed units, hard prefers it', () => {
    expect(data.balance.difficulty.easy.aiFinishDowned).toBe('never');
    expect(data.balance.difficulty.normal.aiFinishDowned).toBe('never');
    expect(data.balance.difficulty.hard.aiFinishDowned).toBe('prefer');
  });

  it('D3: the weapon triangle is worth 2 damage and 20 hit', () => {
    expect(data.balance.triangle.damage).toBe(2);
    expect(data.balance.triangle.hit).toBe(20);
  });

  it('D4: the first four level steps need 70/80/90/100 EP, the rest of the curve is as before', () => {
    expect(data.balance.levelCurve.slice(0, 8)).toEqual([70, 80, 90, 100, 110, 120, 130, 140]);
    expect(data.balance.levelCurve).toHaveLength(25);
  });
});
