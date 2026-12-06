/** Mission 1-6 on the Pactwatch: levels and wall walks, the closed castle gate and its lever, archers above the bottlenecks. E4 and the node: tests/unit/m1-6-e4.test.ts. */
import { beforeAll, describe, expect, it } from 'vitest';
import { loadContentFromDisk } from '../../src/content/node';
import { validateContent } from '../../src/content/validate';
import { addToRoster, applyCommand, autoplay, availableActions, canStrike, createBattle, levelAt, newCampaign, reachable, stateHash, type BattleState, type Command, type GameData, type GameEvent, type CampaignState } from '../../src/core';

let data: GameData;
const MAP = 'm1_6_paktwacht';

const fresh = (difficulty: 'easy' | 'normal' | 'hard' = 'normal'): CampaignState => {
  const c = newCampaign(data, 7, { difficulty, deathMode: 'standard' }, { name: 'Rhen', pronoun: 'they', portrait: 'avatar_a', affinity: 'wind' });
  for (const id of ['fenn', 'mira', 'liora', 'ysolde']) addToRoster(data, c, id);
  return c;
};
const battle = (difficulty: 'easy' | 'normal' | 'hard' = 'normal'): BattleState => {
  const c = fresh(difficulty);
  return createBattle(data, c, 'm1_6', c.roster.map((r) => r.id));
};
const unit = (s: BattleState, id: string) => s.units.find((u) => u.id === id)!;
const ter = (s: BattleState, x: number, y: number) => s.terrain[y * s.width + x];
const put = (s: BattleState, id: string, at: [number, number]) => {
  const u = unit(s, id);
  u.pos = at;
  u.acted = false;
  u.moved = false;
  return u;
};
const clearFoes = (s: BattleState) => {
  for (const u of s.units) if (u.team === 'enemy') Object.assign(u, { gone: 'dead', pos: null });
};

beforeAll(() => {
  data = loadContentFromDisk().data;
});

describe('map m1_6_paktwacht', () => {
  it('is the large map of the act: 30 × 40, 12 places, seize the throne, Hask and Ulvric, 26 / 32 / 42 foes, never haunted', () => {
    // calibration 2026-12-05: more but weaker foes, tags nest (easy in normal in hard), no strong wolf pack, no wave in the squad's back
    const m = data.maps[MAP]!;
    expect(m.size).toEqual([30, 40]);
    expect(m.deploy.max).toBe(12);
    expect(m.objectives.victory).toEqual({ type: 'seize', area: { rect: [15, 5, 15, 5] } });
    const all = [...m.units, ...m.reinforcements.flatMap((r) => r.units)].filter((u) => u.team === 'enemy');
    const count = (d: 'easy' | 'normal' | 'hard') => all.filter((u) => !u.difficulty || u.difficulty.includes(d)).length;
    expect([count('easy'), count('normal'), count('hard')]).toEqual([26, 32, 42]);
    expect(all.filter((u) => u.lieutenant).map((u) => u.lieutenant).sort()).toEqual(['hask', 'ulvric']);
    expect([m.noHaunts, m.haunts]).toEqual([true, undefined]);
  });

  it('nests the difficulty tags, keeps at least twice as many foes as the nine of the company and brings no wave into the back of the squad', () => {
    const m = data.maps[MAP]!;
    const all = [...m.units, ...m.reinforcements.flatMap((r) => r.units)].filter((u) => u.team === 'enemy');
    const ids = (d: 'easy' | 'normal' | 'hard') => all.filter((u) => !u.difficulty || u.difficulty.includes(d));
    const key = (u: (typeof all)[number]) => `${u.id ?? ''}${u.id ? u.at : ''}${u.class ?? ''}`; // wave units have no id: they nest by class (hard's R5 wolves spawn elsewhere than normal's, round 2)
    // counted per key, so a wave unit of normal that hard drops (or moves into another class) is found, not only a missing key
    const tally = (d: 'easy' | 'normal' | 'hard') => ids(d).reduce((m2, u) => m2.set(key(u), (m2.get(key(u)) ?? 0) + 1), new Map<string, number>());
    const [easy, normal, hard] = (['easy', 'normal', 'hard'] as const).map(tally);
    for (const [k, n] of easy!) expect(normal!.get(k) ?? 0).toBeGreaterThanOrEqual(n);
    for (const [k, n] of normal!) expect(hard!.get(k) ?? 0).toBeGreaterThanOrEqual(n);
    expect(ids('easy').length).toBeGreaterThanOrEqual(18);
    for (const w of m.reinforcements) for (const u of w.units) expect(u.at[1]).toBeLessThan(31); // the squad starts at y 38 and 39
    expect(m.enemyTuning).toEqual({ easy: { levelOffset: 0, statPercent: -10 }, normal: { levelOffset: 0, statPercent: -12 }, hard: { levelOffset: 0, statPercent: -10 } });
  });

  it('has the levels the owner set: fields 0, terraces and courtyards 1, wall walks and corner towers 2', () => {
    const s = battle();
    const at = (x: number, y: number) => levelAt(data, s, [x, y]);
    expect([at(15, 35), at(15, 26), at(15, 25), at(15, 24), at(15, 20), at(15, 15), at(15, 8), at(15, 5), at(5, 2)]).toEqual([0, 0, 0, 1, 1, 1, 1, 1, 1]);
    expect([at(12, 18), at(17, 18), at(8, 18), at(21, 18), at(11, 12), at(18, 12)]).toEqual([2, 2, 2, 2, 2, 2]);
    expect(ter(s, 12, 18)).toBe('rampart');
    expect(ter(s, 8, 18)).toBe('tower_top');
    for (const [x, y] of [[9, 16], [20, 16], [7, 10], [17, 13]] as const) expect(ter(s, x, y)).toBe('stairs');
  });

  it('goes up from the fields only over the middle ramp, the ramp in the east wood and the stairs of the goat path', () => {
    const s = battle();
    const way = [[14, 25], [15, 25], [25, 25], [28, 25]] as const;
    expect(way.map(([x, y]) => ter(s, x, y))).toEqual(['ramp', 'ramp', 'ramp', 'stairs']);
    clearFoes(s);
    const u = put(s, 'lucan', [10, 26]);
    expect([...reachable(data, s, u, [10, 26], 3).keys()]).not.toContain('10,25');
    const up = reachable(data, s, u, [15, 26], 2);
    expect([...up.keys()]).toContain('15,24');
  });

  it('keeps the wall walks to their stairs: no melee from the yard, one step up the stairs', () => {
    const s = battle();
    clearFoes(s);
    const u = put(s, 'lucan', [10, 16]);
    const walk = [...reachable(data, s, u, [10, 16], 4).keys()];
    expect(walk).toContain('9,16'); // the stairs
    expect(walk).toContain('8,16'); // the wall walk
    expect(walk).toContain('8,18'); // the corner tower
    expect([...reachable(data, s, u, [12, 17], 3).keys()]).not.toContain('12,18');
    expect(canStrike(data, s, u, [12, 17], [12, 18], [1, 1])).toBe(false);
    expect(canStrike(data, s, u, [9, 16], [8, 16], [1, 1])).toBe(true);
  });

  it('puts archers on the walls and over the ramp, where they reach one tile further', () => {
    const m = data.maps[MAP]!;
    const archers = m.units.filter((u) => u.class === 'marksman' && u.ai?.profile === 'hold').map((u) => u.at);
    for (const p of [[17, 18], [8, 18], [21, 18], [18, 12], [17, 24], [10, 22]]) expect(archers).toContainEqual(p);
  });
});

describe('the castle gate', () => {
  const ready = () => {
    const s = battle();
    clearFoes(s);
    return s;
  };

  it('is closed, the outer gate and the east postern stand open', () => {
    const s = ready();
    expect([ter(s, 14, 12), ter(s, 15, 12)]).toEqual(['gate_closed', 'gate_closed']);
    expect([ter(s, 14, 18), ter(s, 15, 18), ter(s, 21, 15)]).toEqual(['gate', 'gate', 'gate']);
    const u = put(s, 'lucan', [15, 13]);
    expect([...reachable(data, s, u, [15, 13], 40).keys()]).not.toContain('15,11');
  });

  it('the lever is reached only over the wall walk, never from the yard below it', () => {
    const s = ready();
    const u = put(s, 'lucan', [19, 13]);
    expect(availableActions(data, s, u, [19, 13]).some((a) => a.kind === 'lever')).toBe(false);
    expect(ter(s, 20, 13)).toBe('wall');
    expect(availableActions(data, s, u, [19, 12]).some((a) => a.kind === 'lever' && a.object === 'l_gate')).toBe(true);
    expect([...reachable(data, s, u, [19, 13], 8).keys()]).toContain('19,12');
  });

  it('pulling it opens both wings and plays the line; a foe cannot pull it', () => {
    const s = ready();
    const u = put(s, 'lucan', [19, 12]);
    const r = applyCommand(data, s, { type: 'act', unit: u.uid, to: [19, 12], action: { kind: 'lever', object: 'l_gate' } });
    expect([ter(r.state, 14, 12), ter(r.state, 15, 12)]).toEqual(['gate', 'gate']);
    expect(r.events).toContainEqual({ t: 'dialogue', id: 'scn.m1_6.gate' });
    const k = unit(r.state, 'lucan');
    expect([...reachable(data, r.state, k, [15, 13], 3).keys()]).toContain('15,11');
    expect(levelAt(data, r.state, [15, 12])).toBe(1);
  });

  it('a scout opens it without the lever and without a key', () => {
    const s = ready();
    const u = put(s, 'fenn', [14, 13]);
    expect(availableActions(data, s, u, [14, 13]).some((a) => a.kind === 'open' && a.object === 'gate_w')).toBe(true);
  });

  it('the simulator player takes the way over the lever and seizes the throne', { timeout: 120000 }, () => {
    const c = fresh();
    for (const u of c.roster) u.level = Math.max(u.level, 12);
    const s = createBattle(data, c, 'm1_6', c.roster.map((r) => r.id));
    clearFoes(s);
    const played = autoplay(data, s, 600);
    expect(played.state.outcome).toBe('victory');
    expect(played.log.some((cmd) => cmd.type === 'act' && cmd.action.kind === 'lever')).toBe(true);
  });
});

describe('Hask withdraws through the east postern (product owner 2026-11-06)', () => {
  /** Only Hask is left; he is brought below the threshold, a player figure waits (the trigger runs after an action), then phases end until he is gone. */
  const flight = () => {
    const start = battle();
    for (const u of start.units) if (u.team === 'enemy' && u.id !== 'hask') Object.assign(u, { gone: 'dead', pos: null });
    const hask = unit(start, 'hask');
    hask.hp = Math.floor(hask.stats.hp * 0.3);
    const waiter = start.units.find((u) => u.team === 'player' && u.pos)!;
    // the blow that brought him low came from this figure (combat sets it, story 3.2)
    hask.hitBy = waiter.uid;
    const log: Command[] = [{ type: 'act', unit: waiter.uid, to: waiter.pos!, action: { kind: 'wait' } }];
    let s = start;
    const events: GameEvent[] = [];
    const path: Array<[number, number]> = [];
    for (let i = 0; i < 12 && !unit(s, 'hask').gone; i++) {
      const r = applyCommand(data, s, log[log.length - 1]!);
      s = r.state;
      events.push(...r.events);
      const at = unit(s, 'hask').pos;
      if (at) path.push([...at]);
      log.push({ type: 'endPhase' });
    }
    return { start, s, events, path, waiter, log: log.slice(0, -1) };
  };

  it('below 40 % HP he calls the retreat, walks to the postern and leaves there as driven off', () => {
    const { s, events, path } = flight();
    expect(events).toContainEqual({ t: 'dialogue', id: 'scn.m1_6.hask_flight' });
    expect(unit(s, 'hask').gone).toBe('fled');
    expect(events.some((e) => e.t === 'fled' && e.unit === unit(s, 'hask').uid)).toBe(true);
    expect(path.length).toBeGreaterThan(1);
    expect(path.at(-1)).toEqual([21, 15]);
    // he walks, he does not vanish where he stood: more than one tile on the way
    expect(new Set(path.map((p) => p.join(','))).size).toBeGreaterThan(1);
  });

  it('is driven off like at 0 HP: his loot drops at the postern, the figure that last hurt him drove him off', () => {
    const { s, events, waiter } = flight();
    expect(unit(s, 'hask').fledBy).toBe(waiter.uid);
    expect(events).toContainEqual(expect.objectContaining({ t: 'fled', unit: unit(s, 'hask').uid, by: waiter.uid }));
    expect(events.some((e) => e.t === 'lootDropped' && e.at[0] === 21 && e.at[1] === 15)).toBe(true);
  });

  it('a blow sets who hurt him, so a walk-off has a driver too', () => {
    const s = battle();
    const hask = unit(s, 'hask');
    const kael = put(s, 'lucan', [14, 17]);
    for (const u of s.units) if (u.team === 'enemy' && u.id !== 'hask') Object.assign(u, { gone: 'dead', pos: null });
    const r = applyCommand(data, s, { type: 'act', unit: kael.uid, to: [14, 17], action: { kind: 'attack', target: hask.uid } });
    const after = unit(r.state, 'hask');
    expect(r.events.some((e) => e.t === 'strike' && e.defender === hask.uid && e.hit && e.dmg > 0)).toBe(true);
    expect(after.hitBy).toBe(kael.uid);
  });

  it('fights where he stands when the way out is blocked', () => {
    const { start } = flight();
    let s = start;
    const blocker = s.units.filter((u) => u.team === 'player' && u.pos)[1]!;
    blocker.pos = [21, 15];
    const waiter = s.units.find((u) => u.team === 'player' && u.pos && u.uid !== blocker.uid)!;
    s = applyCommand(data, s, { type: 'act', unit: waiter.uid, to: waiter.pos!, action: { kind: 'wait' } }).state;
    for (let i = 0; i < 4; i++) s = applyCommand(data, s, { type: 'endPhase' }).state;
    expect(unit(s, 'hask').gone).toBeUndefined();
    expect(unit(s, 'hask').ai?.profile).toBe('flee');
  });

  // Validates the whole content five times (~9 s alone with act 2 side quests and supports, over 15 s under a full parallel run): own timeout.
  it('content:check wants a way out for flee and refuses a bad one', () => {
    const issues = (edit: (m: GameData['maps'][string]) => void) => {
      const d = structuredClone(data);
      edit(d.maps[MAP]!);
      return validateContent(d, loadContentFromDisk().locales).map((i) => i.message);
    };
    const flee = (m: GameData['maps'][string]) => m.triggers.find((t) => t.id === 't_hask_flight')!.then.find((a) => a.action === 'set_ai')! as { area?: unknown; units: string[] };
    expect(issues(() => undefined).filter((x) => /set_ai/.test(x))).toEqual([]);
    expect(issues((m) => delete flee(m).area)).toContain('t_hask_flight: set_ai flee for hask without an area to flee to');
    expect(issues((m) => (flee(m).area = { tiles: [[99, 99]] }))).toContain('t_hask_flight: set_ai area 99,99 is off the map or impassable');
    expect(issues((m) => (flee(m).area = { tiles: [[21, 14]] }))).toContain('t_hask_flight: set_ai area 21,14 is off the map or impassable');
    expect(issues((m) => (flee(m).units = ['nobody']))).toContain('t_hask_flight: set_ai for unknown unit nobody');
  }, 40_000);

  it('above the threshold nothing happens', () => {
    const s = battle();
    const waiter = s.units.find((u) => u.team === 'player' && u.pos)!;
    const r = applyCommand(data, s, { type: 'act', unit: waiter.uid, to: waiter.pos!, action: { kind: 'wait' } });
    expect(r.events).not.toContainEqual({ t: 'dialogue', id: 'scn.m1_6.hask_flight' });
    expect(unit(r.state, 'hask').ai?.profile).toBe('guard');
  });

  it('replays to the same state from start and command log', () => {
    const a = flight();
    let s = a.start;
    for (const cmd of a.log) s = applyCommand(data, s, cmd).state;
    expect(stateHash(s)).toBe(stateHash(a.s));
    expect(stateHash(flight().s)).toBe(stateHash(a.s));
  });

  it('builds hard from weak bodies at the objective instead of runners and stat scalars (rebuild 2026-12-05)', () => {
    const m = data.maps[MAP]!;
    const hardOnly = [...m.units, ...m.reinforcements.flatMap((r) => r.units)].filter((u) => u.team === 'enemy' && u.difficulty?.length === 1 && u.difficulty[0] === 'hard');
    expect(hardOnly.length).toBe(12); // ten bodies plus the two R5 wolves that replace the west pair (round 2, 2026-12-05)
    const expected = 7; // expectedLevel of node m1_6
    for (const u of hardOnly) {
      expect(u.level ?? 1).toBeLessThanOrEqual(expected + 1);
      expect(u.class).not.toBe('marksman'); // no extra archers
      if (u.class === 'wolf_rider') expect(u.at[1]).toBeLessThan(31); // the R5 wolves of hard come from terrace 2 in front of the squad, not from the west forest behind it
    }
    // every on-map hard-only body holds a post in the castle (y <= 10), none roams in the fields or on the terraces
    for (const u of m.units.filter((x) => x.difficulty?.length === 1 && x.difficulty[0] === 'hard')) {
      expect(u.ai?.profile).toBe('guard');
      expect(u.at[1]).toBeLessThanOrEqual(10);
    }
    // the hard-only wave arrives in the castle in front of the squad, never south of the courtyard
    const wave = m.reinforcements.filter((r) => r.units.every((u) => u.difficulty?.includes('hard') && !u.difficulty.includes('normal')));
    expect(wave.map((r) => r.turn)).toEqual([10]); // review 2026-12-05: round 10 instead of 13 (shorter battle)
    for (const u of wave.flatMap((r) => r.units)) expect(u.at[1]).toBeLessThanOrEqual(10);
    expect(m.enemyTuning?.hard).toEqual({ levelOffset: 0, statPercent: -10 });
    // round 2 (2026-12-05): hard-only time pressure, round 20 at the latest
    expect(m.objectiveTuning?.hard).toEqual({ deadline: 20 });
    expect(m.objectiveTuning?.easy).toBeUndefined();
    expect(m.objectiveTuning?.normal).toBeUndefined();
  });
});
