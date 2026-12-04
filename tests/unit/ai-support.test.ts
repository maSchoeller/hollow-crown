import { beforeAll, describe, expect, it } from 'vitest';
import { loadContentFromDisk } from '../../src/content/node';
import {
  applyCommand,
  autoCommand,
  computeStats,
  destinations,
  fireArea,
  posKey,
  reachable,
  threatTiles,
  type AiDecision,
  type BattleState,
  type BattleUnit,
  type Command,
  type GameData,
} from '../../src/core';
import { STANDARD_STYLE, type AutoStyle, type UnitCtx } from '../../src/core/ai/autoCtx';
import { pursueStep, supportAtEnd, supportPlans } from '../../src/core/ai/autoSupport';
import { describeDecision, type DescribeContext } from '../../src/lab/describe';
import { labState } from '../fixtures/lab';

// The support track of the simulated player (knobs staves, spells, aim, support, hitAndRun, items, allyHeal): one small lab scenario per
// behaviour; every command a knob makes is also applied, so "legal by construction" is checked against the game's own validation.
let data: GameData;
beforeAll(() => {
  data = loadContentFromDisk().data;
});

const scenario = (name: string): BattleState => structuredClone(labState(data, name).state);
const unit = (s: BattleState, id: string): BattleUnit => s.units.find((u) => u.id === id)!;
/** Only the named player units may act: everybody else on the player's side has acted already. */
const only = (s: BattleState, ...ids: string[]): BattleState => {
  for (const u of s.units) if (u.team === 'player') u.acted = !ids.includes(u.id);
  return s;
};
const calm = (s: BattleState): BattleState => {
  s.units = s.units.filter((u) => u.team !== 'enemy');
  return s;
};
const hurt = (s: BattleState, id: string, hp: number): void => void (unit(s, id).hp = hp);
const full = (s: BattleState, id: string): void => void (unit(s, id).hp = computeStats(data, unit(s, id)).maxHp);
const act = (c: Command) => (c.type === 'act' ? c.action : undefined);
const legal = (s: BattleState, c: Command): Command => {
  expect(() => applyCommand(data, s, c)).not.toThrow();
  return c;
};
const decisions = (s: BattleState, style: AutoStyle): { cmd: Command; why: AiDecision[] } => {
  const why: AiDecision[] = [];
  const cmd = autoCommand(data, s, style, (d) => void why.push(d));
  return { cmd, why };
};
const ctxOf = (s: BattleState, u: BattleUnit, style: AutoStyle): UnitCtx => ({
  data,
  s,
  u,
  style: { ...STANDARD_STYLE, ...style },
  dests: destinations(s, u, reachable(data, s, u)),
  danger: new Map(),
  hpPct: (u.hp * 100) / computeStats(data, u).maxHp,
  vip: false,
  enemies: s.units.filter((o) => o.team === 'enemy'),
});
const tgt = (c: Command) => (act(c) as { target?: string } | undefined)?.target;

describe('staves', () => {
  it('heals the most hurt ally in range, not the nearest or the first', () => {
    const s = calm(only(scenario('ai-support-staff'), 'liora'));
    const { cmd, why } = decisions(s, { staves: true });
    expect(act(cmd)?.kind).toBe('staff');
    expect(tgt(legal(s, cmd))).toBe(unit(s, 'tobin').uid); // 4 of 22 HP before 12 of 28
    expect(why[0]).toMatchObject({ kind: 'staff', target: unit(s, 'tobin').uid });
    expect(why[0]!.note).toMatch(/^hp \d+% < 70%, heals \d+$/);
  });

  it('with the knob off the healer does not heal', () => {
    const s = calm(only(scenario('ai-support-staff'), 'liora'));
    expect(act(autoCommand(data, s))?.kind).not.toBe('staff');
    expect(act(autoCommand(data, s, { staves: false }))?.kind).not.toBe('staff');
  });

  it('does not heal an ally at full health, nor one above staffHealBelow', () => {
    const s = calm(only(scenario('ai-support-staff'), 'liora'));
    full(s, 'tobin');
    full(s, 'brenna');
    expect(act(autoCommand(data, s, { staves: true }))?.kind).not.toBe('staff');
    full(s, 'tobin');
    hurt(s, 'brenna', 20); // 71 % of 28
    expect(act(autoCommand(data, s, { staves: true }))?.kind).not.toBe('staff');
    hurt(s, 'brenna', 12);
    expect(tgt(autoCommand(data, s, { staves: true, staffHealBelow: 40 }))).not.toBe(unit(s, 'brenna').uid); // 43 % is above 40
    expect(tgt(autoCommand(data, s, { staves: true, staffHealBelow: 50 }))).toBe(unit(s, 'brenna').uid);
  });

  it('a healer keeps out of reach of three foes: no heal from a tile they threaten, the safe heal still happens', () => {
    const s = only(scenario('ai-support-staff'), 'liora');
    // the most hurt ally (tobin) stands in the middle of the foes' reach: every tile that reaches him is threatened more than the healer accepts
    const why: AiDecision[] = [];
    const first = autoCommand(data, s, { staves: true }, (d) => void why.push(d));
    expect(tgt(first)).toBe(unit(s, 'brenna').uid); // the next best, healed from a tile outside their reach
    expect(why[0]!.kind).toBe('staff');
    const alone = structuredClone(s);
    full(alone, 'brenna');
    expect(act(autoCommand(data, alone, { staves: true }))?.kind).not.toBe('staff');
  });
});

describe('spells', () => {
  const fireOn = (s: BattleState, at: [number, number]) => new Set(fireArea(data, s, at).map(posKey));

  it('casts fire on a cluster of three foes and never lights its own units', () => {
    const s = only(scenario('ai-support-cast'), 'ysolde');
    const { cmd, why } = decisions(s, { spells: true });
    const a = act(cmd) as { kind: string; at: [number, number] };
    expect(a.kind).toBe('cast');
    legal(s, cmd);
    const area = fireOn(s, a.at);
    const foes = s.units.filter((u) => u.team === 'enemy' && area.has(posKey(u.pos!)));
    expect(foes.length).toBeGreaterThanOrEqual(2); // ai.castMinTargets
    expect(s.units.filter((u) => u.team !== 'enemy' && u.pos && area.has(posKey(u.uid === unit(s, 'ysolde').uid ? (cmd as { to: [number, number] }).to : u.pos))).length).toBe(0);
    expect(why[0]!.kind).toBe('cast');
    expect(why[0]!.note).toMatch(/^fire net=\d+ at \d+,\d+$/);
  });

  it('attacks (or moves) instead when the knob is off', () => {
    const s = only(scenario('ai-support-cast'), 'ysolde');
    expect(act(autoCommand(data, s))?.kind).not.toBe('cast');
  });

  it('two foes with an ally between them are no cluster: net 1, no cast', () => {
    const s = only(scenario('ai-support-cast'), 'ysolde');
    s.units = s.units.filter((u) => u.id !== 'lab_c');
    unit(s, 'lab_a').pos = [9, 15];
    unit(s, 'lab_b').pos = [11, 15];
    unit(s, 'lucan').pos = [10, 15];
    expect(act(autoCommand(data, s, { spells: true }))?.kind).not.toBe('cast');
  });

  it('a sure kill by weapon needs no spell', () => {
    const s = only(scenario('ai-support-cast'), 'ysolde');
    const was = data.balance.ai.castLethalChance;
    data.balance.ai.castLethalChance = 1; // the rule, not the number: any chance to kill counts as sure
    try {
      for (const id of ['lab_a', 'lab_b', 'lab_c']) hurt(s, id, 1);
      expect(act(autoCommand(data, s, { spells: true }))?.kind).not.toBe('cast');
    } finally {
      data.balance.ai.castLethalChance = was;
    }
  });
});

describe('aim', () => {
  it('shoots from where it stands at a foe beyond its normal range, without walking', () => {
    const s = only(scenario('ai-support-aim'), 'mira');
    const { cmd, why } = decisions(s, { aim: true });
    expect(act(cmd)?.kind).toBe('aim');
    legal(s, cmd);
    expect((cmd as { to: [number, number] }).to).toEqual(unit(s, 'mira').pos);
    expect(tgt(cmd)).toBe(unit(s, 'lab_a').uid);
    expect(why[0]!.kind).toBe('aim');
    expect(why[0]!.parts).toBeDefined();
  });

  it('plays a plain attack with the knob off, and no aim once the unit has moved', () => {
    const s = only(scenario('ai-support-aim'), 'mira');
    expect(act(autoCommand(data, s))?.kind).not.toBe('aim');
    unit(s, 'mira').moved = true;
    expect(act(autoCommand(data, s, { aim: true }))?.kind).not.toBe('aim');
  });
});

describe('rally and command', () => {
  it('the captain rallies unacted allies around his end tile when a fight is near', () => {
    const s = only(scenario('ai-support-rally'), 'lucan', 'brenna', 'tobin', 'varek');
    const lucan = unit(s, 'lucan');
    const rally = supportAtEnd(ctxOf(s, lucan, { support: true }), lucan.pos!);
    expect(act(rally!)?.kind).toBe('rally');
    legal(s, rally!);
    const why: AiDecision[] = [];
    supportAtEnd({ ...ctxOf(s, lucan, { support: true }), explain: (d) => void why.push(d) }, lucan.pos!);
    expect(why[0]).toMatchObject({ kind: 'rally', note: 'allies 3' });
    expect(supportAtEnd(ctxOf(s, lucan, {}), lucan.pos!)).toBeNull(); // knob off
  });

  it('does not rally when he is alone, or when no fight is near', () => {
    const lonely = only(scenario('ai-support-rally'), 'lucan');
    expect(supportAtEnd(ctxOf(lonely, unit(lonely, 'lucan'), { support: true }), unit(lonely, 'lucan').pos!)).toBeNull();
    const peace = calm(only(scenario('ai-support-rally'), 'lucan', 'brenna', 'tobin', 'varek'));
    expect(supportAtEnd(ctxOf(peace, unit(peace, 'lucan'), { support: true }), unit(peace, 'lucan').pos!)).toBeNull();
  });

  it('the tactician gives a spent ally another action when its next attack is worth it', () => {
    const s = only(scenario('ai-support-rally'), 'avatar');
    unit(s, 'lab_a').pos = [7, 15]; // two steps from brenna (8,16), who has acted
    unit(s, 'lab_a').hp = 3;
    const avatar = unit(s, 'avatar');
    const plans = supportPlans(ctxOf(s, avatar, { support: true }));
    const cmdPlans = plans.filter((p) => p.action.kind === 'command');
    expect(cmdPlans.length).toBeGreaterThan(0);
    expect(cmdPlans.every((p) => (p.action as { target: string }).target === unit(s, 'brenna').uid || s.units.find((u) => u.uid === (p.action as { target: string }).target)!.acted)).toBe(true);
    const { cmd, why } = decisions(s, { support: true });
    expect(act(cmd)?.kind).toBe('command');
    legal(s, cmd);
    expect(why[0]).toMatchObject({ kind: 'command' });
    // without the knob, or when nobody has acted, no command plan
    expect(supportPlans(ctxOf(s, avatar, {})).length).toBe(0);
    const fresh = scenario('ai-support-rally');
    expect(supportPlans(ctxOf(fresh, unit(fresh, 'avatar'), { support: true })).filter((p) => p.action.kind === 'command')).toHaveLength(0);
  });
});

describe('cheer', () => {
  it('the minstrel cheers the comrade with the best attack to come, and the command is legal', () => {
    const s = only(scenario('ai-support-cheer'), 'jory', 'lucan', 'brenna', 'tobin');
    const jory = unit(s, 'jory');
    const why: AiDecision[] = [];
    const cheer = supportAtEnd({ ...ctxOf(s, jory, { support: true }), explain: (d) => void why.push(d) }, jory.pos!);
    expect(act(cheer!)?.kind).toBe('cheer');
    legal(s, cheer!);
    expect(why[0]).toMatchObject({ kind: 'cheer' });
    expect(why[0]!.note).toMatch(/^score \d+/);
    // knob off: nothing
    expect(supportAtEnd(ctxOf(s, jory, {}), jory.pos!)).toBeNull();
  });

  it('cheers nobody when nobody has anything to hit', () => {
    const s = calm(only(scenario('ai-support-cheer'), 'jory', 'lucan', 'brenna', 'tobin'));
    const jory = unit(s, 'jory');
    expect(supportAtEnd(ctxOf(s, jory, { support: true }), jory.pos!)).toBeNull();
  });
});

describe('integration: support and danger', () => {
  it('a unit that must survive gives no command from a threatened tile, a free one does when the threat is within its limit', () => {
    const s = only(scenario('ai-support-rally'), 'avatar');
    unit(s, 'lab_a').pos = [7, 15];
    unit(s, 'lab_a').hp = 3;
    const avatar = unit(s, 'avatar');
    const base = ctxOf(s, avatar, { support: true });
    const everywhere = new Map(base.dests.map((d) => [posKey(d), 1] as [string, number]));
    const calmCmd = supportPlans(base).filter((p) => p.action.kind === 'command');
    expect(calmCmd.length).toBeGreaterThan(0);
    expect(supportPlans({ ...base, danger: everywhere, vip: true }).filter((p) => p.action.kind === 'command')).toHaveLength(0);
    expect(supportPlans({ ...base, danger: everywhere }).filter((p) => p.action.kind === 'command').length).toBeGreaterThan(0);
  });
});

describe('integration: support and sleepers', () => {
  it('a unit that must survive does not walk to a command tile inside the wake radius of a sleeping foe; a free one does', () => {
    const s = only(scenario('ai-support-rally'), 'avatar');
    unit(s, 'lab_a').pos = [7, 15];
    unit(s, 'lab_a').hp = 3;
    unit(s, 'lab_a').ai = { profile: 'trigger', radius: 9 };
    const base = ctxOf(s, unit(s, 'avatar'), { support: true });
    expect(supportPlans({ ...base, vip: true }).filter((p) => p.action.kind === 'command')).toHaveLength(0);
    expect(supportPlans(base).filter((p) => p.action.kind === 'command').length).toBeGreaterThan(0);
  });
});

describe('allyHeal', () => {
  const brenna = (s: BattleState) => unit(s, 'brenna');
  const tobin = (s: BattleState) => unit(s, 'tobin');

  it('hands a potion to a hurt neighbour who has none, once, and the neighbour then drinks it', () => {
    let s = only(scenario('ai-support-give'), 'brenna');
    const { cmd, why } = decisions(s, { allyHeal: true });
    expect(cmd).toMatchObject({ type: 'trade', unit: brenna(s).uid, with: tobin(s).uid });
    expect(why[0]).toMatchObject({ kind: 'give', target: tobin(s).uid });
    s = applyCommand(data, s, legal(s, cmd)).state;
    expect(tobin(s).bag.some((i) => i.def === 'vulnerary')).toBe(true);
    expect(brenna(s).bag.some((i) => i.def === 'vulnerary')).toBe(false);
    expect(autoCommand(data, s, { allyHeal: true }).type).not.toBe('trade'); // no loop: the free trade is spent
    // the neighbour drinks it on its own turn
    const next = only(s, 'tobin');
    expect(act(autoCommand(data, next, { allyHeal: true }))).toMatchObject({ kind: 'item' });
  });

  it('knob off, healthy neighbour, neighbour with a potion or a full bag: no hand-over', () => {
    const base = only(scenario('ai-support-give'), 'brenna');
    expect(autoCommand(data, base).type).not.toBe('trade');
    const well = structuredClone(base);
    full(well, 'tobin');
    expect(autoCommand(data, well, { allyHeal: true }).type).not.toBe('trade');
    const has = structuredClone(base);
    tobin(has).bag.push({ ...structuredClone(brenna(has).bag.find((i) => i.def === 'vulnerary')!), uid: 'second_potion' });
    expect(autoCommand(data, has, { allyHeal: true }).type).not.toBe('trade');
    const bagFull = structuredClone(base);
    const salve = { ...structuredClone(brenna(bagFull).bag.find((i) => i.def === 'vulnerary')!), def: 'remedy_salve' };
    tobin(bagFull).bag = [0, 1, 2].map((n) => ({ ...salve, uid: `salve_${n}` }));
    expect(autoCommand(data, bagFull, { allyHeal: true }).type).not.toBe('trade');
  });

  it('a hurt giver drinks the potion itself instead of handing it over', () => {
    const s = only(scenario('ai-support-give'), 'brenna');
    hurt(s, 'brenna', 5);
    const c = autoCommand(data, s, { allyHeal: true });
    expect(act(c)?.kind).toBe('item');
  });
});

describe('items', () => {
  it('throws a bomb at a foe it kills for sure, not at a healthy one', () => {
    const s = only(scenario('ai-support-items'), 'tobin');
    hurt(s, 'lab_a', 6);
    const { cmd, why } = decisions(s, { items: true });
    expect(act(cmd)).toMatchObject({ kind: 'item', target: unit(s, 'lab_a').uid });
    legal(s, cmd);
    expect(why[0]!.note).toBe('bomb kills hp 6');
    const healthy = only(scenario('ai-support-items'), 'tobin');
    expect(act(autoCommand(data, healthy, { items: true }))?.kind).not.toBe('item');
    expect(act(autoCommand(data, s))?.kind).not.toBe('item'); // knob off
  });

  it('drinks the salve when burning under threat, and not without a threat', () => {
    const s = only(scenario('ai-support-items'), 'tobin');
    unit(s, 'tobin').status = [{ id: 'burning', turns: 2 } as BattleUnit['status'][number]];
    const { cmd, why } = decisions(s, { items: true });
    const item = unit(s, 'tobin').bag.find((i) => i.def === 'remedy_salve')!;
    expect(act(cmd)).toMatchObject({ kind: 'item', item: item.uid });
    legal(s, cmd);
    expect(why[0]!.note).toBe('cure burning');
    expect(act(autoCommand(data, s))?.kind).not.toBe('item'); // knob off
    const quiet = calm(only(scenario('ai-support-items'), 'tobin'));
    unit(quiet, 'tobin').status = structuredClone(unit(s, 'tobin').status);
    expect(act(autoCommand(data, quiet, { items: true }))?.kind).not.toBe('item');
  });
});

describe('hitAndRun', () => {
  it('follows up to a strictly safer tile after the attack, and not at all when none is safer', () => {
    let s = only(scenario('ai-support-pursue'), 'varek');
    hurt(s, 'lab_a', 1);
    const first = autoCommand(data, s, { hitAndRun: true });
    expect(act(first)?.kind).toBe('attack');
    s = applyCommand(data, s, first).state;
    expect(s.pursue).toBeDefined();
    // the hold archer now covers the tile the skirmisher fought from (two tiles east of it)
    const [vx, vy] = unit(s, 'varek').pos!;
    unit(s, 'lab_arch').pos = [vx + 2, vy];
    const why: AiDecision[] = [];
    const follow = pursueStep(data, s, { ...STANDARD_STYLE, hitAndRun: true }, dangerMap(s), (d) => void why.push(d));
    expect(follow).toMatchObject({ type: 'pursue', unit: unit(s, 'varek').uid });
    legal(s, follow!);
    const m = /^danger (\d+) -> (\d+)$/.exec(why[0]!.note!)!;
    expect(Number(m[2])).toBeLessThan(Number(m[1]));
    // knob off: the chance is not taken
    expect(pursueStep(data, s, STANDARD_STYLE, dangerMap(s))).toBeNull();
    // nowhere safer (everything equally calm): no command
    expect(pursueStep(data, s, { ...STANDARD_STYLE, hitAndRun: true }, new Map())).toBeNull();
    // and autoCommand itself issues it
    expect(autoCommand(data, s, { hitAndRun: true }).type).toBe('pursue');
  });
});

describe('protocol text', () => {
  const ctx: DescribeContext = { unit: () => undefined, maxHp: () => 1, text: () => undefined, itemDef: () => undefined };
  const line = (d: AiDecision) => describeDecision(d, ctx).join('\n');

  it('every decision of the track reads in German, notes included', () => {
    const notes: Array<[AiDecision, RegExp]> = [
      [{ kind: 'staff', target: 'x', note: 'hp 40% < 70%, heals 8' }, /LP 40 % unter der Schwelle von 70 %, stellt 8 LP her/],
      [{ kind: 'cast', note: 'fire net=3 at 5,6' }, /auf \(5,6\): 3 Gegner mehr als Gefährten/],
      [{ kind: 'aim', target: 'x', note: 'beyond range' }, /jenseits der normalen Reichweite/],
      [{ kind: 'rally', note: 'allies 3' }, /3 Gefährten in Reichweite/],
      [{ kind: 'command', target: 'x', note: 'ally score 52' }, /Wert 52/],
      [{ kind: 'cheer', target: 'x', note: 'score 31' }, /Wert 31/],
      [{ kind: 'pursue', note: 'danger 3 -> 1' }, /Gefahr 3 auf 1/],
      [{ kind: 'give', target: 'x', note: 'hp 30% < 50%' }, /LP 30 % unter der Schwelle von 50 %/],
      [{ kind: 'item', note: 'bomb kills hp 6' }, /Brandbombe tötet sicher \(Gegner hat 6 LP\)/],
      [{ kind: 'item', note: 'cure burning' }, /Zustand brennend/],
    ];
    for (const [d, re] of notes) expect(line(d)).toMatch(re);
  });
});

/** Threat counts as the dispatcher builds them: every tile a foe can strike this turn (a `hold` foe only from where it stands). */
function dangerMap(s: BattleState): Map<string, number> {
  const out = new Map<string, number>();
  for (const f of s.units.filter((o) => o.team === 'enemy' && o.pos && !o.downed))
    for (const k of threatTiles(data, s, f, f.ai?.profile === 'hold')) out.set(k, (out.get(k) ?? 0) + 1);
  return out;
}
