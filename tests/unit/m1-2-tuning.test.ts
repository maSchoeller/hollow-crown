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
    expect(t.hard?.statPercent).toBe(10);
    const count = (d: string) => data.maps.m1_2_erlbach!.units.filter((u) => u.team === 'enemy' && (!u.difficulty || u.difficulty.includes(d as never))).length;
    expect(count('easy')).toBeLessThan(count('normal'));
    expect(count('normal')).toBeLessThan(count('hard'));
  });

  it('builds hard by structure (2026-12-05): staggered stragglers, one guarding archer, southern waves, more foes than twice the squad', () => {
    const m = data.maps.m1_2_erlbach!;
    const on = (u: { difficulty?: string[] }, d: string) => !u.difficulty || u.difficulty.includes(d);
    const units = (d: string) => m.units.filter((u) => u.team === 'enemy' && on(u, d));
    const waves = (d: string) => (m.reinforcements ?? []).flatMap((w) => w.units.filter((u) => on(u, d)));
    const total = (d: string) => units(d).length + waves(d).length;
    // at least about twice the deployed player units (6 + Mira), hard has at least as many as normal
    expect(total('hard')).toBeGreaterThanOrEqual(2 * 7);
    expect(total('hard')).toBeGreaterThanOrEqual(total('normal'));
    // at most two roaming archers per difficulty; the others hold a post
    for (const d of ['easy', 'normal', 'hard']) {
      const roaming = [...units(d), ...waves(d)].filter((u) => u.class === 'marksman' && u.ai?.profile !== 'guard' && u.ai?.profile !== 'hold');
      expect(roaming.length).toBeLessThanOrEqual(2);
    }
    // the hard-only stragglers wake one after the other, not all in the last rounds
    const wake = ['h1', 'h2', 'h3'].map((id) => m.units.find((u) => u.id === id)!.ai?.wakeTurn);
    expect(wake).toEqual([2, 3, 3]);
    // round 2b: hard holds the elder two rounds longer than normal
    expect(m.objectiveTuning?.hard?.victoryTurns).toBe(10);
    expect(m.objectives.victory).toMatchObject({ type: 'defend', turns: 8 });
    // no regular hard-only foe above the expected level + 1; hard-only waves arrive in the south, never on the northern bank
    for (const u of [...m.units.filter((u) => u.difficulty?.length === 1 && u.difficulty[0] === 'hard'), ...(m.reinforcements ?? []).flatMap((w) => w.units.filter((u) => u.difficulty?.length === 1 && u.difficulty[0] === 'hard'))]) {
      if (u.id !== 'hask') expect(u.level).toBeLessThanOrEqual(4);
    }
    // review 2026-12-05: shared waves stand on easy/normal only and hard gets a copy one round later on the same tile (arrival like normal)
    const sharedTiles = new Set((m.reinforcements ?? []).flatMap((w) => w.units.filter((u) => !(u.difficulty?.length === 1 && u.difficulty[0] === 'hard'))).map((u) => u.at.join()));
    for (const w of m.reinforcements ?? []) {
      for (const u of w.units.filter((u) => u.difficulty?.length === 1 && u.difficulty[0] === 'hard')) expect(u.at[1] >= 20 || sharedTiles.has(u.at.join()), String(u.at)).toBe(true);
    }
    expect(m.enemyTuning!.hard!.statPercent).toBeLessThanOrEqual(10);
    expect(m.enemyTuning!.hard!.levelOffset ?? 0).toBe(0);
  });
});
