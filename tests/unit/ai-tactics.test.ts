import { beforeAll, describe, expect, it } from 'vitest';
import { loadContentFromDisk } from '../../src/content/node';
import { applyCommand, beginBattle, levelUp, nodeLevel, findNode, type AiDecision, type BattleState, type Command, type GameData } from '../../src/core';
import { STANDARD_STYLE, type AutoStyle } from '../../src/core/ai/autoCtx';
import { autoCommand, autoplay } from '../../src/core/ai/autoplay';
import { campaignAt } from '../../tools/simMap';
import { simProfile } from '../../tools/simCampaign';
import { planPhase, rosterFor, tileBonus, unitDanger, updatePhase } from '../../src/core/ai/autoTactics';
import { describeDecision, type DescribeContext } from '../../src/lab/describe';
import { labState } from '../fixtures/lab';

// Tactics track of the simulated player (focus fire, danger by damage, terrain) on small lab scenarios: no whole battles.
let data: GameData;
beforeAll(() => {
  const loaded = loadContentFromDisk().data;
  // the scenarios were laid out when a road step cost 1/2 (road and bridges cost 13/16 since 2026-12-04): their equal distances and reach hold only with that cost
  const half = (id: string) => {
    const terr = loaded.terrain[id]!;
    return [id, { ...terr, cost: Object.fromEntries(Object.keys(terr.cost).map((k) => [k, 0.5])) as typeof terr.cost }] as const;
  };
  data = { ...loaded, terrain: { ...loaded.terrain, ...Object.fromEntries(['road', 'bridge', 'boardwalk', 'footbridge', 'rope_bridge'].map(half)) } };
});

const scenario = (name: string, hp: Record<string, number> = {}): BattleState => {
  const s = structuredClone(labState(data, name).state);
  for (const [id, v] of Object.entries(hp)) s.units.find((u) => u.id === id)!.hp = v;
  return s;
};
const unit = (s: BattleState, id: string) => s.units.find((u) => u.id === id)!;

/** The player phase the way `autoplay` plays it: the phase plan is renewed before each command, until nobody is left. */
function playPhase(s0: BattleState, style: AutoStyle, decisions?: AiDecision[]): { s: BattleState; log: Command[] } {
  let s = s0;
  let last: Parameters<typeof updatePhase>[4];
  const log: Command[] = [];
  const st: AutoStyle = { ...STANDARD_STYLE, ...style };
  for (let i = 0; i < 12; i++) {
    if (st.focusFire) {
      const p = updatePhase(data, s, st, st.phase, last);
      if (p) st.phase = p;
    }
    const cmd = autoCommand(data, s, st, decisions ? (d) => void decisions.push(d) : undefined);
    if (cmd.type === 'endPhase') break;
    const r = applyCommand(data, s, cmd);
    s = r.state;
    last = r.events;
    log.push(cmd);
  }
  return { s, log };
}
const alive = (s: BattleState, id: string) => !unit(s, id).downed && unit(s, id).hp > 0;
const ctx: DescribeContext = { unit: () => undefined, maxHp: () => 1, text: () => undefined, itemDef: () => undefined };

describe('focus fire', () => {
  it('the group finishes both foes where the units on their own leave one wounded', () => {
    const hp = { lab_a: 20, lab_b: 40 };
    const off = playPhase(scenario('ai-tactics-focus', hp), {});
    expect(alive(off.s, 'lab_a')).toBe(false);
    expect(alive(off.s, 'lab_b')).toBe(true); // wounded, three hits went into the first foe's last HP and the rest into the second
    const on = playPhase(scenario('ai-tactics-focus', hp), { focusFire: 1 });
    expect(alive(on.s, 'lab_a') || alive(on.s, 'lab_b')).toBe(false);
  });

  it('no hit is wasted on a foe that is already finished: the rest of the damage goes to the other foe', () => {
    const hp = { lab_a: 40, lab_b: 40 };
    const off = playPhase(scenario('ai-tactics-focus', hp), {});
    const on = playPhase(scenario('ai-tactics-focus', hp), { focusFire: 1 });
    expect(alive(off.s, 'lab_a')).toBe(false);
    expect(alive(on.s, 'lab_a')).toBe(false);
    expect(unit(off.s, 'lab_b').hp).toBe(40); // everybody piled onto the first foe
    expect(unit(on.s, 'lab_b').hp).toBeLessThan(40);
  });

  it('a unit that can kill alone acts first, ahead of the order of the roster', () => {
    const s = scenario('ai-tactics-focus', { lab_a: 12, lab_b: 50 });
    const phase = planPhase(data, s, {});
    expect(phase.solo.length).toBeGreaterThan(0);
    const roster = rosterFor(data, s, { ...STANDARD_STYLE, focusFire: 1, phase });
    expect(roster[0]!.uid).toBe(phase.solo[0]);
    expect(s.units[0]!.uid).not.toBe(phase.solo[0]); // the old order would have started with another unit
    // the killer's own command is the kill of its target
    const first = autoCommand(data, s, { focusFire: 1, phase });
    expect(first).toMatchObject({ type: 'act', unit: phase.solo[0], action: { kind: 'attack', target: phase.focus[phase.solo[0]!] } });
  });

  it('the softener acts before the finisher, the group shares one target', () => {
    const s = scenario('ai-tactics-focus', { lab_a: 30, lab_b: 60 });
    const phase = planPhase(data, s, {});
    const team = phase.groups['lab_a'] ?? phase.groups['lab_b']!;
    expect(team.length).toBeGreaterThanOrEqual(2);
    const target = phase.focus[team[0]!]!;
    expect(team.every((u) => phase.focus[u] === target)).toBe(true);
    // the order lists the team in their act order
    const order = phase.order.filter((u) => team.includes(u));
    expect(order).toEqual(team);
  });

  it('replans after a kill only; a plan of the turn is kept otherwise', () => {
    const s = scenario('ai-tactics-focus', { lab_a: 12, lab_b: 50 });
    const style: AutoStyle = { ...STANDARD_STYLE, focusFire: 1 };
    const plan = updatePhase(data, s, style, undefined, undefined)!;
    expect(plan.turn).toBe(s.turn);
    expect(updatePhase(data, s, style, plan, [{ t: 'moved', unit: 'x', path: [] }] as never)).toBe(plan);
    expect(updatePhase(data, s, style, plan, [{ t: 'died', unit: 'lab_a' }])).not.toBe(plan);
    expect(updatePhase(data, s, { ...STANDARD_STYLE }, plan, undefined)).toBeUndefined(); // knob off: no plan at all
  });

  it('a call without a plan gives the same command as one with the plan autoplay built', () => {
    const s = scenario('ai-tactics-focus', { lab_a: 48, lab_b: 40 });
    const style: AutoStyle = { ...STANDARD_STYLE, focusFire: 1 };
    const alone = autoCommand(data, s, style);
    const withPlan = autoCommand(data, s, { ...style, phase: updatePhase(data, s, style, undefined, undefined) });
    expect(alone).toEqual(withPlan);
  });

  it('a unit that must survive gets no focus bonus', () => {
    const s = scenario('ai-tactics-focus', { lab_a: 48, lab_b: 40 });
    const decisions: AiDecision[] = [];
    playPhase(s, { focusFire: 1 }, decisions);
    const lord = decisions.find((d) => d.unit === unit(s, 'lucan').uid && d.kind === 'attack');
    if (lord) expect(lord.parts?.focus).toBeUndefined();
  });

  it('the trace says who finishes the shared target, in German', () => {
    const decisions: AiDecision[] = [];
    playPhase(scenario('ai-tactics-focus', { lab_a: 30, lab_b: 60 }), { focusFire: 1 }, decisions);
    const focused = decisions.filter((d) => d.tags?.includes('focus'));
    expect(focused.length).toBeGreaterThanOrEqual(1);
    for (const d of focused) {
      expect(d.tags!.some((t) => t.startsWith('focus-by:'))).toBe(true);
      expect(d.parts!.focus).toBeGreaterThan(0);
      const text = describeDecision(d, ctx).join('\n');
      expect(text).toContain('Gemeinsames Ziel');
      expect(text).toContain('den letzten Schlag');
    }
  });

  it('knob off: no focus part, no tag', () => {
    const decisions: AiDecision[] = [];
    playPhase(scenario('ai-tactics-focus', { lab_a: 48, lab_b: 40 }), {}, decisions);
    expect(decisions.some((d) => d.tags?.some((t) => t.startsWith('focus')) || d.parts?.focus !== undefined)).toBe(false);
  });
});

describe('danger by damage', () => {
  const lord = (s: BattleState) => unit(s, 'lucan');
  const dangerOf = (s: BattleState, model: 'count' | 'damage') => unitDanger(data, s, lord(s), { ...STANDARD_STYLE, dangerModel: model }, new Map([['all', 1]]));
  const lordMove = (s: BattleState, model: 'count' | 'damage') => {
    for (let i = 0; i < 4; i++) {
      const cmd = autoCommand(data, s, { dangerModel: model });
      if (cmd.type === 'act' && cmd.unit === lord(s).uid) return cmd;
      s = applyCommand(data, s, cmd).state;
    }
    throw new Error('the lord did not act');
  };

  it('the count model keeps the shared map, the damage model builds one for the unit', () => {
    const s = scenario('ai-tactics-danger', { lucan: 14 });
    const all = new Map([['all', 1]]);
    expect(unitDanger(data, s, lord(s), { ...STANDARD_STYLE }, all)).toBe(all);
    const map = dangerOf(s, 'damage');
    expect(map).not.toBe(all);
    // weights are fractions of a foe (damage against the lord's HP), not heads
    const lethal = data.balance.simulation.player.lethalDanger;
    expect([...map.values()].some((v) => v > 0 && v < lethal && !Number.isInteger(v))).toBe(true);
  });

  it('a tile where the foes together could kill the lord counts as lethal; for anybody else it does not', () => {
    const s = scenario('ai-tactics-danger', { lucan: 14 });
    lord(s).lastStandUsed = true; // a lord with a ready last stand is not about to die (next test); once used he counts like any unit at 1 HP
    const lethal = data.balance.simulation.player.lethalDanger;
    expect(dangerOf(s, 'damage').get(`${lord(s).pos![0]},${lord(s).pos![1]}`)).toBeGreaterThanOrEqual(lethal);
    const other = structuredClone(s);
    lord(other).flags = lord(other).flags.filter((f) => f !== 'mustSurvive');
    expect(Math.max(...dangerOf(other, 'damage').values())).toBeLessThan(lethal);
  });

  it('a lord with a ready last stand has no lethal tile (easy, normal); on hard, where there is no stand, the same tile is lethal', () => {
    const lethal = data.balance.simulation.player.lethalDanger;
    const s = scenario('ai-tactics-danger', { lucan: 14 });
    s.settings.difficulty = 'normal';
    delete lord(s).lastStandUsed;
    expect(Math.max(...dangerOf(s, 'damage').values())).toBeLessThan(lethal);
    s.settings.difficulty = 'hard';
    expect(dangerOf(s, 'damage').get(`${lord(s).pos![0]},${lord(s).pos![1]}`)).toBeGreaterThanOrEqual(lethal);
  });

  it('sleeping trigger foes count where they would wake: a hostile in their radius makes them as dangerous as awake foes', () => {
    const awake = scenario('ai-tactics-danger', { lucan: 14 });
    const asleepS = structuredClone(awake);
    for (const o of awake.units.filter((x) => x.team === 'enemy')) o.ai = { profile: 'aggressive' };
    for (const o of asleepS.units.filter((x) => x.team === 'enemy')) o.ai = { profile: 'trigger', radius: 99, then: 'aggressive' };
    const a = dangerOf(awake, 'damage');
    const b = dangerOf(asleepS, 'damage');
    expect([...b.entries()].sort()).toEqual([...a.entries()].sort());
    // out of every radius they stay put: no tile outside their static reach is threatened
    const far = structuredClone(asleepS);
    for (const o of far.units.filter((x) => x.team === 'enemy')) o.ai = { profile: 'trigger', radius: 0, then: 'aggressive' };
    expect(dangerOf(far, 'damage').size).toBeLessThan(b.size);
  });

  it('the lord does not end his move on a tile where the foes could kill him when a safer one exists', () => {
    const s = scenario('ai-tactics-danger', { lucan: 14 });
    lord(s).lastStandUsed = true;
    const lethal = data.balance.simulation.player.lethalDanger;
    const map = dangerOf(s, 'damage');
    const risk = (p: readonly [number, number] | number[]) => map.get(`${p[0]},${p[1]}`) ?? 0;
    const counted = lordMove(s, 'count');
    expect(risk(counted.to)).toBeGreaterThanOrEqual(lethal); // stays where all three reach him
    const decisions: AiDecision[] = [];
    const cmd = (() => {
      let t = s;
      for (let i = 0; i < 4; i++) {
        const c = autoCommand(data, t, { dangerModel: 'damage' }, (d) => void decisions.push(d));
        if (c.type === 'act' && c.unit === lord(t).uid) return c;
        t = applyCommand(data, t, c).state;
      }
      throw new Error('no move');
    })();
    expect(risk(cmd.to)).toBeLessThan(lethal);
    const why = decisions[decisions.length - 1]!;
    expect(why.tags).toContain('danger:damage');
    expect(why.tags!.some((t) => t.startsWith('danger-top:'))).toBe(true);
    const text = describeDecision(why, ctx).join('\n');
    expect(text).toContain('erwartetem Schaden');
  });

  it('every move of the damage model says how dangerous the tile it ends on really is', () => {
    const decisions: AiDecision[] = [];
    const s = scenario('ai-tactics-terrain');
    for (let i = 0; i < 4; i++) {
      const cmd = autoCommand(data, s, { dangerModel: 'damage' }, (d) => void decisions.push(d));
      if (cmd.type === 'endPhase') break;
    }
    const moves = decisions.filter((d) => d.kind === 'approach');
    expect(moves.length).toBeGreaterThan(0);
    for (const d of moves) {
      expect(d.tags!.some((t) => /^danger:\d/.test(t))).toBe(true);
      expect(describeDecision(d, ctx).join(' ')).toContain('Gefahrengrenze');
    }
  });

  it('count mode is unchanged: the same command with and without the knob spelled out', () => {
    const s = scenario('ai-tactics-danger', { lucan: 14 });
    expect(autoCommand(data, s, { dangerModel: 'count' })).toEqual(autoCommand(data, s));
  });
});

describe('terrain tie-break', () => {
  /** brenna's move in the scenario after the others have moved (the scenario has no danger on her way). */
  const brenna = (terrain: number, decisions?: AiDecision[]) => {
    let s = scenario('ai-tactics-terrain');
    for (let i = 0; i < 6; i++) {
      const cmd = autoCommand(data, s, { terrain }, decisions ? (d) => void decisions.push(d) : undefined);
      if (cmd.type === 'act' && cmd.unit === unit(s, 'brenna').uid) return { s, cmd };
      s = applyCommand(data, s, cmd).state;
    }
    throw new Error('brenna did not act');
  };
  const bonusOf = (s: BattleState, terrain: number) => tileBonus({ data, s, u: unit(s, 'brenna'), style: { ...STANDARD_STYLE, terrain }, dests: [], danger: new Map(), hpPct: 100, vip: false, enemies: [] });

  it('among equally near tiles the unit takes the one with better ground or a chokepoint, and says so', () => {
    const off = brenna(0);
    const decisions: AiDecision[] = [];
    const on = brenna(1, decisions);
    expect(on.cmd).not.toEqual(off.cmd);
    const bonus = bonusOf(on.s, 1)!;
    const to = (c: typeof on.cmd) => (c as { to: [number, number] }).to;
    expect(bonus(to(on.cmd))).toBeGreaterThan(bonus(to(off.cmd)));
    const why = decisions[decisions.length - 1]!;
    expect(why.tags).toContain('terrain');
    expect(describeDecision(why, ctx).join('\n')).toContain('Gelände');
  });

  it('a fort or a forest earns more than plain ground, stays below one path step, and 0 means no tie-break', () => {
    const s = scenario('ai-tactics-terrain');
    const bonus = bonusOf(s, 1)!;
    const at: [number, number] = [8, 16];
    const plain = bonus(at);
    s.terrain[at[1] * s.width + at[0]] = 'fort';
    const fort = bonusOf(s, 1)!(at);
    s.terrain[at[1] * s.width + at[0]] = 'forest';
    const forest = bonusOf(s, 1)!(at);
    expect(fort).toBeGreaterThan(plain);
    expect(forest).toBeGreaterThan(plain);
    expect(fort).toBeGreaterThan(forest);
    expect(fort).toBeLessThanOrEqual(9);
    expect(bonusOf(s, 0)).toBeUndefined();
    expect(bonusOf(s, 0.5)!(at)).toBeCloseTo(forest / 2);
  });
});

describe('attack on a lethal tile', () => {
  const lord = (s: BattleState) => unit(s, 'lucan');
  const lordCmd = (s: BattleState, style: AutoStyle) => {
    unit(s, 'avatar').acted = true; // the lord decides alone
    for (let i = 0; i < 4; i++) {
      const cmd = autoCommand(data, s, style);
      if (cmd.type === 'act' && cmd.unit === lord(s).uid) return cmd;
      s = applyCommand(data, s, cmd).state;
    }
    return undefined;
  };
  const attacks = (c: ReturnType<typeof lordCmd>, id: string) => c?.type === 'act' && c.action.kind === 'attack' && c.action.target === id;

  it('the blow that finishes the foe next to him is taken: that foe no longer counts at the attack tile', () => {
    const s = scenario('ai-tactics-lethal', { lucan: 9, lab_a: 1, lab_b: 60 });
    const cmd = lordCmd(s, { dangerModel: 'damage' });
    expect(attacks(cmd, 'lab_a')).toBe(true);
  });

  it('a lord who is not finishing the only foe that could kill him takes no attack on a lethal tile', () => {
    const s = scenario('ai-tactics-lethal', { lucan: 4, lab_a: 60, lab_b: 60 });
    const cmd = lordCmd(s, { dangerModel: 'damage' });
    expect(attacks(cmd, 'lab_a')).toBe(false);
  });
});

describe('phase cache', () => {
  it('the plan cached for a state depends on the style flags: two styles on one state do not share it', () => {
    const s = scenario('ai-tactics-focus', { lab_a: 20, lab_b: 40 });
    const first = (style: AutoStyle) => autoCommand(data, s, { ...style, focusFire: 1 });
    const a = first({ finishDowned: 'prefer', dangerAware: true });
    const b = first({ finishDowned: 'never', dangerAware: false });
    const fresh = autoCommand(data, structuredClone(s), { focusFire: 1, finishDowned: 'never', dangerAware: false });
    expect(b).toEqual(fresh); // the second call does not get the plan of the first
    expect(a.type).toBe('act');
  });
});

describe('stalled phases', () => {
  it('the optimizer on prologue (easy, seed 1) no longer waits out the turn limit behind a foe that holds its post', { timeout: 30000 }, () => {
    const camp = campaignAt(data, 1, 'prologue', 'easy', 'standard');
    const level = nodeLevel(data, camp, findNode(data, 'prologue')!);
    for (const u of camp.roster) while (u.level < level) levelUp(data, u, camp.rng);
    const start = beginBattle(data, camp, 'prologue', camp.roster.map((u) => u.id)).state;
    const r = autoplay(data, start, 2000, simProfile(data, 'optimizer')!.battle);
    expect(r.stopped).toBe('outcome');
  });
});
