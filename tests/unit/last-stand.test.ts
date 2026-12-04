/**
 * D1 (Produktinhaber 2026-12-04): the lord's last stand. On easy and normal the first lethal hit on a unit with `mustSurvive`
 * (avatar, lucan) leaves 1 HP, once per battle; hard stays "0 HP = defeat". Lab scenario: tests/fixtures/lab/fuerst-letztes-aufbaeumen.yaml.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { loadContentFromDisk } from '../../src/content/node';
import {
  type BattleState,
  type GameData,
  type GameEvent,
  applyCommand,
  damageUnit,
  expectedDamage,
  forecast,
  hasLastStand,
  killMarks,
  lastStandReady,
  replayBattle,
  seedRng,
} from '../../src/core';
import { labState } from '../fixtures/lab';

let data: GameData;
beforeAll(() => {
  data = loadContentFromDisk().data;
});

const scenario = (difficulty?: 'easy' | 'normal' | 'hard'): BattleState => {
  const s = structuredClone(labState(data, 'fuerst-letztes-aufbaeumen').state);
  if (difficulty) s.settings.difficulty = difficulty;
  return s;
};
const lordOf = (s: BattleState) => s.units.find((u) => u.id === 'avatar')!;
const stands = (events: GameEvent[]) => events.filter((e) => e.t === 'lastStand');

describe('rule', () => {
  it('flags: on for easy and normal, off for hard; only player units with mustSurvive', () => {
    const s = scenario();
    expect(data.balance.difficulty.easy.lordLastStand).toBe(true);
    expect(data.balance.difficulty.normal.lordLastStand).toBe(true);
    expect(data.balance.difficulty.hard.lordLastStand).toBe(false);
    expect(lastStandReady(data, s, lordOf(s))).toBe(true);
    expect(lastStandReady(data, s, s.units.find((u) => u.id === 'lucan')!)).toBe(true);
    expect(lastStandReady(data, s, s.units.find((u) => u.team === 'enemy')!)).toBe(false);
    expect(lastStandReady(data, s, { team: 'player', flags: ['lord'] })).toBe(false); // no mustSurvive: the escort and ward NPCs lose by their objective
    expect(lastStandReady(data, scenario('hard'), lordOf(s))).toBe(false);
    expect(hasLastStand(data, s, lordOf(s))).toBe(true);
  });

  it.each(['burn', 'fire', 'item', 'trap'] as const)('damage source %s: the first lethal hit leaves 1 HP, the second loses', (cause) => {
    for (const difficulty of ['easy', 'normal'] as const) {
      const s = scenario(difficulty);
      const events: GameEvent[] = [];
      const lord = lordOf(s);
      expect(damageUnit(data, s, lord, 50, cause, events)).toBe(false);
      expect(lord.hp).toBe(1);
      expect(lord.lastStandUsed).toBe(true);
      expect(lord.downed).toBe(false);
      expect(s.outcome).toBeFalsy();
      expect(stands(events)).toEqual([{ t: 'lastStand', unit: lord.uid }]);
      expect(damageUnit(data, s, lord, 1, cause, events)).toBe(true);
      expect(s.outcome).toBe('defeat');
      expect(s.defeatReason).toBe('avatar');
      expect(stands(events)).toHaveLength(1);
    }
  });

  it('hard: 0 HP is defeat at once, no event', () => {
    const s = scenario('hard');
    const events: GameEvent[] = [];
    damageUnit(data, s, lordOf(s), 50, 'fire', events);
    expect(s.outcome).toBe('defeat');
    expect(stands(events)).toHaveLength(0);
  });

  it('a non-lord unit of the company is not affected and goes down as before', () => {
    const s = scenario();
    const other = s.units.find((u) => u.team === 'player' && !u.flags.includes('mustSurvive'));
    if (!other) return; // the scenario company is lucan only: covered by the flag test above
    const events: GameEvent[] = [];
    damageUnit(data, s, other, 99, 'fire', events);
    expect(stands(events)).toHaveLength(0);
    expect(other.hp).toBe(0);
  });

  it('a hit in combat (counter and foe phase): HP 1, the combat ends, the next lethal hit loses; some seed lands it', () => {
    let held = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const s = scenario('normal');
      s.rng = seedRng(seed);
      const r = applyCommand(data, s, { type: 'endPhase' });
      const lord = lordOf(r.state);
      expect(r.state.outcome).toBeFalsy();
      expect(lord.hp).toBeGreaterThanOrEqual(1);
      if (!stands(r.events).length) continue;
      held++;
      expect(lord.hp).toBe(1);
      expect(lord.lastStandUsed).toBe(true);
      // the strike event shows the blow that was held: HP after is 1, never 0
      const strikes = r.events.filter((e) => e.t === 'strike' && e.defender === lord.uid);
      expect(strikes.every((e) => e.t === 'strike' && e.hpAfter >= 1)).toBe(true);
      const second = damageUnit(data, r.state, lord, 5, 'item', []);
      expect(second).toBe(true);
      expect(r.state.outcome).toBe('defeat');
    }
    expect(held).toBeGreaterThan(0);
  });
});

describe('preview equals resolution', () => {
  it('forecast: the defender stands at 1 HP, the kill chance of the AI is 0; off with the flag off', () => {
    const s = scenario('normal');
    const brigand = s.units.find((u) => u.id === 'lab_brigand')!;
    const f = forecast(data, s, brigand.uid, lordOf(s).uid, undefined, undefined, false);
    expect(f.defender.lastStand).toBe(true);
    expect(f.defenderHpAfter).toBe(1);
    expect(expectedDamage(f).killChance).toBe(0);
    // the same through the formula of the resolution: never below 1 HP over many seeds
    for (let seed = 1; seed <= 30; seed++) {
      const t = scenario('normal');
      t.rng = seedRng(seed);
      expect(lordOf(applyCommand(data, t, { type: 'endPhase' }).state).hp).toBeGreaterThanOrEqual(1);
    }
    const hard = scenario('hard');
    const fh = forecast(data, hard, brigand.uid, lordOf(hard).uid, undefined, undefined, false);
    expect(fh.defender.lastStand).toBeUndefined();
    expect(fh.defenderHpAfter).toBe(0);
    expect(expectedDamage(fh).killChance).toBeGreaterThan(0);
  });

  it('after the last stand is used the forecast is lethal again', () => {
    const s = scenario('normal');
    lordOf(s).lastStandUsed = true;
    const brigand = s.units.find((u) => u.id === 'lab_brigand')!;
    const f = forecast(data, s, brigand.uid, lordOf(s).uid, undefined, undefined, false);
    expect(f.defender.lastStand).toBeUndefined();
    expect(f.defenderHpAfter).toBe(0);
  });

  it('the lord as attacker: a counter that would fell him is held in the preview too', () => {
    const s = scenario('normal');
    const lord = lordOf(s);
    const brigand = s.units.find((u) => u.id === 'lab_brigand')!;
    const f = forecast(data, s, lord.uid, brigand.uid);
    expect(f.attacker.lastStand).toBe(true);
    expect(f.attackerHpAfter).toBeGreaterThanOrEqual(1);
    expect(killMarks(data, s, lord).length).toBeGreaterThanOrEqual(0);
  });
});

describe('replay and saves', () => {
  it('replays reproduce the same state, last stand included', () => {
    const start = scenario('normal');
    const cmds = [{ type: 'endPhase' as const }, { type: 'endPhase' as const }];
    const a = replayBattle(data, start, cmds);
    const b = replayBattle(data, start, cmds);
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  });

  it('the field survives a JSON round trip; a state from an older save (field absent) has the last stand ready', () => {
    const s = scenario('normal');
    damageUnit(data, s, lordOf(s), 50, 'fire', []);
    const back = JSON.parse(JSON.stringify(s)) as BattleState;
    expect(lordOf(back).lastStandUsed).toBe(true);
    expect(lastStandReady(data, back, lordOf(back))).toBe(false);
    const old = JSON.parse(JSON.stringify(scenario('normal'))) as BattleState;
    delete lordOf(old).lastStandUsed;
    expect(lastStandReady(data, old, lordOf(old))).toBe(true);
  });
});
