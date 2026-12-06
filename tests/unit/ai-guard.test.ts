import { beforeAll, describe, expect, it } from 'vitest';
import { loadContentFromDisk } from '../../src/content/node';
import { applyCommand, type AiDecision, type BattleState, type Command, type GameData } from '../../src/core';
import { STANDARD_STYLE, type AutoStyle, type ResolvedStyle } from '../../src/core/ai/autoCtx';
import { autoCommand, autoplay } from '../../src/core/ai/autoplay';
import { guardFor, guardedUnits } from '../../src/core/ai/autoGuard';
import { tileThreats } from '../../src/core/rules/legibility';
import { describeDecision, type DescribeContext } from '../../src/lab/describe';
import { labState } from '../fixtures/lab';

// Guard track of the simulated player (knob `guardWard`, src/core/ai/autoGuard.ts) on small lab scenarios: one player phase each.
let data: GameData;
beforeAll(() => {
  data = loadContentFromDisk().data;
});

const scenario = (name: string, hp: Record<string, number> = {}): BattleState => {
  const s = structuredClone(labState(data, name).state);
  for (const [id, v] of Object.entries(hp)) s.units.find((u) => u.id === id)!.hp = v;
  return s;
};
const unit = (s: BattleState, id: string) => s.units.find((u) => u.id === id)!;
const style = (guardWard: number): ResolvedStyle => ({ ...STANDARD_STYLE, guardWard });

/** One player phase the way `autoplay` plays it (a fresh command each time, until nobody is left). */
function playPhase(s0: BattleState, st: AutoStyle, decisions?: AiDecision[]): { s: BattleState; log: Command[] } {
  let s = s0;
  const log: Command[] = [];
  for (let i = 0; i < 14; i++) {
    const cmd = autoCommand(data, s, st, decisions ? (d) => void decisions.push(d) : undefined);
    if (cmd.type === 'endPhase') break;
    s = applyCommand(data, s, cmd).state;
    log.push(cmd);
  }
  return { s, log };
}

/** the foes that can hit the elder (or any ward) at the end of the phase */
const hitters = (s: BattleState, ward: string) => tileThreats(data, s, unit(s, ward), unit(s, ward).pos!);

describe('guardWard: kill', () => {
  it('the units that reach a foe at the ward fell it together, and the decisions say why', () => {
    const s = scenario('ai-guard-kill', { lab_arch: 9 });
    const g = guardFor(data, s, { ...STANDARD_STYLE, guardWard: 1.5 })!;
    const team = s.units.filter((u) => u.team === 'player' && g.killOf(u.uid) === 'lab_arch').map((u) => u.id);
    expect(team.length).toBeGreaterThan(0);
    expect(team.length).toBeLessThanOrEqual(data.balance.simulation.player.guard.reach.average.attackers);
    expect(team).not.toContain('lucan'); // the lord is never one of the guard's
    const decisions: AiDecision[] = [];
    const r = playPhase(s, style(1), decisions);
    expect(unit(r.s, 'lab_arch').hp).toBeLessThan(9);
    expect(decisions.some((d) => d.tags?.includes('guard:kill'))).toBe(true);
    // the tag has a sentence in the lab
    const ctx: DescribeContext = { unit: () => undefined, maxHp: () => 1, text: () => undefined, itemDef: () => undefined };
    const d = decisions.find((x) => x.tags?.includes('guard:kill'))!;
    expect(describeDecision(d, ctx).join(' ')).toMatch(/Wache/);
  });

  it('weakens only (no blocks, no posts) at level 0.5, the novice reach', () => {
    const s = scenario('ai-guard-deny');
    const g = guardFor(data, s, { ...STANDARD_STYLE, guardWard: 0.5 })!;
    expect(g.posts.size).toBe(0);
    expect(s.units.every((u) => !g.blockOf(u.uid))).toBe(true);
  });
});

describe('guardWard: block', () => {
  it('fills the free attack tiles on the elder (level 1.5), so that the axeman cannot hit him; without the knob, or at level 1, the tiles stay free', () => {
    const s = scenario('ai-guard-deny');
    expect(hitters(playPhase(scenario('ai-guard-deny'), style(0)).s, 'elder')).toEqual(['lab_axe']);
    expect(hitters(playPhase(scenario('ai-guard-deny'), style(1)).s, 'elder')).toEqual(['lab_axe']);
    const r = playPhase(s, style(1.5));
    expect(hitters(r.s, 'elder')).toEqual([]);
    // the two blockers stand beside the elder
    const beside = r.s.units.filter((u) => u.team === 'player' && u.pos && Math.abs(u.pos[0] - 9) + Math.abs(u.pos[1] - 8) === 1);
    expect(beside.length).toBeGreaterThanOrEqual(2);
  });
});

describe('guardWard: post', () => {
  it('a unit on the only attack tile counts as a post although the board as it is shows no threat (counterfactual)', () => {
    const s = scenario('ai-guard-post');
    expect(hitters(s, 'elder')).toEqual([]); // Brenna stands on the tile: an occupied tile is never in the threat tiles
    const g = guardFor(data, s, style(1))!;
    expect([...g.posts.keys()]).toEqual([unit(s, 'brenna').uid]);
  });

  it('stays on the tile for the potion; without the knob she walks off and the axeman can hit the elder', () => {
    const off = playPhase(scenario('ai-guard-post'), style(0));
    expect(unit(off.s, 'brenna').pos).not.toEqual([9, 9]);
    expect(hitters(off.s, 'elder')).toEqual(['lab_axe']);
    const decisions: AiDecision[] = [];
    const on = playPhase(scenario('ai-guard-post'), style(1), decisions);
    expect(unit(on.s, 'brenna').pos).toEqual([9, 9]);
    expect(unit(on.s, 'brenna').hp).toBeGreaterThan(8); // the potion was drunk on the spot
    expect(hitters(on.s, 'elder')).toEqual([]);
  });

  it('the hunter at the keep of 1-8 hard cannot hit the steward at the end of the phase', () => {
    const s = scenario('ai-guard-m1_8', { lab_hunter: 10 });
    const r = playPhase(s, style(1));
    expect(hitters(r.s, 'steward')).toEqual([]);
  });
});

describe('guardWard: neutral and safe', () => {
  it('guarded units: the defend ward, non-player units in a unit_dies defeat, never the lord or a player unit', () => {
    const s = scenario('ai-guard-deny');
    expect(guardedUnits(data, s).map((u) => u.id)).toEqual(['elder']);
    const m = scenario('ai-guard-m1_8');
    expect(guardedUnits(data, m).map((u) => u.id)).toEqual(['steward']);
  });

  it('knob off: the same commands as the style without the knob; no guarded unit: the same with the knob on', () => {
    const s = scenario('ai-guard-deny');
    expect(playPhase(s, style(0)).log).toEqual(playPhase(s, { ...STANDARD_STYLE }).log);
    // a battle without a ward: the first commands of a boss map are the same with and without the knob
    const free = scenario('ai-tactics-focus');
    expect(guardFor(data, free, style(1))).toBeNull();
    expect(playPhase(free, style(1)).log).toEqual(playPhase(free, style(0)).log);
    const run = (g: number) => autoplay(data, scenario('ai-tactics-focus'), 40, { ...STANDARD_STYLE, guardWard: g }).log;
    expect(run(1)).toEqual(run(0));
  });

  it('does not touch the state it is given (counterfactuals run on copies)', () => {
    for (const name of ['ai-guard-post', 'ai-guard-deny', 'ai-guard-kill']) {
      const s = scenario(name);
      const before = JSON.stringify(s);
      autoCommand(data, s, style(1));
      playPhase(s, style(2));
      expect(JSON.stringify(s)).toBe(before);
    }
  });

  it('does not read the target of a hunter: swapping it changes no decision', () => {
    const a = scenario('ai-guard-m1_8', { lab_hunter: 10 });
    const b = structuredClone(a);
    unit(a, 'lab_hunter').ai = { profile: 'hunt', target: 'steward' } as never;
    unit(b, 'lab_hunter').ai = { profile: 'hunt', target: 'lucan' } as never;
    expect(playPhase(a, style(1)).log).toEqual(playPhase(b, style(1)).log);
  });

  it('the reach of the optimizer (level 2) is wider than the average player (level 1)', () => {
    const t = data.balance.simulation.player.guard.reach;
    expect(t.optimizer.attackers).toBeGreaterThan(t.average.attackers);
    expect(t.optimizer.block).toBeGreaterThan(t.average.block);
  });
});
