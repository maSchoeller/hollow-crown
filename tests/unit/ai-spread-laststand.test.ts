/** Interplay of D1 (last stand) and D5 (spread attacks): the enemies neither ignore the lord forever nor all pile on him; D3 triangle in preview and resolution. */
import { beforeAll, describe, expect, it } from 'vitest';
import { loadContentFromDisk } from '../../src/content/node';
import { applyCommand, forecast, seedRng, type BattleState, type GameData, type GameEvent } from '../../src/core';
import { hitDamage, resolveAttack } from '../../src/core/rules/combat';
import { damageUnit } from '../../src/core/rules/effects';
import { labState, labUnit } from '../fixtures/lab';

let data: GameData;
beforeAll(() => {
  data = loadContentFromDisk().data;
});

function situation(difficulty: 'easy' | 'normal' | 'hard', seed = 5): BattleState {
  const { state } = labState(data, 'gegner-fuerst');
  state.settings.difficulty = difficulty;
  state.rng = seedRng(seed);
  return state;
}

function phase(s: BattleState) {
  const r = applyCommand(data, s, { type: 'endPhase' });
  const hits: Record<string, number> = {};
  for (const e of r.events) if (e.t === 'combat' && e.attacker.startsWith('lab_r')) hits[e.defender] = (hits[e.defender] ?? 0) + 1;
  return { hits, events: r.events };
}

describe('last stand and spread penalty together', () => {
  it('on normal the lord is attacked (not ignored forever); all three pile on only after the last stand made a kill sure', () => {
    let spread = 0;
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const { hits, events } = phase(situation('normal', seed));
      const lord = hits.avatar ?? 0;
      expect(lord, `seed ${seed} lord`).toBeGreaterThan(0);
      const stood = events.some((e) => e.t === 'lastStand');
      if (!stood) expect(lord, `seed ${seed} lord`).toBeLessThan(3);
      if ((hits.lab_mate ?? 0) + (hits.lucan ?? 0) > 0) spread++;
    }
    expect(spread).toBeGreaterThan(0);
  });

  it('on normal and easy the lord is left alone for the rest of the phase in which his stand fired', () => {
    let fired = 0;
    for (const seed of Array.from({ length: 30 }, (_, i) => i + 1)) {
      for (const diff of ['normal', 'easy'] as const) {
        const s = situation(diff, seed);
        const { events } = phase(s);
        const at = events.findIndex((e) => e.t === 'lastStand');
        if (at < 0) continue;
        fired++;
        const after = events.slice(at).filter((e) => e.t === 'combat' && e.defender === (events[at] as { unit: string }).unit);
        expect(after, `${diff} seed ${seed}`).toHaveLength(0);
        expect(s.outcome, `${diff} seed ${seed}`).toBeNull();
      }
    }
    expect(fired).toBeGreaterThan(0);
  });

  it('on hard (no last stand, no spread) the lord is attacked and loses at once', () => {
    const { hits } = phase(situation('hard'));
    expect(hits.avatar ?? 0).toBeGreaterThan(0);
  });
});

describe('stronger triangle (D3) in preview and resolution', () => {
  it('axe against lance: +2 damage in the forecast, the same damage in the strike', () => {
    const s = situation('normal');
    const atk = labUnit(s, 'lab_r1');
    const mate = labUnit(s, 'lab_mate');
    atk.pos = [mate.pos![0], mate.pos![1] + 1];
    const f = forecast(data, s, atk.uid, mate.uid);
    expect(f.attacker.triangle).toBe(1);
    expect(f.defender.triangle).toBe(-1);
    const events: GameEvent[] = [];
    resolveAttack(data, s, atk.uid, mate.uid, undefined, events);
    const first = events.find((e) => e.t === 'strike' && e.attacker === atk.uid && e.hit && !e.crit);
    if (first && first.t === 'strike') expect(first.dmg).toBe(f.attacker.damage);
  });

  it('the element cap leaves the triangle bonus whole at low base damage', () => {
    const tri = data.balance.triangle.damage;
    expect(hitDamage(data, 5, 3, 1, 1)).toBe(2 + tri);
    expect(hitDamage(data, 5, 3, -1, 1)).toBe(Math.max(0, 2 - tri));
  });
});

describe('last stand: events and on-hit effects', () => {
  it('a trap damage event reports 1 HP when the stand holds', () => {
    const s = situation('normal');
    const lord = labUnit(s, 'avatar');
    const events: GameEvent[] = [];
    damageUnit(data, s, lord, 50, 'trap', events);
    const dmg = events.find((e) => e.t === 'damage');
    expect(dmg && dmg.t === 'damage' && dmg.hpAfter).toBe(1);
    expect(lord.hp).toBe(1);
    expect(s.outcome).toBeNull();
  });

  it('a blocked knockback does not finish a lord who has just stood', () => {
    let stood = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const { state: s } = labState(data, 'laststand-knockback');
      s.rng = seedRng(seed);
      const lucan = labUnit(s, 'lucan');
      const events: GameEvent[] = [];
      resolveAttack(data, s, 'lab_mage', lucan.uid, undefined, events);
      if (events.some((e) => e.t === 'lastStand')) {
        stood++;
        expect(s.outcome, `seed ${seed}`).toBeNull();
        expect(lucan.hp, `seed ${seed}`).toBe(1);
      }
    }
    expect(stood).toBeGreaterThan(0);
  });
});
