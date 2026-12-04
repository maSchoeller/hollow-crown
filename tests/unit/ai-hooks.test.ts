import { beforeAll, describe, expect, it } from 'vitest';
import { loadContentFromDisk } from '../../src/content/node';
import type { BattleState, GameData } from '../../src/core';
import { STANDARD_STYLE, type UnitCtx } from '../../src/core/ai/autoCtx';
import { NO_STEERING, sideSteering } from '../../src/core/ai/autoSide';
import { pursueStep, supportAtEnd, supportBeforeAttack, supportPlans } from '../../src/core/ai/autoSupport';
import { adjustPlans, rosterFor, tileBonus, unitDanger, updatePhase } from '../../src/core/ai/autoTactics';
import { labState } from '../fixtures/lab';

// Stage 1 of the AI realism work: the three ability tracks hook into `autoCommand` through these functions. At the default knobs
// every hook must say "no decision" / hand its input back unchanged (the dispatcher relies on identity to stay bit-identical).
let data: GameData;
let s: BattleState;

beforeAll(() => {
  data = loadContentFromDisk().data;
  s = labState(data, 'ai-decouple').state;
});

describe('hook points of the simulated player', () => {
  it('the support hooks make no decision', () => {
    const u = s.units.find((x) => x.id === 'lucan')!;
    const danger = new Map<string, number>();
    const c: UnitCtx = { data, s, u, style: STANDARD_STYLE, dests: [u.pos!], danger, hpPct: 100, vip: false, enemies: [] };
    expect(pursueStep(data, s, STANDARD_STYLE, danger)).toBeNull();
    expect(supportBeforeAttack(c)).toBeNull();
    expect(supportPlans(c)).toHaveLength(0);
    expect(supportAtEnd(c, u.pos!)).toBeNull();
  });

  it('the tactics hooks hand their input back', () => {
    const u = s.units.find((x) => x.id === 'lucan')!;
    const danger = new Map<string, number>();
    const c: UnitCtx = { data, s, u, style: STANDARD_STYLE, dests: [u.pos!], danger, hpPct: 100, vip: false, enemies: [] };
    const plans = [{ to: u.pos!, action: { kind: 'wait' as const }, score: 1 }];
    expect(rosterFor(data, s, STANDARD_STYLE)).toBe(s.units);
    expect(unitDanger(data, s, u, STANDARD_STYLE, danger)).toBe(danger);
    expect(adjustPlans(c, plans)).toBe(plans);
    expect(tileBonus(c)).toBeUndefined();
    expect(updatePhase(data, s, STANDARD_STYLE, undefined, undefined)).toBeUndefined();
  });

  it('the side hook steers nothing', () => {
    const steer = sideSteering(data, s, s.units[0]!, STANDARD_STYLE);
    expect(steer).toBe(NO_STEERING);
    expect(steer).toEqual({ errands: [], ignoreGuard: false, dropErrands: false, errandDanger: 0, lowHp: 0, healBelow: 0, dangerShift: 0, marks: [] });
    expect(Object.isFrozen(NO_STEERING)).toBe(true);
  });
});
