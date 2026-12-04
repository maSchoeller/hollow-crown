import { beforeAll, describe, expect, it } from 'vitest';
import { loadContentFromDisk } from '../../src/content/node';
import { attackPlans, autoCommand, autoplay, computeStats, STANDARD_STYLE, type AiDecision, type BattleState, type BattleUnit, type GameData, type SideObjectiveDef } from '../../src/core';
import { NO_STEERING, sideChestHunt, sideExplain, sidePlans, sideSteering, sideStates, type SideSteering } from '../../src/core/ai/autoSide';
import { summarizeRuns } from '../../src/lab/balanceStats';
import type { RunRow } from '../../src/lab/balanceTypes';
import { describeDecision, type DescribeContext } from '../../src/lab/describe';
import { labState } from '../fixtures/lab';

// Simulated player, knob `sideObjectives` (design research/ai-realism-design.md section 6): per type steering while the objective can
// still be met, give up when it is lost, never at the cost of the main victory. Small lab scenarios, no whole battles.
let data: GameData;

beforeAll(() => {
  data = loadContentFromDisk().data;
});

const ON = { ...STANDARD_STYLE, sideObjectives: true };
const log = () => ({ ...ON, sideLog: {} as Record<string, { tried: boolean; lostAtTurn?: number }> });

/** `data` with the side objectives (and optionally the victory) of a map replaced. */
function patched(mapId: string, side: SideObjectiveDef[], victory?: unknown): GameData {
  const map = data.maps[mapId]!;
  return { ...data, maps: { ...data.maps, [mapId]: { ...map, objectives: { ...map.objectives, side, ...(victory ? { victory } : {}) } } } } as GameData;
}
const side = (id: string, type: SideObjectiveDef['type'], more: Partial<SideObjectiveDef> = {}): SideObjectiveDef => ({ id, type, reward: { gold: 1 }, ...more });
const unit = (s: BattleState, id: string): BattleUnit => s.units.find((u) => u.id === id)!;
/** A copy of `s` in which only `ids` may still act. */
const only = (s: BattleState, ...ids: string[]): BattleState => ({ ...structuredClone(s), units: structuredClone(s.units).map((u) => (u.team === 'player' && !ids.includes(u.id) ? { ...u, acted: true } : u)) });
const decide = (d: GameData, s: BattleState, style = ON): { cmd: ReturnType<typeof autoCommand>; why: AiDecision } => {
  let why!: AiDecision;
  const cmd = autoCommand(d, s, style, (x) => void (why = x));
  return { cmd, why };
};
const ctx: DescribeContext = { unit: () => undefined, maxHp: () => 1, text: () => undefined, itemDef: () => undefined };

describe('knob off: the side objectives change nothing', () => {
  it('neutral steering, no chest hunt, no log', () => {
    const s = labState(data, 'ai-side-villages').state;
    expect(sideSteering(data, s, unit(s, 'lucan'), STANDARD_STYLE)).toBe(NO_STEERING);
    expect(sideChestHunt(data, s, STANDARD_STYLE)).toBe(false);
    const r = autoplay(data, s, 3, { ...STANDARD_STYLE });
    expect(r.side).toBeUndefined();
  });
});

describe('visit_villages', () => {
  // defend map: guarding keeps the company at the ward while a foe is within `ai.wardGuardRadius` (8) of it
  const defend = () => patched('golden_m1_1', [side('s_v', 'visit_villages')], { type: 'defend', unit: 'lucan', turns: 8 });
  const scene = (foeAt: [number, number]) => {
    const s = structuredClone(labState(data, 'ai-side-villages').state);
    unit(s, 'lab_far').pos = foeAt;
    return s;
  };

  it('a spare unit leaves the ward for a village while the foes are still far from the ward', () => {
    const d = defend();
    const s = scene([6, 7]); // 7 tiles from the ward at [6,14]: guarding (radius 8), but calm (5)
    unit(s, 'tobin').pos = [3, 12];
    const go = sideSteering(d, s, unit(s, 'tobin'), ON);
    expect(go.ignoreGuard).toBe(true);
    expect(go.errandDanger).toBe(d.balance.simulation.player.sideDanger);
    expect(go.marks).toEqual([{ id: 's_v', what: 'village' }]);
    // a foe near the ward: the errand waits
    const near = scene([6, 11]);
    unit(near, 'tobin').pos = [3, 12];
    expect(sideSteering(d, near, unit(near, 'tobin'), ON)).toBe(NO_STEERING);
    // nobody else stays at the ward: the errand waits as well
    const bare = scene([6, 7]);
    unit(bare, 'tobin').pos = [3, 12];
    unit(bare, 'mira').pos = [14, 18];
    unit(bare, 'avatar').pos = [14, 19];
    expect(sideSteering(d, bare, unit(bare, 'tobin'), ON)).toBe(NO_STEERING);
  });

  it('the knob changes what the spare unit does: it walks to the village instead of staying at the ward', () => {
    const d = defend();
    const s = only(scene([6, 7]), 'tobin');
    unit(s, 'tobin').pos = [5, 16];
    const village = d.maps['golden_m1_1']!.objects.find((o) => o.id === 'v_shore')!.at;
    const off = decide(d, s, STANDARD_STYLE);
    const on = decide(d, s, ON);
    const to = (c: ReturnType<typeof autoCommand>) => (c.type === 'act' ? c.to : [99, 99]);
    const gap = (c: ReturnType<typeof autoCommand>) => Math.abs(to(c)[0]! - village[0]) + Math.abs(to(c)[1]! - village[1]);
    expect(gap(on.cmd)).toBeLessThan(gap(off.cmd));
    expect(on.why.tags).toContain('side:s_v:village');
    expect(off.why.tags ?? []).not.toContain('side:s_v:village');
  });

  it('the steering is only for the unit nearest to a village and never for a lord who must survive', () => {
    const d = patched('golden_m1_1', [side('s_v', 'visit_villages')]);
    const s = scene([12, 2]);
    unit(s, 'tobin').pos = [3, 12];
    expect(sideSteering(d, s, unit(s, 'tobin'), ON).marks.map((m) => m.what)).toEqual(['village']);
    expect(sideSteering(d, s, unit(s, 'lucan'), ON)).toBe(NO_STEERING);
    // the only house left has a foe next to it: left to the fight
    for (const o of s.objects) if (o.id !== 'v_shore') o.state = 'visited';
    unit(s, 'lab_far').pos = [3, 10];
    expect(sideSteering(d, structuredClone(s), unit(s, 'tobin'), ON)).toBe(NO_STEERING);
  });

  it('lost when a house is razed, done when all are visited', () => {
    const d = patched('golden_m1_1', [side('s_v', 'visit_villages')]);
    const s = scene([12, 2]);
    expect(sideStates(d, s)[0]!.status).toBe('open');
    const razed = structuredClone(s);
    razed.objects.find((o) => o.type === 'village')!.state = 'razed';
    expect(sideStates(d, razed)[0]!.status).toBe('lost');
    const all = structuredClone(s);
    all.stats.villagesVisited = d.maps['golden_m1_1']!.objects.filter((o) => o.type === 'village').map((o) => o.id);
    expect(sideStates(d, all)[0]!.status).toBe('done');
    expect(sideSteering(d, all, unit(all, 'tobin'), ON)).toBe(NO_STEERING);
  });
});

describe('open_chests', () => {
  it('the knob sends the scout to the chest; without it the scout does not hunt', () => {
    const s = labState(data, 'ai-side-chests').state;
    const one = only(s, 'fenn');
    expect(sideChestHunt(data, one, ON)).toBe(true);
    const off = decide(data, one, STANDARD_STYLE);
    const on = decide(data, one, ON);
    const target = [1, 10];
    const dist = (p: readonly number[]) => Math.abs(p[0]! - target[0]!) + Math.abs(p[1]! - target[1]!);
    const to = (c: ReturnType<typeof autoCommand>) => (c.type === 'act' ? c.to : unit(one, 'fenn').pos!);
    expect(dist(to(on.cmd))).toBeLessThan(dist(to(off.cmd)));
    expect(on.why.tags?.some((t) => t.startsWith('side:') && t.endsWith(':chest'))).toBe(true);
    expect(off.why.tags?.some((t) => t.startsWith('side:'))).toBeFalsy();
  });

  it('a goal map keeps the goal unit on its way; the objective is lost when a chest is buried', () => {
    const s = labState(data, 'ai-side-chests').state;
    expect(sideSteering(data, s, unit(s, 'avatar'), ON)).toBe(NO_STEERING);
    const buried = structuredClone(s);
    const chest = buried.objects.find((o) => o.type === 'chest')!;
    const rock = Object.keys(data.terrain).find((id) => data.terrain[id]!.cost.foot == null)!;
    buried.terrain[chest.at[1] * buried.width + chest.at[0]] = rock as never;
    expect(sideStates(data, buried).find((x) => x.def.type === 'open_chests')!.status).toBe('lost');
    expect(sideChestHunt(data, buried, ON)).toBe(false);
  });

  it('never hunts on an escort map, and pauses on a defend map while the ward is threatened', () => {
    const s = labState(data, 'ai-side-chests').state;
    expect(sideChestHunt(patched('golden_m1_3', [side('s_c', 'open_chests')], { type: 'escort', unit: 'fenn', area: { rect: [0, 0, 1, 1] } }), s, ON)).toBe(false);
    const d = patched('golden_m1_3', [side('s_c', 'open_chests')], { type: 'defend', unit: 'lucan', turns: 8 });
    expect(sideChestHunt(d, s, ON)).toBe(true);
    const threatened = structuredClone(s);
    threatened.units.push({ ...structuredClone(unit(s, 'lucan')), uid: 'x1', id: 'x1', team: 'enemy', pos: [unit(s, 'lucan').pos![0], unit(s, 'lucan').pos![1] - 2] } as BattleUnit);
    expect(sideChestHunt(d, threatened, ON)).toBe(false);
  });
});

describe('no_downs', () => {
  it('raises the retreat and potion thresholds until somebody falls, then plays as normal', () => {
    const s = labState(data, 'ai-side-nodowns').state;
    const steer = sideSteering(data, s, unit(s, 'lucan'), ON);
    const p = data.balance.simulation.player.noDowns;
    expect(steer).toMatchObject({ lowHp: p.lowHp, healBelow: p.healBelow, dangerShift: p.dangerShift });
    expect(steer.marks).toEqual([{ id: 's_clean', what: 'careful' }]);
    const fallen = structuredClone(s);
    fallen.stats.downs = 1;
    expect(sideStates(data, fallen).find((x) => x.def.type === 'no_downs')!.status).toBe('lost');
    expect(sideSteering(data, fallen, unit(fallen, 'lucan'), ON).lowHp).toBe(0);
  });

  it('a unit at 70 % counts as hurt with the knob (60 + 15) and is tagged `careful`; at full health it is not', () => {
    const s = only(labState(data, 'ai-side-nodowns').state, 'tobin');
    const t = unit(s, 'tobin');
    const full = decide(data, s, ON);
    expect(full.why.tags?.some((x) => x.endsWith(':careful'))).toBeFalsy();
    t.hp = Math.ceil((computeStats(data, t, { state: s }).maxHp * 70) / 100);
    const hurt = decide(data, s, ON);
    const plain = decide(data, s, STANDARD_STYLE);
    // without the knob 70 % is still healthy; with it the unit plays safe (approach step carries the tag)
    expect(plain.why.tags?.some((x) => x.startsWith('side:'))).toBeFalsy();
    if (hurt.why.kind === 'approach') expect(hurt.why.tags).toContain('side:s_clean:careful');
    expect(['approach', 'wait', 'attack', 'heal']).toContain(hurt.why.kind);
  });

  it('records the attempt and the round it was lost in the run log', () => {
    const s = labState(data, 'ai-side-nodowns').state;
    const style = log();
    autoCommand(data, only(s, 'lucan'), style);
    expect(style.sideLog['s_clean']!.tried).toBe(true);
    expect(style.sideLog['s_clean']!.lostAtTurn).toBeUndefined();
    const fallen = structuredClone(s);
    fallen.stats.downs = 1;
    fallen.turn = 3;
    autoCommand(data, only(fallen, 'lucan'), style);
    expect(style.sideLog['s_clean']!.lostAtTurn).toBe(3);
  });
});

describe('turn_limit', () => {
  const limit = (turns: number, more: SideObjectiveDef[] = []) => patched('golden_m1_1', [side('s_f', 'turn_limit', { turns }), ...more]);

  it('rushes within `slack` rounds of the limit, not before, not after it is missed', () => {
    const d = limit(12);
    const s = labState(data, 'ai-side-villages').state;
    const at = (turn: number) => ({ ...structuredClone(s), turn });
    const slack = d.balance.simulation.player.turnLimit.slack;
    const shift = d.balance.simulation.player.turnLimit.dangerShift;
    expect(sideSteering(d, at(12 - slack - 1), unit(s, 'tobin'), ON).dangerShift).toBe(0);
    const rush = sideSteering(d, at(12 - slack), unit(s, 'tobin'), ON);
    expect(rush.dangerShift).toBe(shift);
    expect(rush.marks).toEqual([{ id: 's_f', what: 'rush' }]);
    expect(sideSteering(d, at(13), unit(s, 'tobin'), ON)).toBe(NO_STEERING); // missed: normal play
    expect(sideStates(d, at(13))[0]!.status).toBe('lost');
  });

  it('drops errands only when the turn limit is listed before them (first listed wins)', () => {
    const s = { ...structuredClone(labState(data, 'ai-side-villages').state), turn: 11 };
    const first = patched('golden_m1_1', [side('s_f', 'turn_limit', { turns: 12 }), side('s_v', 'visit_villages')]);
    const after = patched('golden_m1_1', [side('s_v', 'visit_villages'), side('s_f', 'turn_limit', { turns: 12 })]);
    expect(sideSteering(first, s, unit(s, 'tobin'), ON).dropErrands).toBe(true);
    expect(sideSteering(after, s, unit(s, 'tobin'), ON).dropErrands).toBe(false);
  });

  it('is lost from the start when the main goal cannot end before the limit', () => {
    const d = patched('golden_m1_1', [side('s_f', 'turn_limit', { turns: 6 })], { type: 'survive', turns: 8 });
    const s = labState(data, 'ai-side-villages').state;
    expect(sideStates(d, s)[0]!.status).toBe('lost');
  });

  it('never rushes a lord who must survive', () => {
    const d = limit(12);
    const s = { ...structuredClone(labState(data, 'ai-side-villages').state), turn: 11 };
    expect(unit(s, 'lucan').flags).toContain('mustSurvive');
    expect(sideSteering(d, s, unit(s, 'lucan'), ON).dangerShift).toBe(0);
  });
});

describe('recruit and protect_npc', () => {
  const m14 = () => labState(data, 'ai-side-recruit').state;

  it('recruit: the unit that can talk accepts a little more danger and goes on under `guarding`; lost when the target is gone', () => {
    const s = m14();
    const d = patched('golden_m1_4', [side('s_r', 'recruit', { unit: 'ysolde' })]);
    const target = unit(s, 'ysolde');
    const near = unit(s, 'avatar');
    near.pos = [target.pos![0] + 2, target.pos![1] + 1];
    const steer = sideSteering(d, s, near, ON);
    expect(steer.marks).toEqual([{ id: 's_r', what: 'recruit' }]);
    expect(steer.errandDanger).toBe(0); // the avatar is a lord who must survive: no extra danger for him
    // somebody who may not talk gets nothing
    const other = unit(s, 'tobin');
    expect(sideSteering(d, s, other, ON)).toBe(NO_STEERING);
    const dead = structuredClone(s);
    unit(dead, 'ysolde').gone = 'dead';
    expect(sideStates(d, dead)[0]!.status).toBe('lost');
    const won = structuredClone(s);
    won.stats.recruited = ['ysolde'];
    expect(sideStates(d, won)[0]!.status).toBe('done');
  });

  it('protect_npc: the NPC is guarded like a ward, lost when it is down', () => {
    const s = m14();
    const d = patched('golden_m1_4', [side('s_p', 'protect_npc', { unit: 'ysolde' })]);
    const steer = sideSteering(d, s, unit(s, 'tobin'), ON);
    expect(steer.ward?.id).toBe('ysolde');
    expect(sideSteering(d, s, unit(s, 'lucan'), ON).ward).toBeUndefined(); // a lord who must survive guards nobody
    expect(steer.marks).toEqual([{ id: 's_p', what: 'ward' }]);
    const down = structuredClone(s);
    unit(down, 'ysolde').downed = true;
    expect(sideStates(d, down)[0]!.status).toBe('lost');
    expect(sideSteering(d, down, unit(down, 'tobin'), ON).ward).toBeUndefined();
  });
});

describe('kill_with (no map uses it yet: synthetic objective)', () => {
  it('rewards the demanded weapon on the boss and holds a probable kill with another weapon while a matching unit waits', () => {
    const s = labState(data, 'ai-side-recruit').state;
    const boss = s.units.find((u) => u.boss && u.team === 'enemy')!;
    const d = patched('golden_m1_4', [side('s_k', 'kill_with', { weaponType: 'sword' })]);
    // lucan (sword) beside the boss; the avatar elsewhere with a sword too
    const l = unit(s, 'lucan');
    l.pos = [boss.pos![0] - 1, boss.pos![1]];
    boss.hp = 1;
    const plans = attackPlans(d, s, l, [l.pos], undefined, true).filter((p) => p.action.kind === 'attack' && p.action.target === boss.uid);
    expect(plans.length).toBeGreaterThan(0);
    const out = sidePlans(d, s, l, ON, plans);
    expect(out[0]!.score).toBe(plans[0]!.score + d.balance.simulation.player.killWith.bonus);
    // another weapon type on the boss while a sword unit waits: held back
    const kill = patched('golden_m1_4', [side('s_k', 'kill_with', { weaponType: 'bow' })]);
    const held = sidePlans(kill, s, l, ON, plans);
    const marks = held.map((p) => p.score - plans.find((q) => q.action === p.action)!.score);
    expect(marks.every((m) => m === 0 || m === -kill.balance.simulation.player.killWith.hold)).toBe(true);
    // off without the knob
    expect(sidePlans(d, s, l, STANDARD_STYLE, plans)).toBe(plans);
  });

  it('is lost once the boss fell to another weapon type', () => {
    const s = labState(data, 'ai-side-recruit').state;
    const d = patched('golden_m1_4', [side('s_k', 'kill_with', { weaponType: 'sword' })]);
    expect(sideStates(d, s)[0]!.status).toBe('open');
    const axe = structuredClone(s);
    axe.stats.bossKilledWith = 'axe';
    expect(sideStates(d, axe)[0]!.status).toBe('lost');
    const sword = structuredClone(s);
    sword.stats.bossKilledWith = 'sword';
    expect(sideStates(d, sword)[0]!.status).toBe('done');
  });
});

describe('trace tags of the side objectives (sideExplain)', () => {
  const steer = (marks: SideSteering['marks'], extra: Partial<SideSteering> = {}): SideSteering => ({ ...NO_STEERING, marks, ...extra });
  const tagsOf = (marks: SideSteering['marks'], d: AiDecision, hp = 100, state?: BattleState, style = { ...STANDARD_STYLE, sideObjectives: true }): string[] => {
    const out: AiDecision[] = [];
    const s = state ?? labState(data, 'ai-side-villages').state;
    sideExplain((x) => void out.push(x), data, s, steer(marks, { lowHp: 10 }), style, () => hp)(d);
    return out[0]!.tags ?? [];
  };
  const m = (what: SideSteering['marks'][number]['what']) => [{ id: 's', what }];

  it('tags a decision only when it is what the objective changed', () => {
    expect(tagsOf(m('lost'), { kind: 'approach' })).toEqual(['side:s:lost']);
    expect(tagsOf(m('village'), { kind: 'errand', note: 'visit' })).toEqual(['side:s:village']);
    expect(tagsOf(m('village'), { kind: 'approach', note: 'towards errands, maxDanger 1' })).toEqual(['side:s:village']);
    expect(tagsOf(m('village'), { kind: 'approach', note: 'towards enemies, maxDanger 1' })).toEqual([]);
    expect(tagsOf(m('recruit'), { kind: 'errand', note: 'talk' })).toEqual(['side:s:recruit']);
    expect(tagsOf(m('recruit'), { kind: 'errand', note: 'visit' })).toEqual([]);
    expect(tagsOf(m('chest'), { kind: 'errand', note: 'open' })).toEqual(['side:s:chest']);
    expect(tagsOf(m('chest'), { kind: 'errand', note: 'visit' })).toEqual([]);
    expect(tagsOf(m('chest'), { kind: 'approach', note: 'towards treasure, maxDanger 1' })).toEqual(['side:s:chest']);
    expect(tagsOf(m('ward'), { kind: 'approach', note: 'towards ward, maxDanger 1' })).toEqual(['side:s:ward']);
    expect(tagsOf(m('ward'), { kind: 'approach', note: 'towards goal, maxDanger 1' })).toEqual([]);
    expect(tagsOf(m('rush'), { kind: 'attack' })).toEqual(['side:s:rush']);
    expect(tagsOf(m('rush'), { kind: 'heal' })).toEqual([]);
  });

  it('"careful" is tagged where the raised thresholds made the difference, and other tags stay', () => {
    const style = { ...STANDARD_STYLE, sideObjectives: true, healBelow: 40, lowHp: 30 };
    expect(tagsOf(m('careful'), { kind: 'heal' }, 55, undefined, style)).toEqual(['side:s:careful']); // would not have healed by itself
    expect(tagsOf(m('careful'), { kind: 'heal' }, 20, undefined, style)).toEqual([]); // healed anyway
    expect(tagsOf(m('careful'), { kind: 'approach' }, 35, undefined, style)).toEqual(['side:s:careful']); // between lowHp and lowHp + 10
    expect(tagsOf(m('careful'), { kind: 'approach' }, 80, undefined, style)).toEqual([]);
    expect(tagsOf(m('careful'), { kind: 'attack', tags: ['focus'] }, 35, undefined, style)).toEqual(['focus']);
  });

  it('a kill_with objective tags the blow that took the bonus or the hold', () => {
    const s = labState(data, 'ai-side-recruit').state;
    const kill = patched('golden_m1_4', [side('s_k', 'kill_with', { weaponType: 'sword' })]);
    const tags = (killWith: number): string[] => {
      const out: AiDecision[] = [];
      sideExplain((x) => void out.push(x), kill, s, NO_STEERING, { ...STANDARD_STYLE, sideObjectives: true }, () => 100)({ kind: 'attack', parts: { killWith } });
      return out[0]!.tags ?? [];
    };
    expect(tags(60)).toEqual(['side:s_k:kill']);
    expect(tags(-100)).toEqual(['side:s_k:hold']);
    expect(tags(0)).toEqual([]);
    const plain: AiDecision[] = [];
    const same = (x: AiDecision) => void plain.push(x);
    expect(sideExplain(same, data, s, NO_STEERING, { ...STANDARD_STYLE, sideObjectives: true }, () => 100)).toBe(same); // nothing to say: the sink itself
  });
});

describe('German protocol', () => {
  it('names why a unit went for the chest, played safe, rushed, held the blow or gave up', () => {
    const line = (tag: string) => describeDecision({ kind: 'approach', note: 'towards locks, maxDanger 1', tags: [tag] }, ctx).join('\n');
    expect(line('side:s_chests:chest')).toContain('geht zur Truhe');
    expect(line('side:s_v:village')).toContain('Dorf');
    expect(line('side:s_clean:careful')).toContain('vorsichtiger');
    expect(line('side:s_f:rush')).toContain('Tempo');
    expect(line('side:s_k:hold')).toContain('spart den letzten Schlag');
    expect(line('side:s_v:lost')).toContain('verloren');
    // the older plain tag still reads
    expect(line('side:s_x')).toContain('s_x');
  });
});

describe('result of a run', () => {
  it('autoplay reports per side objective whether it was pursued', () => {
    const s = labState(data, 'ai-side-nodowns').state;
    const r = autoplay(data, s, 6, { ...STANDARD_STYLE, sideObjectives: true });
    expect(Object.keys(r.side!).sort()).toEqual(data.maps['golden_m1_5']!.objectives.side.map((o) => o.id).sort());
    expect(r.side!['s_clean']!.tried).toBe(true);
  });
});

describe('lab reporting: pursued versus fulfilled', () => {
  const row = (run: number, over: Partial<RunRow>): RunRow => ({ seed: run, run, outcome: 'victory', turns: 8, downs: 0, fallen: [], lost: [], lordDown: false, side: { s_a: false }, armyLevel: 1, armyPower: 1, deployed: 1, ms: 1, ...over });

  it('counts pursued and given-up shares next to the fulfilled ones, only when the rows carry a plan', () => {
    const rows = [
      row(0, { side: { s_a: true }, sidePlan: { s_a: { tried: true } } }),
      row(1, { sidePlan: { s_a: { tried: true, lostAtTurn: 5 } } }),
      row(2, { sidePlan: { s_a: { tried: false } } }),
      row(3, { outcome: 'notArrived' }),
    ];
    const st = summarizeRuns(rows, ['s_a']);
    expect(st.side['s_a']).toBeCloseTo(1 / 3);
    expect(st.sideTried!['s_a']).toBeCloseTo(2 / 3);
    expect(st.sideGaveUp!['s_a']).toBeCloseTo(1 / 3);
  });

  it('rows of older experiments (no sidePlan) give stats without the new fields, so stored files still read the same', () => {
    const st = summarizeRuns([row(0, {}), row(1, {})], ['s_a']);
    expect(st.sideTried).toBeUndefined();
    expect(st.sideGaveUp).toBeUndefined();
  });
});
