/** Objective pressure per difficulty (map `objectiveTuning`, tagged waves and triggers; Architektur §8, 2026-12-05). */
import { beforeAll, describe, expect, it } from 'vitest';
import { loadContentFromDisk } from '../../src/content/node';
import { validateContent } from '../../src/content/validate';
import { applyCommand, beginBattle, checkObjectives, mapOf, replayBattle, runTriggers, type GameData } from '../../src/core';
import { buildHauntMap } from '../../src/core/battle/hauntMap';
import { planLieutenants } from '../../src/core/campaign/lieutenants';
import { mapForDifficulty, objectivesOf } from '../../src/core/battle/difficultyMap';
import { mapSchema } from '../../src/content/schemaMap';
import type { MapUnitDef } from '../../src/core';
import { campaignAt } from '../../tools/simMap';
import { clone } from '../../src/core';

let data: GameData;
let locales: ReturnType<typeof loadContentFromDisk>['locales'];
beforeAll(() => {
  const l = loadContentFromDisk();
  data = l.data;
  locales = l.locales;
});

const withTuning = (id: string, tuning: object): GameData => {
  const d = structuredClone(data);
  d.maps[id]!.objectiveTuning = tuning;
  return d;
};

describe('objectivesOf and mapForDifficulty', () => {
  it('return the map itself when there is no tuning or tag', () => {
    // a map of the content without tuning (m1_2 carries a hard hold count since round 2): its objectives come back unchanged; the map itself too when it has no tags
    const plain = Object.values(data.maps).filter((x) => !x.objectiveTuning);
    expect(plain.length).toBeGreaterThan(0);
    for (const m of plain) for (const d of ['easy', 'normal', 'hard'] as const) expect(objectivesOf(m, d)).toBe(m.objectives);
    const untagged = structuredClone(data.maps.m1_2_erlbach!);
    delete untagged.objectiveTuning;
    for (const d of ['easy', 'normal', 'hard'] as const) expect(objectivesOf(untagged, d)).toBe(untagged.objectives);
  });

  it('replace the round count and set or replace the deadline for the tuned difficulty only', () => {
    const m = structuredClone(data.maps.m1_2_erlbach!);
    m.objectiveTuning = { hard: { victoryTurns: 10, deadline: 12 } };
    const hard = objectivesOf(m, 'hard');
    expect(hard.victory).toMatchObject({ type: 'defend', turns: 10 });
    expect(hard.defeat).toContainEqual({ type: 'turn_limit', turns: 12 });
    expect(objectivesOf(m, 'normal').victory).toMatchObject({ turns: 8 });
    expect(objectivesOf(m, 'normal').defeat.some((x) => x.type === 'turn_limit')).toBe(false);
    m.objectives.defeat.push({ type: 'turn_limit', turns: 30 });
    expect(objectivesOf(m, 'hard').defeat.filter((x) => x.type === 'turn_limit')).toEqual([{ type: 'turn_limit', turns: 12 }]);
  });

  it('empty a wave and a trigger tagged for other difficulties but keep the indices', () => {
    const m = structuredClone(data.maps.m1_2_erlbach!);
    expect(m.reinforcements.length).toBeGreaterThan(1);
    m.reinforcements[0]!.difficulty = ['hard'];
    const n = m.reinforcements.length;
    const normal = mapForDifficulty(m, 'normal');
    expect(normal.reinforcements).toHaveLength(n);
    expect(normal.reinforcements[0]!.units).toEqual([]);
    expect(mapForDifficulty(m, 'hard').reinforcements[0]!.units.length).toBeGreaterThan(0);
  });
});

describe('triggers tagged for other difficulties', () => {
  const twin = (): GameData => {
    const d = structuredClone(data);
    const m = d.maps.m1_2_erlbach!;
    m.triggers = [
      { id: 'twin', when: { type: 'turn_start', turn: 1, phase: 'player' }, then: [{ action: 'set_flag', flag: 'hard_flag' }], difficulty: ['hard'] },
      { id: 'twin', when: { type: 'turn_start', turn: 1, phase: 'player' }, then: [{ action: 'set_flag', flag: 'soft_flag' }], difficulty: ['easy', 'normal'] },
    ];
    return d;
  };

  it('are removed, so a same-id twin of another difficulty still fires', () => {
    const d = twin();
    expect(mapForDifficulty(d.maps.m1_2_erlbach!, 'normal').triggers.map((t) => t.then[0])).toEqual([{ action: 'set_flag', flag: 'soft_flag' }]);
    const c = campaignAt(d, 1, 'm1_2', 'normal', 'standard');
    const s = clone(beginBattle(d, c, 'm1_2', c.roster.map((u) => u.id)).state);
    s.flags = [];
    s.firedTriggers = [];
    s.turn = 1;
    s.phase = 'player';
    runTriggers(d, s, { kind: 'phase' }, []);
    expect(s.flags).toEqual(['soft_flag']);
  });
});

describe('a haunt on a tuned map', () => {
  it('keeps the anchor round count and gets no round limit', () => {
    const d = withTuning('m1_2_erlbach', { hard: { victoryTurns: 5, deadline: 6, targetHpPercent: 50 } });
    const variant = d.maps.m1_2_erlbach!.haunts![0]!.variant;
    const plain = buildHauntMap(data, 'm1_2_erlbach', variant, 'lt')!;
    const tuned = buildHauntMap(d, 'm1_2_erlbach', variant, 'lt')!;
    expect(tuned.objectiveTuning).toBeUndefined();
    for (const diff of ['easy', 'normal', 'hard'] as const) expect(objectivesOf(tuned, diff)).toEqual(plain.objectives);
  });
});

describe('lieutenant planning with tagged waves', () => {
  it('ignores a wave that is not on the difficulty', () => {
    const d = structuredClone(data);
    const m = d.maps.m1_2_erlbach!;
    const lt = Object.keys(d.lieutenants ?? {})[0]!;
    const unit = { id: 'ltx', nameKey: 'x', team: 'enemy', class: 'vanguard', level: 1, at: [1, 1], items: [], lieutenant: lt } as unknown as MapUnitDef;
    m.reinforcements = [{ turn: 2, phase: 'enemy', units: [unit], difficulty: ['hard'] }];
    const c = campaignAt(d, 1, 'm1_2', 'normal', 'standard');
    const plan = (diff: 'normal' | 'hard') => planLieutenants(d, c, { units: [], reinforcements: m.reinforcements, triggers: [] }, diff);
    expect(plan('normal')).toEqual({});
    expect(Object.keys(plan('hard'))).toContain(lt);
  });
});

describe('a battle with objectiveTuning', () => {
  it('ends on the hard deadline and reads the tuned round count through mapOf', () => {
    const d = withTuning('m1_2_erlbach', { hard: { victoryTurns: 6, deadline: 4 } });
    const c = campaignAt(d, 1, 'm1_2', 'hard', 'standard');
    const s = clone(beginBattle(d, c, 'm1_2', c.roster.map((u) => u.id)).state);
    expect(mapOf(d, s).objectives.victory).toMatchObject({ turns: 6 });
    s.turn = 5;
    const events: never[] = [];
    checkObjectives(d, s, events, true);
    expect(s.outcome).toBe('defeat');
    expect(s.defeatReason).toBe('turns');
    // the same state on normal is unaffected
    const cn = campaignAt(d, 1, 'm1_2', 'normal', 'standard');
    const sn = clone(beginBattle(d, cn, 'm1_2', cn.roster.map((u) => u.id)).state);
    sn.turn = 5;
    checkObjectives(d, sn, [], true);
    expect(sn.outcome).toBeNull();
  });

  it('replays from its command log to the same end', () => {
    const d = withTuning('m1_2_erlbach', { hard: { victoryTurns: 6, deadline: 3 } });
    const c = campaignAt(d, 1, 'm1_2', 'hard', 'standard');
    const start = clone(beginBattle(d, c, 'm1_2', c.roster.map((u) => u.id)).state);
    let s = start;
    const log: Array<{ type: 'endPhase' }> = [];
    for (let i = 0; i < 20 && !s.outcome; i++) {
      const cmd = { type: 'endPhase' as const };
      log.push(cmd);
      s = applyCommand(d, s, cmd).state;
    }
    expect(s.outcome).toBe('defeat');
    expect(s.defeatReason).toBe('turns');
    expect(replayBattle(d, start, log)).toEqual(s);
  });

  it('weakens the protected unit on the tuned difficulty only', () => {
    const d = withTuning('m1_2_erlbach', { hard: { targetHpPercent: 50 } });
    const hp = (diff: 'normal' | 'hard', dd: GameData) => {
      const c = campaignAt(dd, 1, 'm1_2', diff, 'standard');
      return beginBattle(dd, c, 'm1_2', c.roster.map((u) => u.id)).state.units.find((u) => u.uid === 'elder')!;
    };
    const base = hp('normal', data);
    const hard = hp('hard', d);
    expect(hard.hp).toBe(hard.stats.hp);
    expect(hard.stats.hp).toBe(Math.max(1, Math.round(base.stats.hp / 2)));
    expect(hp('normal', d).stats.hp).toBe(base.stats.hp);
  });
});

describe('content check', () => {
  const issues = (tuning: object) => validateContent(withTuning('m1_2_erlbach', tuning), locales).map((i) => i.message).filter((m) => m.includes('objectiveTuning'));

  it('accepts a tighter hard and rejects a looser one', () => {
    expect(issues({ hard: { victoryTurns: 10, deadline: 14, targetHpPercent: 80 } })).toEqual([]);
    expect(issues({ hard: { victoryTurns: 6 } })).toEqual(['objectiveTuning: hard has a looser round count than normal']);
    expect(issues({ normal: { deadline: 10 }, hard: { deadline: 12 } })).toEqual(['objectiveTuning: hard has a later deadline than normal']);
    expect(issues({ hard: { targetHpPercent: 120 } })).toEqual(['objectiveTuning: hard protects its unit with more HP than normal']);
  });

  it('rejects a round limit on or before the round the goal is won in', () => {
    expect(issues({ hard: { victoryTurns: 10, deadline: 10 } }).some((m) => m.includes('cannot be won'))).toBe(true);
    expect(issues({ hard: { victoryTurns: 10, deadline: 11 } })).toEqual([]);
  });

  it('rejects an unknown difficulty or field in the tuning', () => {
    expect(mapSchema.shape.objectiveTuning.safeParse({ hart: { deadline: 5 } }).success).toBe(false);
    expect(mapSchema.shape.objectiveTuning.safeParse({ hard: { deadLine: 5 } }).success).toBe(false);
    expect(mapSchema.shape.objectiveTuning.safeParse({ hard: { deadline: 5 } }).success).toBe(true);
  });

  it('flags a side round limit at or beyond the hard deadline, since every won battle would complete it', () => {
    const d = withTuning('m1_1_steckbriefe', { hard: { deadline: 12 } }); // the side objective s_fast asks for 12 rounds
    expect(validateContent(d, locales).map((i) => i.message).some((m) => m.includes('s_fast') && m.includes('is free'))).toBe(true);
    expect(validateContent(data, locales).map((i) => i.message).filter((m) => m.includes('is free'))).toEqual([]);
  });

  it('rejects a field the goal does not have', () => {
    const d = withTuning('m1_1_steckbriefe', { hard: { victoryTurns: 5 } });
    expect(validateContent(d, locales).map((i) => i.message).some((m) => m.includes('has no round count'))).toBe(true);
  });

});

describe('the hard levers of act 1 (round 3, 2026-12-06)', () => {
  const hard = (id: string) => data.maps[id]!.objectiveTuning?.hard;

  it('pin the deadlines, hold counts and protected HP the measurements were taken with', () => {
    expect(hard('prologue_paktnacht')).toEqual({ deadline: 11 });
    expect(hard('m1_1_steckbriefe')).toEqual({ deadline: 14 });
    expect(hard('m1_2_erlbach')).toEqual({ victoryTurns: 10 });
    expect(hard('m1_3_silberbach')).toEqual({ deadline: 12 });
    expect(hard('m1_4_wolfslager')).toEqual({ deadline: 9 });
    expect(hard('m1_5_hungerlager')).toEqual({ victoryTurns: 10 });
    expect(hard('m1_7_gewoelbe')).toEqual({ victoryTurns: 10 });
    expect(hard('m1_8_paktwacht_halten')).toEqual({ targetHpPercent: 50 });
  });

  it('keep hard-only enemies within the expected level + 2 (no hidden level lever)', () => {
    for (const [id, m] of Object.entries(data.maps)) {
      const node = Object.values(data.acts).flatMap((act) => act.nodes).find((n) => n.map === id);
      if (!id.startsWith('m1_') || !m.objectiveTuning?.hard || !node) continue;
      const expected = node.expectedLevel ?? 1;
      const foes = [...m.units, ...m.reinforcements.flatMap((r) => r.units)].filter((u) => u.team === 'enemy' && u.difficulty?.length === 1 && u.difficulty[0] === 'hard');
      for (const u of foes) expect(u.level ?? 1, `${id} ${u.id ?? u.class}`).toBeLessThanOrEqual(expected + 2);
    }
  });
});
