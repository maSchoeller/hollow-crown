/** Mission 1-5 "Das Hungerlager" and decision E3 (story 9.6): line-up, children, the outro with Grosk. Levels and Varek's move: act1-side-maps.test.ts. */
import { beforeAll, describe, expect, it } from 'vitest';
import { loadContentFromDisk } from '../../src/content/node';
import { objectivesOf } from '../../src/core/battle/difficultyMap';
import { findNode } from '../../src/core/campaign/acts';
import { applyCampaign, conditionContext, consequenceLines, createBattle, evalCondition, newCampaign, resolveScene, type CampaignState, type Difficulty, type GameData } from '../../src/core';

let data: GameData;
const fresh = (difficulty: Difficulty = 'normal'): CampaignState => newCampaign(data, 7, { difficulty, deathMode: 'standard' }, { name: 'Rhen', pronoun: 'they', portrait: 'avatar_a', affinity: 'wind' });
const choose = (c: CampaignState, option: string) => applyCampaign(data, c, { type: 'choose', scene: 'scn.m1_5.outro', line: 'c01', option });
const withHaskGrudge = (n: number): CampaignState => {
  const c = fresh();
  c.lieutenants = { hask: { met: true, encounters: 1, grudge: n, routs: 0, signatureDropped: false } };
  return c;
};

beforeAll(() => {
  data = loadContentFromDisk().data;
});

describe('map m1_5_hungerlager', () => {
  // hard has sixteen more than normal (lance hunters on Rhen, one-round-later wave copies, two late waves, hard rounds 3 and 4)
  it('has 19 / 24 / 40 foes with the waves and Grosk', () => {
    const map = data.maps.m1_5_hungerlager!;
    expect(map.units.some((u) => u.id === 'grosk' && u.lieutenant === 'grosk')).toBe(true);
    for (const [d, n] of [['easy', 19], ['normal', 24], ['hard', 40]] as const) {
      const s = createBattle(data, fresh(d), 'm1_5', ['avatar', 'lucan']);
      const start = s.units.filter((u) => u.team === 'enemy').length;
      const waves = map.reinforcements.flatMap((r) => r.units).filter((u) => !u.difficulty || u.difficulty.includes(d)).length;
      expect(start + waves, d).toBe(n);
    }
  });

  it('keeps the field at 2x the company or more on every difficulty, archers few, tags nesting (calibration 2026-12-05)', () => {
    const map = data.maps.m1_5_hungerlager!;
    const foes = [...map.units.filter((u) => u.team === 'enemy'), ...map.reinforcements.flatMap((r) => r.units)];
    const on = (d: Difficulty) => foes.filter((u) => !u.difficulty || u.difficulty.includes(d));
    const counts = (['easy', 'normal', 'hard'] as const).map((d) => on(d).length);
    expect(counts[0]).toBeGreaterThanOrEqual(16);
    expect(counts[0]).toBeLessThanOrEqual(counts[1]!);
    expect(counts[1]).toBeLessThanOrEqual(counts[2]!);
    for (const d of ['easy', 'normal', 'hard'] as const) {
      // roaming archers (not on guard): at most two on easy and normal, none added on hard
      const roaming = on(d).filter((u) => u.class === 'marksman' && u.ai?.profile !== 'guard' && u.ai?.profile !== 'hold').length;
      expect(roaming, d).toBeLessThanOrEqual(2);
      // only a few elites: level above 2 besides Grosk (hard: the eight lance hunters on Rhen, at most the expected level + 2)
      expect(on(d).filter((u) => (u.level ?? 1) > 2 && u.id !== 'grosk').length, d).toBeLessThanOrEqual(d === 'hard' ? 8 : 2);
    }
  });

  it('builds hard from the normal bodies plus lance hunters at the expected level + 2 and wave copies that all hunt Rhen, with a longer hold (round 3, 2026-12-06)', () => {
    const map = data.maps.m1_5_hungerlager!;
    expect(map.enemyTuning!.hard).toEqual({ levelOffset: 0, statPercent: 8 });
    expect((map.enemyTuning!.hard!.statPercent ?? 0)).toBeGreaterThanOrEqual((map.enemyTuning!.normal!.statPercent ?? 0));
    const foes = [...map.units.filter((u) => u.team === 'enemy'), ...map.reinforcements.flatMap((r) => r.units)];
    const hardOnly = foes.filter((u) => u.difficulty?.length === 1 && u.difficulty[0] === 'hard');
    expect(hardOnly.length).toBe(24); // 8 one-round-later copies + 5 lance hunters in round 3 + 3 in round 5 + 4 + 4 late hunters in rounds 8 and 9
    const expected = findNode(data, 'm1_5')!.expectedLevel!;
    const hunters = hardOnly.filter((u) => u.class === 'vanguard');
    expect(hunters).toHaveLength(8);
    expect(hunters.every((u) => u.nameKey === 'unit.grosk_veteran.name')).toBe(true);
    expect(hunters.every((u) => u.class === 'vanguard' && u.ai?.profile === 'hunt' && u.ai.target === 'avatar')).toBe(true);
    // GDD encounter rule: no hidden level lever, enemy level is the expected army level +0..+2
    for (const u of hardOnly) expect(u.level ?? 1).toBeLessThanOrEqual(expected + 2);
    expect(hunters.every((u) => (u.level ?? 1) >= expected)).toBe(true);
    expect(hardOnly.filter((u) => u.class !== 'vanguard').every((u) => u.ai?.profile === 'hunt' && u.ai.target === 'avatar')).toBe(true);
  });

  it('sends two late hard-only waves of four weak hunters on Rhen in rounds 8 and 9, none on easy or normal (hard round 4, 2026-12-07)', () => {
    const map = data.maps.m1_5_hungerlager!;
    for (const turn of [8, 9]) {
      const wave = map.reinforcements.find((r) => r.turn === turn)!;
      expect(wave.units).toHaveLength(4);
      expect(wave.units.every((u) => u.difficulty?.length === 1 && u.difficulty[0] === 'hard' && u.ai?.profile === 'hunt' && u.ai.target === 'avatar' && (u.level ?? 1) <= 2)).toBe(true);
    }
  });

  it('survives eight rounds (hard: ten, objectiveTuning.hard.victoryTurns): goal survive, no kill needed', () => {
    const map = data.maps.m1_5_hungerlager!;
    expect(map.objectives.victory).toEqual({ type: 'survive', turns: 8 });
    expect(objectivesOf(map, 'hard').victory).toEqual({ type: 'survive', turns: 10 });
    expect(objectivesOf(map, 'normal').victory).toEqual({ type: 'survive', turns: 8 });
  });
});

describe('decision E3 in the outro', () => {
  it('spare: Grosk joins, counts as met, Hask grudge -1', () => {
    const r = choose(withHaskGrudge(2), 'spare');
    expect(r.campaign.flags.e03).toBe('spare');
    expect(r.campaign.flags.joined_grosk).toBe(true);
    expect(r.campaign.roster.some((u) => u.id === 'grosk')).toBe(true);
    expect(r.campaign.lieutenants!.hask!.grudge).toBe(1);
    expect(evalCondition(conditionContext(data, r.campaign), { met: 'grosk' })).toBe(true);
  });

  it('bounty: +600 gold, Grosk is met but does not join, Hask grudge stays', () => {
    const c = withHaskGrudge(2);
    const gold = c.gold;
    const r = choose(c, 'bounty');
    expect(r.campaign.flags.e03).toBe('bounty');
    expect(r.campaign.gold).toBe(gold + 600);
    expect(r.campaign.flags.joined_grosk).toBeUndefined();
    expect(r.campaign.roster.some((u) => u.id === 'grosk')).toBe(false);
    expect(r.campaign.lieutenants!.hask!.grudge).toBe(2);
    expect(r.campaign.lieutenants!.grosk).toMatchObject({ met: true, encounters: 1 });
  });

  it('the consequence card shows the visible effects of both answers', () => {
    const lines = resolveScene(data, conditionContext(data, fresh()), 'scn.m1_5.outro');
    const choice = lines.find((l) => l.kind === 'choice' && l.decision)!;
    if (choice.kind !== 'choice') throw new Error('no choice');
    const by = (id: string) => consequenceLines(choice.options.find((o) => o.id === id)!.effects);
    expect(by('spare')).toEqual(expect.arrayContaining([{ kind: 'recruit', unit: 'grosk' }, { kind: 'grudge', lt: 'hask', delta: -1 }]));
    expect(by('bounty')).toEqual(expect.arrayContaining([{ kind: 'gold', amount: 600 }]));
  });

  it('the scene branches follow the flag', () => {
    const ids = (flag: string) => {
      const c = fresh();
      c.flags.e03 = flag;
      return resolveScene(data, conditionContext(data, c), 'scn.m1_5.outro').flatMap((l) => (l.kind === 'line' ? [l.line] : []));
    };
    expect(ids('spare')).toContain('s01');
    expect(ids('spare')).not.toContain('b01');
    expect(ids('bounty')).toContain('b01');
    expect(ids('bounty')).not.toContain('s01');
  });
});
