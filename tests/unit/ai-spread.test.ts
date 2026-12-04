/** Decision D5 (2026-12-04): on easy and normal the enemies spread their attacks, on hard they focus fire. */
import { beforeAll, describe, expect, it } from 'vitest';
import { loadContentFromDisk } from '../../src/content/node';
import { applyCommand, expectedDamage, forecast, seedRng, type BattleState, type GameData } from '../../src/core';
import { attackPlans } from '../../src/core/ai/ai';
import { labState, labUnit } from '../fixtures/lab';

let data: GameData;
beforeAll(() => {
  data = loadContentFromDisk().data;
});

type Diff = 'easy' | 'normal' | 'hard';

function situation(difficulty: Diff, seed = 5): BattleState {
  const { state } = labState(data, 'gegner-verteilen');
  state.settings.difficulty = difficulty;
  state.rng = seedRng(seed);
  return state;
}

/** Who the enemies struck in their phase, by number of attacks. */
function enemyAttacks(s: BattleState): Record<string, number> {
  const r = applyCommand(data, s, { type: 'endPhase' });
  const hits: Record<string, number> = {};
  for (const e of r.events) if (e.t === 'combat' && e.attacker.startsWith('lab_r')) hits[e.defender] = (hits[e.defender] ?? 0) + 1;
  return hits;
}

describe('enemies spread their attacks (D5)', () => {
  it('on normal and easy the three raiders do not all pile on the wounded lord', () => {
    for (const d of ['easy', 'normal'] as const) {
      const hits = enemyAttacks(situation(d));
      expect(Object.values(hits).reduce((a, b) => a + b, 0)).toBe(3);
      expect(hits.lab_lord ?? 0, d).toBeLessThan(3);
      expect(hits.lab_mate ?? 0, d).toBeGreaterThan(0);
    }
  });

  it('on hard they focus the wounded lord', () => {
    const hits = enemyAttacks(situation('hard'));
    expect(hits.lab_lord).toBe(3);
  });

  it('is deterministic: the same situation gives the same phase', () => {
    const a = applyCommand(data, situation('normal'), { type: 'endPhase' });
    const b = applyCommand(data, situation('normal'), { type: 'endPhase' });
    expect(a.state).toEqual(b.state);
    expect(a.events).toEqual(b.events);
  });

  it('only reorders: a penalised target is still attacked when it is the only one', () => {
    const s = situation('normal');
    s.units = s.units.filter((u) => u.uid !== 'lab_mate');
    const hits = enemyAttacks(s);
    expect(hits.lab_lord).toBe(3);
  });

  it('a sure kill carries no penalty, a normal plan does', () => {
    const s = situation('normal');
    const raider = labUnit(s, 'lab_r1');
    const lord = labUnit(s, 'lab_lord');
    const spread = new Map([[lord.uid, 2]]);
    const from = lord.pos!;
    const origin: [number, number] = [from[0], from[1] + 1];
    const score = (map?: Map<string, number>) => {
      const plan = attackPlans(data, s, raider, [origin], lord.uid, true, undefined, map)[0]!;
      return { plan, penalty: plan.parts?.spread ?? 0 };
    };
    expect(score(spread).penalty).toBe(-2 * data.balance.ai.spreadPenalty);
    expect(score().penalty).toBe(0);
    // make the strike certain: one hit point left, hit chance 100
    lord.hp = 1;
    raider.stats = { ...raider.stats, skl: 99, lck: 99 } as typeof raider.stats;
    const f = forecast(data, s, raider.uid, lord.uid, score().plan.action.kind === 'attack' ? (score().plan.action as { weapon: string }).weapon : '', origin);
    expect(expectedDamage(f).killChance).toBeGreaterThanOrEqual(1);
    expect(score(spread).penalty).toBe(0);
  });

  it('hard keeps no penalty even with attacks counted', () => {
    const s = situation('hard');
    const raider = labUnit(s, 'lab_r1');
    const lord = labUnit(s, 'lab_lord');
    const plan = attackPlans(data, s, raider, [[lord.pos![0], lord.pos![1] + 1]], lord.uid, true, undefined, new Map([[lord.uid, 3]]))[0]!;
    expect(plan.parts?.spread).toBeUndefined();
  });
});
