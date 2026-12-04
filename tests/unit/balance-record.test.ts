import { beforeAll, describe, expect, it } from 'vitest';
import { loadContentFromDisk } from '../../src/content/node';
import { applyCommand, type Action, type AiDecision, type AiDecisionKind, type Command, type GameData, type GameEvent, type ItemInstance } from '../../src/core';
import {
  describeCommand,
  describeDecision,
  describeDefeat,
  describeEvent,
  describeEvents,
  describeSide,
  describeVictory,
  unitLabel,
  type DescribeContext,
  type UnitView,
} from '../../src/lab/describe';
import type { BattleRecord, CellSpec } from '../../src/lab/balanceTypes';
import { checkBattle } from '../../tools/reportCheck';
import { playCellRun } from '../../tools/balance/play';
import { recordRun, RecordMismatchError, rowDifferences } from '../../tools/balance/record';
import { matchUnits, protocolLines, splitSegments, summarize } from '../../src/lab/recordRead';
import { whyLines } from '../../tools/balance/why';

let data: GameData;
beforeAll(() => {
  data = loadContentFromDisk().data;
});

const unit = (uid: string, over: Partial<UnitView> = {}): UnitView => ({ uid, id: uid, nameKey: `unit.${uid}.name`, classId: 'soldier', level: 2, team: 'player', generic: false, hp: 10, ...over });
const units: UnitView[] = [unit('rhen', { name: 'Rhen' }), unit('h3', { nameKey: 'x', team: 'enemy', generic: true, classId: 'brigand' }), unit('h4', { nameKey: 'x', team: 'enemy', generic: true, classId: 'brigand' })];
const ctx: DescribeContext = {
  unit: (uid) => units.find((u) => u.uid === uid),
  maxHp: () => 11,
  text: (k) => ({ 'class.brigand.name': 'Bandit', 'item.sword.name': 'Schwert', 'terrain.forest': 'Wald', 'skill.x.name': 'Eisenwille' })[k],
  itemDef: (uid) => (uid === 'i1' ? 'sword' : undefined),
};
const item: ItemInstance = { uid: 'i1', def: 'sword', upgrade: 0, affixes: [], runes: [] };

/** One sample of every event type: a new type in `GameEvent` fails the typecheck here until it gets a sample (and a sentence). */
const SAMPLES: { [K in GameEvent['t']]: Extract<GameEvent, { t: K }> } = {
  moved: { t: 'moved', unit: 'rhen', path: [[1, 1], [2, 1], [3, 1]] },
  ambush: { t: 'ambush', unit: 'rhen', by: 'h3', at: [2, 2] },
  combat: { t: 'combat', attacker: 'rhen', defender: 'h3', weapon: 'i1' },
  strike: { t: 'strike', attacker: 'rhen', defender: 'h3', hit: true, crit: true, dmg: 7, hpAfter: 4, ranged: false, magic: false },
  combatEnd: { t: 'combatEnd', attacker: 'rhen', defender: 'h3' },
  status: { t: 'status', unit: 'h3', status: 'burning', on: true },
  knockback: { t: 'knockback', unit: 'h3', from: [1, 1], to: [2, 1], blocked: false },
  terrain: { t: 'terrain', at: [4, 4], terrain: 'forest', cause: 'ignite' },
  damage: { t: 'damage', unit: 'h3', amount: 2, hpAfter: 2, cause: 'burn' },
  trapSet: { t: 'trapSet', unit: 'rhen', trap: 't1', at: [3, 3] },
  trapRemoved: { t: 'trapRemoved', trap: 't1', at: [3, 3], unit: 'rhen' },
  trapTriggered: { t: 'trapTriggered', trap: 't1', unit: 'h3', damage: 5, at: [3, 3] },
  heal: { t: 'heal', unit: 'rhen', amount: 5, hpAfter: 11, by: 'rhen', cause: 'staff' },
  downed: { t: 'downed', unit: 'rhen' },
  lastStand: { t: 'lastStand', unit: 'rhen' },
  bleed: { t: 'bleed', unit: 'rhen', turns: 1, max: 3 },
  died: { t: 'died', unit: 'h3' },
  fled: { t: 'fled', unit: 'h3', by: 'rhen' },
  retreated: { t: 'retreated', unit: 'rhen' },
  rescued: { t: 'rescued', unit: 'rhen', by: 'h4' },
  escaped: { t: 'escaped', unit: 'rhen' },
  chronicle: { t: 'chronicle', unit: 'rhen', uid: 'i1', kills: 5 },
  exp: { t: 'exp', unit: 'rhen', amount: 12, before: 30, after: 42 },
  levelUp: { t: 'levelUp', unit: 'rhen', level: 3, gains: { hp: 1, str: 1 } },
  mastered: { t: 'mastered', unit: 'rhen', skill: 'x' },
  loot: { t: 'loot', unit: 'rhen', item, toConvoy: true },
  lootDropped: { t: 'lootDropped', at: [1, 2], item },
  gold: { t: 'gold', amount: 100 },
  material: { t: 'material', id: 'iron', amount: 2 },
  visited: { t: 'visited', unit: 'rhen', object: 'v1' },
  opened: { t: 'opened', unit: 'rhen', object: 'c1' },
  stolen: { t: 'stolen', unit: 'rhen', target: 'h3', item },
  razed: { t: 'razed', unit: 'h3', object: 'v1' },
  recruited: { t: 'recruited', unit: 'h3', by: 'rhen' },
  dialogue: { t: 'dialogue', id: 'scn.a' },
  quote: { t: 'quote', unit: 'h3', id: 'q1' },
  spawned: { t: 'spawned', unit: 'h4', reinforcement: true, at: [5, 5] },
  phase: { t: 'phase', phase: 'enemy', turn: 2 },
  exhausted: { t: 'exhausted', unit: 'rhen' },
  refreshed: { t: 'refreshed', unit: 'rhen', by: 'h4' },
  rally: { t: 'rally', unit: 'rhen', affected: ['h3', 'h4'] },
  classAction: { t: 'classAction', unit: 'rhen', action: 'aim', target: 'h3' },
  support: { t: 'support', a: 'rhen', b: 'h3', points: 1 },
  itemUsed: { t: 'itemUsed', unit: 'rhen', item: 'i1', target: 'h3' },
  equipped: { t: 'equipped', unit: 'rhen', item: 'i1' },
  seized: { t: 'seized', unit: 'rhen' },
  objective: { t: 'objective', id: 's_villages', done: true },
  objectiveChanged: { t: 'objectiveChanged', phase: 1 },
  battleEnd: { t: 'battleEnd', outcome: 'defeat', reason: 'avatar' },
  aiTurn: { t: 'aiTurn', unit: 'h3' },
  promoted: { t: 'promoted', unit: 'rhen', classId: 'brigand' },
};

describe('balance record: protocol text', () => {
  it('has a line for every event type, with names, numbers and the HP after', () => {
    for (const [t, e] of Object.entries(SAMPLES)) {
      const line = describeEvent(e, ctx);
      if (t === 'combatEnd') expect(line).toBeNull();
      else expect(line, t).toMatch(/\S/);
    }
    expect(describeEvent(SAMPLES.strike, ctx)).toBe('Rhen trifft Bandit h3: 7 Schaden (Krit), Bandit h3 hat 4/11 LP');
    expect(describeEvent(SAMPLES.combat, ctx)).toBe('Rhen (Stufe 2) greift Bandit h3 an (Schwert)');
    expect(describeEvent({ ...SAMPLES.strike, hit: false }, ctx)).toBe('Rhen verfehlt Bandit h3');
    expect(describeEvent(SAMPLES.levelUp, ctx)).toBe('Rhen steigt auf Stufe 3 auf (LP +1, Str +1)');
    expect(describeEvent(SAMPLES.moved, ctx)).toBe('Rhen zieht nach (3,1) (2 Felder)');
    expect(describeEvent({ t: 'classAction', unit: 'rhen', action: 'cast', at: [1, 1], element: 'fire' }, ctx)).toContain('Feuer');
    expect(describeEvent(SAMPLES.terrain, ctx)).toBe('(4,4): Wald (entzündet)');
  });

  it('indents the blows of a combat and leaves out combatEnd and skipped types', () => {
    const lines = describeEvents([SAMPLES.combat, SAMPLES.strike, SAMPLES.combatEnd, SAMPLES.exhausted, SAMPLES.aiTurn], ctx, { skipAiTurn: true, skip: new Set(['exhausted']) });
    expect(lines).toEqual(['Rhen (Stufe 2) greift Bandit h3 an (Schwert)', '  Rhen trifft Bandit h3: 7 Schaden (Krit), Bandit h3 hat 4/11 LP']);
  });

  it('describes every command type and action kind, and every decision kind', () => {
    const actions: { [K in Action['kind']]: Extract<Action, { kind: K }> } = {
      wait: { kind: 'wait' }, attack: { kind: 'attack', target: 'h3' }, staff: { kind: 'staff', target: 'h3' }, item: { kind: 'item', item: 'i1', target: 'h3' },
      visit: { kind: 'visit' }, chest: { kind: 'chest' }, door: { kind: 'door', object: 'd1' }, lever: { kind: 'lever', object: 'l1' }, rescue: { kind: 'rescue', target: 'h3' },
      talk: { kind: 'talk', target: 'h3' }, command: { kind: 'command', target: 'h3' }, rally: { kind: 'rally' }, aim: { kind: 'aim', target: 'h3' }, farRescue: { kind: 'farRescue', target: 'h3' },
      cheer: { kind: 'cheer', target: 'h3' }, cast: { kind: 'cast', at: [1, 1] }, open: { kind: 'open', object: 'c1' }, steal: { kind: 'steal', target: 'h3', item: 'i1' },
      trap: { kind: 'trap', at: [1, 1] }, disarm: { kind: 'disarm', at: [1, 1] }, ballista: { kind: 'ballista', object: 'b1', target: 'h3' }, seize: { kind: 'seize' }, escape: { kind: 'escape' },
    };
    for (const a of Object.values(actions)) {
      const line = describeCommand({ type: 'act', unit: 'rhen', to: [2, 3], action: a }, ctx);
      expect(line, a.kind).toContain('Rhen');
    }
    expect(describeCommand({ type: 'act', unit: 'rhen', to: [2, 3], action: actions.attack }, ctx)).toBe('Rhen greift Bandit h3 von (2,3) aus an');
    const cmds: Command[] = [{ type: 'move', unit: 'rhen', to: [1, 1] }, { type: 'pursue', unit: 'rhen', to: [1, 1] }, { type: 'trade', unit: 'rhen', with: 'h3', ops: [] }, { type: 'equip', unit: 'rhen', item: 'i1', slot: 'mainHand' }, { type: 'convoy', unit: 'rhen', take: 'i1' }, { type: 'endPhase' }];
    for (const c of cmds) expect(describeCommand(c, ctx)).toMatch(/\S/);
    const kinds: { [K in AiDecisionKind]: AiDecision } = {
      goal: { kind: 'goal' }, rescue: { kind: 'rescue', target: 'h3' }, errand: { kind: 'errand', note: 'visit' }, lever: { kind: 'lever', note: 'gate' }, door: { kind: 'door', note: 'x' }, heal: { kind: 'heal' },
      attack: { kind: 'attack', target: 'h3', score: 12.34, parts: { dealt: 10, kill: 4, threat: -1.7 }, rejected: [{ to: [1, 1], action: { kind: 'attack', target: 'h4' }, score: 9 }] },
      approach: { kind: 'approach', note: 'towards h3' }, wait: { kind: 'wait', note: 'hold' }, trap: { kind: 'trap', note: 'next' }, endPhase: { kind: 'endPhase' },
      staff: { kind: 'staff', target: 'h3', note: 'hp 40% < 70%' }, cast: { kind: 'cast', note: 'fire' }, aim: { kind: 'aim', target: 'h3' }, rally: { kind: 'rally' }, command: { kind: 'command', target: 'h3' },
      cheer: { kind: 'cheer', target: 'h3' }, pursue: { kind: 'pursue' }, give: { kind: 'give', target: 'h3' }, item: { kind: 'item', note: 'cure burning' }, phase: { kind: 'phase', note: 'focus h3' }, side: { kind: 'side', note: 'village' },
    };
    for (const d of Object.values(kinds)) expect(describeDecision(d, ctx)[0], d.kind).toMatch(/\S/);
    const attack = describeDecision(kinds.attack, ctx);
    expect(attack[1]).toBe('Wert 12.3 = Schaden +10, Abschuss +4, Gefahr -1.7');
    expect(attack[2]).toBe('Alternativen: Bandit h4 von (1,1) (9)');
  });

  it('writes goals and names generic units with their short id only', () => {
    expect(describeVictory({ type: 'survive', turns: 5, then: { type: 'escape', area: { rect: [0, 0, 1, 1] } } }, ctx)).toBe('Überlebe 5 Runden, danach: Fliehe über (0,0)-(1,1) (1 Einheit)');
    expect(describeDefeat({ type: 'unit_dies', unit: 'rhen' }, ctx)).toBe('Niederlage, wenn Rhen fällt');
    expect(describeSide({ id: 's', type: 'visit_villages', reward: {} }, ctx)).toBe('Besuche alle Dörfer');
    expect(unitLabel(ctx, 'h3')).toBe('Bandit h3');
    expect(unitLabel(ctx, 'nobody')).toBe('nobody');
  });
});

describe('balance record: enemy phase split', () => {
  it('cuts at every aiTurn and phase event and keeps order and totals', () => {
    const events: GameEvent[] = [
      { t: 'exhausted', unit: 'rhen' },
      { t: 'phase', phase: 'enemy', turn: 1 },
      { t: 'aiTurn', unit: 'h3' },
      SAMPLES.moved,
      SAMPLES.combat,
      SAMPLES.strike,
      { t: 'aiTurn', unit: 'h4' },
      { t: 'phase', phase: 'player', turn: 2 },
      SAMPLES.refreshed,
    ];
    const seg = splitSegments(events);
    expect(seg.map((s) => s.events.length)).toEqual([1, 1, 4, 1, 2]);
    expect(seg.map((s) => s.actor)).toEqual([undefined, undefined, 'h3', 'h4', undefined]);
    expect(seg.flatMap((s) => s.events)).toEqual(events);
    expect(splitSegments([])).toHaveLength(1);
  });
});

describe('balance record: recordRun', () => {
  const cell: CellSpec = { node: 'm1_1', difficulty: 'normal', player: { label: 'standard' }, army: { kind: 'fresh' }, label: 'm1_1/normal/standard/fresh' };
  let rec: BattleRecord;
  let again: BattleRecord;

  // Plays the battle of m1_1 four times (about 2.5 s each, more on a loaded machine): bulk, record, record again, record with a wrong expectation.
  it('reproduces the bulk run, is deterministic, and fails loudly when the expected row differs', { timeout: 90_000 }, () => {
    const bulk = playCellRun(data, cell, 0, 3).row;
    rec = recordRun(cell, 3, { expected: bulk });
    again = recordRun(cell, 3, { expected: bulk });
    const strip = (r: BattleRecord) => JSON.stringify({ ...r, row: { ...r.row, ms: 0 } });
    expect(strip(again)).toBe(strip(rec));
    expect(rowDifferences(bulk, rec.row)).toEqual([]);
    expect(rec.outcome).toBe(bulk.outcome);
    expect(rec.turns).toBe(bulk.turns);
    expect(() => recordRun(cell, 3, { expected: { ...bulk, turns: bulk.turns + 1, downs: bulk.downs + 1 } })).toThrow(RecordMismatchError);
    expect(() => recordRun(cell, 3, { expected: { ...bulk, turns: bulk.turns + 1 } })).toThrow(/turns \(\d+ vs \d+\).*run the experiment again/i);
  });

  it('replays through the existing battle checker and gives frames that add up to the command log', () => {
    expect(checkBattle(data, { battle: rec.battle, trail: [] }).status).toBe('ok');
    expect(rec.battle.commands.length).toBeGreaterThan(5);
    // frame 0 is the start, then one frame per player command and several per endPhase
    expect(rec.frames[0]).toMatchObject({ index: 0, commandIndex: -1 });
    rec.frames.forEach((f, i) => expect(f.index).toBe(i));
    const per = new Map<number, number>();
    for (const f of rec.frames.slice(1)) per.set(f.commandIndex, (per.get(f.commandIndex) ?? 0) + 1);
    expect([...per.keys()]).toEqual(rec.battle.commands.map((_, i) => i));
    rec.battle.commands.forEach((c, i) => {
      if (c.type !== 'endPhase') expect(per.get(i)).toBe(1);
      expect(rec.frames.find((f) => f.commandIndex === i && f.sub === 0)?.command).toEqual(c);
    });
    expect([...per].some(([i, n]) => rec.battle.commands[i]!.type === 'endPhase' && n > 3)).toBe(true);
    // the events of the frames of a command are exactly the events the command produced (checked on the first commands up to the first endPhase)
    let s = rec.battle.start;
    const firstEnd = rec.battle.commands.findIndex((c) => c.type === 'endPhase');
    for (let i = 0; i <= firstEnd; i++) {
      const r = applyCommand(data, s, rec.battle.commands[i]!);
      s = r.state;
      expect(rec.frames.filter((f) => f.commandIndex === i).flatMap((f) => f.events)).toEqual(r.events);
    }
    // the last frame of every command carries the exact positions of the state after it
    const lastOfFirstEnd = rec.frames.filter((f) => f.commandIndex === firstEnd).at(-1)!;
    for (const u of s.units) {
      const fu = lastOfFirstEnd.units.find((x) => x[0] === u.uid)!;
      expect(fu.slice(1, 4)).toEqual([u.pos?.[0] ?? -1, u.pos?.[1] ?? -1, u.hp]);
    }
  });

  it('describes the map, names units and sums the battle up', () => {
    expect(rec.map.legend.length).toBeGreaterThan(2);
    expect(rec.map.tiles).toHaveLength(rec.map.width * rec.map.height);
    expect(rec.map.name).toBe('Steckbriefe in Varnhold');
    expect(rec.map.objectives.text.victory).toBe('Besiege alle Gegner');
    expect(rec.units.find((u) => u.team === 'player')!.name).toMatch(/\S/);
    const dealt = rec.summary.perUnit.filter((u) => u.team === 'player').reduce((n, u) => n + u.damageDealt, 0);
    expect(dealt).toBe(rec.summary.damage.player);
    const taken = rec.summary.perUnit.filter((u) => u.team === 'enemy').reduce((n, u) => n + u.damageTaken, 0);
    expect(taken).toBeGreaterThanOrEqual(rec.summary.damage.player);
    // a unit that went down and then died is two losses but one down
    const downs = rec.summary.perUnit.filter((u) => u.team === 'player').reduce((n, u) => n + u.downs, 0);
    expect(rec.summary.losses.filter((l) => !l.afterDown).length).toBe(downs);
    expect(rec.row.downs).toBe(downs);
  });

  it('prints the protocol cut by round and by unit, and aggregates why a battle was lost', () => {
    const t1 = protocolLines(rec, { turns: [1, 1] });
    expect(t1.some((l) => l.startsWith('=== Runde 1, Spieler'))).toBe(true);
    expect(t1.some((l) => l.startsWith('=== Runde 3'))).toBe(false);
    const who = rec.units.find((u) => u.team === 'player')!;
    const mine = protocolLines(rec, { unit: who.id, reasons: false });
    expect(mine.length).toBeLessThan(protocolLines(rec, { reasons: false }).length);
    expect(matchUnits(rec, who.name.toLowerCase().slice(0, 3))).toContain(who.uid);
    const why = whyLines(rec.cell.label ?? '', 12, 1, [rec]);
    expect(why[0]).toContain('1 recorded');
    expect(why.some((l) => l.startsWith('Per run:'))).toBe(true);
    expect(summarize(rec.units, rec.frames, rec.turns).losses).toEqual(rec.summary.losses);
  });
});
