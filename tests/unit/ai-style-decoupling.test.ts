import { beforeAll, describe, expect, it } from 'vitest';
import { loadContentFromDisk } from '../../src/content/node';
import { attackPlans, autoCommand, autoplay, STANDARD_STYLE, type BattleState, type BattleUnit, type Difficulty, type GameData } from '../../src/core';
import { labState } from '../fixtures/lab';

// The simulated player decides on downed foes and danger avoidance with its own knobs `finishDowned` / `dangerAware`; left out it
// inherits the difficulty as before. The enemy AI never reads the knobs.
let data: GameData;
let base: BattleState;

beforeAll(() => {
  data = loadContentFromDisk().data;
  base = labState(data, 'ai-decouple').state;
});

const on = (difficulty: Difficulty, downed: boolean): BattleState => ({
  ...structuredClone(base),
  settings: { ...base.settings, difficulty },
  units: structuredClone(base.units).map((u) => (u.id === 'lab_a' ? { ...u, downed } : u)),
});
const lucan = (s: BattleState): BattleUnit => s.units.find((u) => u.id === 'lucan')!;
const plansOn = (s: BattleState, over?: { finishDowned?: 'never' | 'fallback' | 'prefer'; dangerAware?: boolean }) => attackPlans(data, s, lucan(s), [lucan(s).pos!], undefined, true, over);
const hits = (plans: ReturnType<typeof plansOn>, id: string) => plans.filter((p) => p.action.kind === 'attack' && p.action.target === base.units.find((u) => u.id === id)!.uid);

describe('player knobs versus difficulty flags', () => {
  it('without a knob the difficulty decides (as before)', () => {
    expect(hits(plansOn(on('easy', true)), 'lab_a')).toHaveLength(0); // never finish a downed foe
    const normal = hits(plansOn(on('normal', true)), 'lab_a')[0]!;
    const hard = hits(plansOn(on('hard', true)), 'lab_a')[0]!;
    expect(normal.parts!.downed).toBeLessThan(-900); // fallback: only when nothing else is left
    expect(hard.parts!.downed).toBeGreaterThan(0); // prefer
    expect(hard.parts!.dangerAware).toBeLessThan(0); // hard: -per attacker for a threatened tile
    expect(hits(plansOn(on('normal', false)), 'lab_b').every((p) => p.parts!.dangerAware === undefined)).toBe(true);
  });

  it('a set knob wins over the difficulty, the same on every difficulty', () => {
    const over = { finishDowned: 'fallback' as const, dangerAware: false };
    const plans = (['easy', 'normal', 'hard'] as const).map((d) => plansOn(on(d, true), over));
    expect(plans[1]).toEqual(plans[0]);
    expect(plans[2]).toEqual(plans[0]);
    expect(hits(plans[0]!, 'lab_a').length).toBeGreaterThan(0);
    expect(plans[0]!.every((p) => p.parts!.dangerAware === undefined)).toBe(true);
    // and the other way round: dangerAware on at Normal, finishDowned never at Hard
    expect(plansOn(on('normal', false), { dangerAware: true }).some((p) => p.parts!.dangerAware !== undefined)).toBe(true);
    expect(hits(plansOn(on('hard', true), { finishDowned: 'never' }), 'lab_a')).toHaveLength(0);
  });

  it('autoCommand passes the style knobs on; undefined knobs and the defaults change nothing', () => {
    for (const d of ['easy', 'normal', 'hard'] as const) {
      const s = on(d, true);
      const plain = autoCommand(data, s);
      expect(autoCommand(data, s, { ...STANDARD_STYLE })).toEqual(plain);
      expect(autoCommand(data, s, { finishDowned: undefined, dangerAware: undefined })).toEqual(plain);
    }
    // Easy never finishes a downed foe, a profile that prefers it does, on Easy too
    const easy = on('easy', true);
    const target = (c: ReturnType<typeof autoCommand>) => (c.type === 'act' && c.action.kind === 'attack' ? c.action.target : undefined);
    const downedUid = base.units.find((u) => u.id === 'lab_a')!.uid;
    expect(target(autoCommand(data, easy))).not.toBe(downedUid);
    expect(target(autoCommand(data, easy, { finishDowned: 'prefer' }))).toBe(downedUid);
  });

  it('a whole short battle with the defaults equals the battle without a profile', () => {
    const s = on('normal', false);
    expect(autoplay(data, s, 30, { ...STANDARD_STYLE }).log).toEqual(autoplay(data, s, 30).log);
  });
});
