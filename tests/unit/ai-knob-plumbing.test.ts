import { readFileSync } from 'node:fs';
import { parse } from 'yaml';
import { beforeAll, describe, expect, it } from 'vitest';
import { balanceSchema } from '../../src/content/schemaBalance';
import { loadContentFromDisk } from '../../src/content/node';
import { STANDARD_STYLE, type GameData } from '../../src/core';
import type { LabMeta } from '../../src/lab/balanceApi';
import { expandMatrix, parseExperiment } from '../../src/lab/balanceSpec';
import { ApiError, sanitizeInput } from '../../tools/balance/api';
import { snapshotFile, snapshotSpecOf } from '../../tools/balance/run';
import { contentMeta } from '../../tools/balance/meta';
import { simulateCampaign } from '../../tools/simCampaign';

let data: GameData;
let meta: LabMeta;

beforeAll(() => {
  data = loadContentFromDisk().data;
  meta = { ...contentMeta(), hashes: { content: 'c1', engine: 'e1' }, limits: { maxRuns: 100, maxCells: 50, maxBattles: 2000 } };
});

/** every knob of the contract: the two that inherit from the difficulty when left out, and the rest with defaults that change nothing */
const KNOBS = [...Object.keys(STANDARD_STYLE), 'finishDowned', 'dangerAware'].sort();

describe('style knobs: plumbing', () => {
  it('every profile of balance.yaml is complete after loading; the anchors and average-plain keep defaults that change nothing', () => {
    const profiles = data.balance.simulation.profiles;
    const off = { staves: false, staffHealBelow: 70, spells: false, aim: false, support: false, hitAndRun: false, items: false, allyHeal: false, focusFire: 0, dangerModel: 'count', terrain: 0, sideObjectives: false, guardWard: 0 };
    for (const id of ['standard', 'cautious', 'aggressive', 'collector', 'average-plain']) {
      expect(profiles[id]!.battle).toMatchObject(off);
      // inherit knobs stay out unless a profile sets them
      expect(profiles[id]!.battle.finishDowned).toBeUndefined();
      expect(profiles[id]!.battle.dangerAware).toBeUndefined();
    }
    // the redefined profiles (AI realism work, 2026-12-04)
    expect(profiles.average!.battle).toMatchObject({ staves: true, spells: true, aim: true, support: true, hitAndRun: true, items: true, allyHeal: true, sideObjectives: true, guardWard: 1.5, focusFire: 0.5, terrain: 0.5, dangerModel: 'damage', finishDowned: 'fallback', dangerAware: false });
    expect(profiles.optimizer!.battle).toMatchObject({ guardWard: 2, focusFire: 1, terrain: 1, dangerModel: 'damage', finishDowned: 'prefer', dangerAware: false });
    expect(profiles.novice!.battle).toMatchObject({ ...off, staves: true, allyHeal: true, mistakes: 0.2 });
    expect(data.balance.simulation.player).toMatchObject({ focusBonus: 30, focusFinishShare: 0.9, lethalDanger: 4, noDowns: { lowHp: 15 }, killWith: { bonus: 60, hold: 100 } });
  });

  it('the schema takes the new knobs, bounds them and stays strict about unknown ones', () => {
    const raw = parse(readFileSync('content/core/balance.yaml', 'utf8')) as { simulation: { profiles: Record<string, { battle?: Record<string, unknown> }>; player: Record<string, unknown> } };
    const withKnob = (k: string, v: unknown) => {
      const copy = structuredClone(raw);
      copy.simulation.profiles.cautious!.battle![k] = v;
      return balanceSchema.safeParse(copy);
    };
    const ok = withKnob('focusFire', 0.5);
    expect(ok.success && ok.data.simulation.profiles.cautious!.battle.focusFire).toBe(0.5);
    const fd = withKnob('finishDowned', 'prefer');
    expect(fd.success && fd.data.simulation.profiles.cautious!.battle.finishDowned).toBe('prefer');
    expect(withKnob('focusFire', 2).success).toBe(false);
    expect(withKnob('staffHealBelow', 101).success).toBe(false);
    expect(withKnob('dangerModel', 'loud').success).toBe(false);
    expect(withKnob('bogus', 1).success).toBe(false);
    // the global tuning block is strict as well
    const copy = structuredClone(raw);
    copy.simulation.player.bogus = 1;
    expect(balanceSchema.safeParse(copy).success).toBe(false);
  });

  it('the lab offers exactly the knobs of the contract (one place less to forget)', () => {
    expect(meta.styleKnobs.map((k) => k.key).sort()).toEqual(KNOBS);
    for (const k of meta.styleKnobs.filter((x) => x.type === 'choice')) expect(k.options?.length, k.key).toBeGreaterThan(1);
    expect(meta.styleKnobs.find((k) => k.key === 'finishDowned')).toMatchObject({ default: null, inherit: expect.any(String) });
    expect(meta.styleKnobs.find((k) => k.key === 'dangerModel')).toMatchObject({ default: 'count' });
    expect(meta.styleKnobs.find((k) => k.key === 'staves')).toMatchObject({ default: false });
  });

  it('a custom style may carry every knob; unknown or out-of-range choices are rejected, numbers clamped', () => {
    const all = { ...STANDARD_STYLE, finishDowned: 'fallback', dangerAware: false, focusFire: 0.5, dangerModel: 'damage' };
    const input = (style: object) => ({
      id: 'mine', title: 'Mine', seed: 1, runs: 5,
      matrix: { nodes: ['m1_1'], difficulties: ['normal'], players: [{ label: 'p', profile: 'average', style }], armies: [{ kind: 'campaign', profile: '$player' }] },
    });
    const ok = sanitizeInput(input(all), meta);
    expect(ok.matrix!.players[0]).toMatchObject({ style: { finishDowned: 'fallback', dangerAware: false, dangerModel: 'damage', focusFire: 0.5 } });
    expect(sanitizeInput(input({ focusFire: 9, terrain: -3 }), meta).matrix!.players[0]).toMatchObject({ style: { focusFire: 1, terrain: 0 } });
    expect(() => sanitizeInput(input({ finishDowned: 'always' }), meta)).toThrow(ApiError);
    expect(() => sanitizeInput(input({ dangerModel: 'loud' }), meta)).toThrow();
    expect(() => sanitizeInput(input({ dangerAware: 'yes' }), meta)).toThrow();
    expect(() => parseExperiment(input({ bogus: 1 }))).toThrow(/Unrecognized key/);
  });
});

describe('custom style reaches the campaign snapshot', () => {
  const cell = (style?: object) =>
    expandMatrix({ nodes: ['m1_4'], difficulties: ['normal'], players: [{ label: 'p', profile: 'average', ...(style ? { style } : {}) }], armies: [{ kind: 'campaign', profile: '$player' }] })[0]!;

  it('`$player` copies the style onto the campaign army, the snapshot spec carries it and the cache key covers it', () => {
    const plain = cell();
    const custom = cell({ healBelow: 70, staves: true });
    expect(plain.army).toEqual({ kind: 'campaign', profile: 'average' });
    expect(custom.army).toEqual({ kind: 'campaign', profile: 'average', style: { healBelow: 70, staves: true } });
    const a = snapshotSpecOf(data, plain)!;
    const b = snapshotSpecOf(data, custom)!;
    expect('style' in a.spec).toBe(false); // no style: the spec (and with it the cache key of every existing snapshot) is unchanged
    expect(b.spec.style).toEqual({ healBelow: 70, staves: true });
    expect(snapshotFile(a.spec, a.overrides, 'story', 1, 'c', 'e')).not.toBe(snapshotFile(b.spec, b.overrides, 'story', 1, 'c', 'e'));
    // the order of the fields does not matter
    const c = snapshotSpecOf(data, cell({ staves: true, healBelow: 70 }))!;
    expect(snapshotFile(c.spec, c.overrides, 'story', 1, 'c', 'e')).toBe(snapshotFile(b.spec, b.overrides, 'story', 1, 'c', 'e'));
  });

  it('the campaign sim plays the style: battles, haunts and all; without a profile it refuses', () => {
    const o = { runs: 1, seed: 1, difficulty: 'normal', deathMode: 'standard', maxMissions: 1 } as const;
    // whole mission twice, about 2 s each alone
    const plain = simulateCampaign(data, { ...o, profile: 'standard' });
    const sloppy = simulateCampaign(data, { ...o, profile: 'standard', battleStyle: { mistakes: 0.6 } });
    const again = simulateCampaign(data, { ...o, profile: 'standard' });
    expect(again.missions.map((m) => m.actions)).toEqual(plain.missions.map((m) => m.actions));
    expect(sloppy.missions.map((m) => m.actions)).not.toEqual(plain.missions.map((m) => m.actions));
    expect(() => simulateCampaign(data, { ...o, battleStyle: { mistakes: 0.6 } })).toThrow(/needs a profile/);
  }, 40_000);
});
