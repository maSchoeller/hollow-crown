/** Mission 1-3 encounter (2026-12-05): nested rosters, no hard-only elites, hard pressure on the shrine instead of a big scalar. */
import { beforeAll, describe, expect, it } from 'vitest';
import { loadContentFromDisk } from '../../src/content/node';
import type { GameData } from '../../src/core';

let data: GameData;
beforeAll(() => {
  data = loadContentFromDisk().data;
});

const DIFFS = ['easy', 'normal', 'hard'] as const;

describe('m1_3 encounter', () => {
  const map = () => data.maps.m1_3_silberbach!;
  const present = (d: (typeof DIFFS)[number]) => {
    const ok = (x: { difficulty?: readonly string[] }) => !x.difficulty || x.difficulty.includes(d);
    const start = map().units.filter((u) => u.team === 'enemy' && ok(u));
    const waves = (map().reinforcements ?? []).flatMap((w) => w.units.filter((u) => u.team === 'enemy' && ok(u)));
    return { start, waves, all: [...start, ...waves] };
  };

  it('keeps the scalar small on hard and the rosters nested and at least twice the squad', () => {
    const t = map().enemyTuning!;
    expect(t.hard?.levelOffset ?? 0).toBe(0);
    expect(t.hard!.statPercent!).toBeGreaterThanOrEqual(-10);
    expect(t.hard!.statPercent!).toBeLessThanOrEqual(10);
    const [e, n, h] = DIFFS.map((d) => present(d).all.length);
    expect(e!).toBeLessThan(n!);
    expect(n!).toBeLessThan(h!);
    expect(e!).toBeGreaterThanOrEqual(2 * 6);
  });

  it('has no hard-only elite and holds the hard-only archers at a post', () => {
    for (const u of present('hard').all) if (!u.lieutenant) expect(u.level ?? 1).toBeLessThanOrEqual(2);
    const hardOnly = map().units.filter((u) => u.team === 'enemy' && u.difficulty?.length === 1 && u.difficulty[0] === 'hard');
    for (const u of hardOnly.filter((x) => x.class === 'marksman')) expect(['hold', 'guard']).toContain(u.ai?.then ?? u.ai?.profile);
  });

  it('keeps the easy ambushers m5 and m9 as axe raiders, the lighter swordsmen are normal and hard only', () => {
    const easy = present('easy').start;
    for (const id of ['m5', 'm9']) {
      const u = easy.find((x) => x.id === id)!;
      expect(u.class).toBe('brigand');
      expect(u.items?.[0]?.def).toBe('iron_axe');
    }
    for (const d of ['normal', 'hard'] as const) expect(present(d).start.find((x) => x.id === 'm5')!.class).toBe('skirmisher');
  });

  it('puts the hard-only wave on the clearing in front of the shrine, not behind the squad', () => {
    const waves = (map().reinforcements ?? []).filter((w) => w.units.every((u) => u.difficulty?.length === 1 && u.difficulty[0] === 'hard'));
    expect(waves.length).toBeGreaterThan(0);
    // the southern hunters of hard come late (round 7), so they never meet the squad while it still scouts the flanks
    for (const w of waves) for (const u of w.units) if (w.turn < 7) expect(u.at![1]).toBeLessThanOrEqual(8);
    const south = (map().reinforcements ?? []).filter((w) => w.units.some((u) => u.at![1] > 8));
    for (const w of south) for (const u of w.units) if (u.difficulty?.includes('hard')) expect(w.turn >= 7 || u.difficulty.length > 1).toBe(true);
  });
});
