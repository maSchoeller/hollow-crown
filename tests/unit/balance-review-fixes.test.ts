import { beforeAll, describe, expect, it } from 'vitest';
import { loadContentFromDisk } from '../../src/content/node';
import type { GameData } from '../../src/core';
import { parseOverride } from '../../src/lab/balanceOverrides';
import { cellAxes } from '../../src/lab/balanceSpec';
import { cellVerdict, summarizeRuns } from '../../src/lab/balanceStats';
import type { CellSpec, Frame, RecordUnit, RunRow } from '../../src/lab/balanceTypes';
import { summarize } from '../../src/lab/recordRead';
import { germanNote, objectLabel, sceneLabel, defeatReasonLabel } from '../../src/lab/describe';
import { playCellRun } from '../../tools/balance/play';
import { runExperiment } from '../../tools/balance/run';
import { LabPool } from '../../tools/balance/pool';

let data: GameData;
beforeAll(() => {
  data = loadContentFromDisk().data;
});

const row = (o: Partial<RunRow>): RunRow => ({
  seed: 1, run: 0, outcome: 'victory', turns: 10, downs: 0, fallen: [], lost: [], lordDown: false, side: {}, armyLevel: 2, armyPower: 100, deployed: 4, ms: 1, ...o,
});

describe('balance lab review fixes', () => {
  it('a downed unit that dies after a hit was finished off, not bled out; without a hit it bled', () => {
    const ru = (uid: string, team: 'player' | 'enemy'): RecordUnit => ({ uid, id: uid, name: uid, classId: 'soldier', className: 'Soldat', team, level: 1, fromRoster: team === 'player', maxHp: 10, firstFrame: 1 });
    const units = [ru('brenna', 'player'), ru('cade', 'player'), ru('h6', 'enemy')];
    const fu = (uid: string, flags: string[] = []): Frame['units'][number] => [uid, 1, 1, 5, 10, flags];
    const frame = (index: number, turn: number, events: Frame['events']): Frame => ({ index, commandIndex: index, sub: 0, turn, team: 'enemy', text: [], events, units: [fu('brenna'), fu('cade'), fu('h6')] });
    const frames: Frame[] = [
      frame(0, 1, []),
      frame(1, 2, [{ t: 'strike', attacker: 'h6', defender: 'brenna', hit: true, crit: false, dmg: 9, hpAfter: 0, ranged: false, magic: false }, { t: 'downed', unit: 'brenna' }, { t: 'downed', unit: 'cade' }]),
      frame(2, 3, [{ t: 'strike', attacker: 'h6', defender: 'brenna', hit: true, crit: false, dmg: 4, hpAfter: 0, ranged: false, magic: false }, { t: 'died', unit: 'brenna' }]),
      frame(3, 4, [{ t: 'died', unit: 'cade' }]),
    ];
    const s = summarize(units, frames, 4);
    const died = s.losses.filter((l) => l.kind === 'died');
    expect(died.find((l) => l.uid === 'brenna')).toMatchObject({ cause: 'strike', by: 'h6', damage: 4, afterDown: true });
    expect(died.find((l) => l.uid === 'cade')).toMatchObject({ cause: 'bleed', afterDown: true });
    expect(died.find((l) => l.uid === 'cade')!.by).toBeUndefined();
    expect(s.perUnit.find((u) => u.uid === 'h6')!.damageDealt).toBe(13);
  });

  it('parseOverride keeps a # inside the value, and still reads file#path', () => {
    expect(parseOverride('ui.color="#ff0000"')).toMatchObject({ file: 'core/balance', path: 'ui.color', op: 'set', value: '#ff0000' });
    expect(parseOverride('core/balance#ui.color="#ff0000"')).toMatchObject({ file: 'core/balance', path: 'ui.color', value: '#ff0000' });
    expect(parseOverride('acts/act1/maps/m1_1#units[id=h9].level=2')).toMatchObject({ file: 'acts/act1/maps/m1_1', path: 'units[id=h9].level', value: 2 });
  });

  it('the lord-down flag reads the thresholds of balance.yaml and only counts lords that went down in won runs', () => {
    const sim = { ...data.balance.simulation, lordDownMax: 0.25, arrivalMin: 0.5 };
    const defeats = [row({ outcome: 'defeat', lordDown: true }), row({ outcome: 'defeat', lordDown: true }), row({ outcome: 'victory' }), row({ outcome: 'victory' })];
    const s = summarizeRuns(defeats, []);
    expect(s.lordDownRate).toBe(0.5);
    expect(s.lordDownSurvivedRate).toBe(0);
    expect(cellVerdict(s, { node: 'm1_1', difficulty: 'normal', simulation: sim }).flags).not.toContain('lordDown:high');
    const rescued = summarizeRuns([row({ lordDown: true }), row({ lordDown: true }), row({}), row({})], []);
    expect(cellVerdict(rescued, { node: 'm1_1', difficulty: 'normal', simulation: sim }).flags).toContain('lordDown:high');
    expect(cellVerdict(rescued, { node: 'm1_1', difficulty: 'normal', simulation: { ...sim, lordDownMax: 0.6 }, extraFlags: ['level:aboveCap'] }).flags).toEqual(expect.arrayContaining(['level:aboveCap']));
    expect(cellVerdict(rescued, { node: 'm1_1', difficulty: 'normal', simulation: { ...sim, lordDownMax: 0.6 } }).flags).not.toContain('lordDown:high');
  });

  it('cells carry their axis values', () => {
    const cell: CellSpec = { node: 'm1_1', difficulty: 'normal', player: { label: 'standard' }, army: { kind: 'synthetic', level: { expectedOffset: -2 } }, overrideLabel: 'a/b' };
    expect(cellAxes(cell)).toEqual({ node: 'm1_1', difficulty: 'normal', player: 'standard', army: 'E-2', overrides: 'a/b' });
  });

  it('describes objects, scenes, defeat reasons and AI notes in German', () => {
    const ctx = {
      unit: (uid: string) => (uid === 'avatar' ? { uid, id: uid, nameKey: '', name: 'Rhen', classId: 'soldier', level: 1, team: 'player' as const, generic: false, hp: 1 } : undefined),
      maxHp: () => undefined,
      text: () => undefined,
      object: (id: string) => (id === 'v_north' ? { type: 'village', at: [14, 2] as [number, number] } : undefined),
      scene: (id: string) => (id === 's1' ? 'Die Jäger tragen Äxte.' : undefined),
    };
    expect(objectLabel(ctx, 'v_north')).toBe('das Dorf (14,2)');
    expect(objectLabel(ctx, 'zzz')).toBe('zzz');
    expect(sceneLabel(ctx, 's1')).toContain('Die Jäger');
    expect(sceneLabel(ctx, 's2')).toBe('s2');
    expect(defeatReasonLabel(ctx, 'avatar')).toBe('Rhen');
    expect(germanNote('towards errands, maxDanger 1')).toBe('auf dem Weg zu den Besorgungen, höchste Gefahr 1');
    expect(germanNote('something new')).toBe('something new');
  });

  it('an escort NPC of a defeat objective counts as a lord that went down (m1_2)', () => {
    const cell: CellSpec = { node: 'm1_2', difficulty: 'hard', player: { label: 'standard' }, army: { kind: 'synthetic', level: { expectedOffset: -2 } } };
    const rows = [1, 2, 3].map((seed) => playCellRun(data, cell, seed - 1, seed).row);
    const lostLord = rows.filter((r) => r.defeatReason === 'elder');
    expect(lostLord.length).toBeGreaterThan(0);
    for (const r of lostLord) expect(r.lordDown).toBe(true);
  }, 30000); // three simulated battles of a hard map: about 4 s alone

  it('a failing pool task rejects and the pool stays usable', async () => {
    const pool = new LabPool(2);
    const p = pool.submit({ kind: 'enemy', overrides: [], cell: { node: 'nope', difficulty: 'normal', player: { label: 'standard' }, army: { kind: 'fresh' } } });
    await expect(p).rejects.toThrow();
    await pool.close();
  }, 30000);

  it('a campaign cell does not depend on the other nodes of its experiment', async () => {
    const cell = (node: string): CellSpec => ({ node, difficulty: 'normal', player: { label: 'standard' }, army: { kind: 'campaign', profile: 'standard' } });
    const spec = (id: string, nodes: string[]) => ({ id, title: id, seed: 1, runs: 1, cells: nodes.map(cell).map((c, i) => ({ ...c, label: `${c.node}#${i}` })) });
    const side = 'n2';
    const alone = await runExperiment(spec('a', ['m1_6']), { workers: 1, cache: false });
    const together = await runExperiment(spec('b', [side, 'm1_6']), { workers: 1, cache: false });
    const pick = (r: typeof alone, node: string) => r.cells.find((c) => c.spec.node === node)!.runs.map((x) => ({ ...x, ms: 0 }));
    expect(pick(together, 'm1_6')).toEqual(pick(alone, 'm1_6'));
  }, 120000); // two campaign simulations up to m1_6 (about 20 s): the point of the test is that they must agree
});
