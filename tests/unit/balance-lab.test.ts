import { beforeAll, describe, expect, it } from 'vitest';
import { loadContentFromDisk } from '../../src/content/node';
import { effectiveLevel, type CampaignState, type GameData } from '../../src/core';
import { diffExperiments } from '../../src/lab/balanceDiff';
import { applyOverride, OverrideError, overrideToString, parseOverride, parsePath, resolveFile } from '../../src/lab/balanceOverrides';
import { expandMatrix, parseExperiment, resolveExperiment, SpecError } from '../../src/lab/balanceSpec';
import { cellVerdict, summarizeRuns, turnStats, wilson } from '../../src/lab/balanceStats';
import type { CellResult, CellSpec, ExperimentResult, RunRow } from '../../src/lab/balanceTypes';
import { ArmyError, buildSynthetic } from '../../tools/balance/army';
import { cellKeys } from '../../tools/balance/run';
import { campaignAt } from '../../tools/simMap';
import { loadContentWithOverrides } from '../../tools/simOverrides';

let data: GameData;
beforeAll(() => {
  data = loadContentFromDisk().data;
});

const row = (o: Partial<RunRow>): RunRow => ({
  seed: 1, run: 0, outcome: 'victory', turns: 10, downs: 0, fallen: [], lost: [], lordDown: false, side: {}, armyLevel: 2, armyPower: 100, deployed: 4, ms: 1, ...o,
});

describe('balance lab: spec matrix', () => {
  it('expands nodes x difficulties x players x armies x override sets, nodes slowest, $player resolved', () => {
    const cells = expandMatrix({
      nodes: ['m1_1', 'm1_2'],
      difficulties: ['easy', 'hard'],
      players: ['standard', { label: 'careful', profile: 'cautious' }],
      armies: [{ kind: 'campaign', profile: '$player' }, { kind: 'fresh' }],
      overrideSets: [{ label: 'base', overrides: [] }, { label: 'lvl', overrides: ['acts/act1/maps/m1_1#units[id=h9].level=3'] }],
    });
    expect(cells).toHaveLength(2 * 2 * 2 * 2 * 2);
    expect(cells[0]).toMatchObject({ node: 'm1_1', difficulty: 'easy', player: { label: 'standard' }, army: { kind: 'campaign', profile: 'standard' }, overrideLabel: 'base' });
    expect(cells[1]!.overrides?.[0]).toMatchObject({ file: 'acts/act1/maps/m1_1', op: 'set', value: 3 });
    expect(cells[4]!.army).toEqual({ kind: 'campaign', profile: 'cautious' });
    expect(cells.at(-1)).toMatchObject({ node: 'm1_2', difficulty: 'hard' });
  });

  it('resolves labels (unique), global overrides first, runs and seed from the options', () => {
    const input = parseExperiment({
      id: 'x', title: 't', seed: 3, runs: 5, overrides: ['core/balance#experience.killBase=40'],
      matrix: { nodes: ['m1_1'], difficulties: ['normal'], players: ['standard'], armies: [{ kind: 'fresh' }, { kind: 'synthetic', level: { expectedOffset: -1 } }] },
      cells: [{ node: 'm1_1', difficulty: 'normal', player: { label: 'standard' }, army: { kind: 'fresh' } }],
    });
    const spec = resolveExperiment(input, { runs: 9, extra: ['core/balance#experience.killBase+=1'] });
    expect(spec.runs).toBe(9);
    expect(spec.seed).toBe(3);
    expect(spec.cells.map((c) => c.label)).toEqual(['m1_1/normal/standard/fresh', 'm1_1/normal/standard/E-1', 'm1_1/normal/standard/fresh#2']);
    expect(spec.cells[0]!.overrides?.map((o) => o.op)).toEqual(['set', 'add']);
  });

  it('rejects typos in a spec with the path', () => {
    expect(() => parseExperiment({ id: 'x', title: 't', cells: [{ node: 'm1_1', difficulty: 'medium', player: { label: 'a' }, army: { kind: 'fresh' } }] })).toThrow(SpecError);
    expect(() => parseExperiment({ id: 'x', title: 't', seed: 1, runs: 1 })).toThrow(/matrix or cells/);
    expect(() => parseExperiment({ id: 'bad id', title: 't', matrix: { nodes: ['a'], difficulties: ['easy'], players: ['standard'], armies: [{ kind: 'fresh', lvl: 1 }] } })).toThrow(/id|armies/);
  });
});

describe('balance lab: overrides', () => {
  it('parses file#path with all operators and the --set form', () => {
    expect(parseOverride('experience.killBase=38')).toEqual({ file: 'core/balance', path: 'experience.killBase', op: 'set', value: 38 });
    expect(parseOverride('acts/act1/maps/m1_1#units[id=h9].level=2')).toEqual({ file: 'acts/act1/maps/m1_1', path: 'units[id=h9].level', op: 'set', value: 2 });
    expect(parseOverride('core/classes#soldier.base.hp+=3').op).toBe('add');
    expect(parseOverride('core/classes#soldier.base.hp*=1.5').value).toBe(1.5);
    expect(parseOverride('acts/act1/maps/m1_1#units<<{ id: z, level: 1 }')).toMatchObject({ op: 'append', value: { id: 'z', level: 1 } });
    expect(parseOverride('acts/act1/maps/m1_1#units[id=h9]$remove')).toMatchObject({ op: 'remove', path: 'units[id=h9]' });
    expect(parseOverride(overrideToString(parseOverride('core/balance#levelCurve[4]=120')))).toEqual(parseOverride('core/balance#levelCurve[4]=120'));
    expect(() => parseOverride('core/balance#nothing')).toThrow(OverrideError);
    expect(parsePath('a.b[2].c[id=x]')).toEqual([{ key: 'a' }, { key: 'b' }, { index: 2 }, { key: 'c' }, { match: ['id', 'x'] }]);
  });

  it('edits nested objects, lists by index and [key=value], root lists by id, and says where a path breaks', () => {
    const files: Record<string, unknown> = {
      'content/acts/act1/maps/m1_1_x.yaml': { units: [{ id: 'a', level: 1 }, { id: 'b', level: 2 }], reinforcements: [{ turn: 4, units: [{ level: 2 }] }] },
      'content/core/classes.yaml': [{ id: 'vanguard', legacyIds: ['soldier'], base: { hp: 20 } }],
    };
    applyOverride(files, parseOverride('acts/act1/maps/m1_1#units[id=b].level+=3'));
    applyOverride(files, parseOverride('acts/act1/maps/m1_1#reinforcements[0].units[0].level=7'));
    applyOverride(files, parseOverride('core/classes#soldier.base.hp*=2'));
    applyOverride(files, parseOverride('acts/act1/maps/m1_1#units<<{ id: c, level: 9 }'));
    applyOverride(files, parseOverride('acts/act1/maps/m1_1#units[id=a]$remove'));
    const m = files['content/acts/act1/maps/m1_1_x.yaml'] as { units: Array<{ id: string; level: number }>; reinforcements: Array<{ units: Array<{ level: number }> }> };
    expect(m.units).toEqual([{ id: 'b', level: 5 }, { id: 'c', level: 9 }]);
    expect(m.reinforcements[0]!.units[0]!.level).toBe(7);
    expect((files['content/core/classes.yaml'] as Array<{ base: { hp: number } }>)[0]!.base.hp).toBe(40);
    expect(() => applyOverride(files, parseOverride('acts/act1/maps/m1_1#units[id=zz].level=1'))).toThrow(/no list element with id=zz/);
    expect(() => applyOverride(files, parseOverride('acts/act1/maps/m1_1#units[7].level=1'))).toThrow(/out of range/);
    expect(() => applyOverride(files, parseOverride('acts/act1/maps/m1_1#units[id=b].lvl=1'))).toThrow(/no key "lvl"/);
    expect(() => applyOverride(files, parseOverride('acts/act1/maps/m1_1#units[id=b].id+=1'))).toThrow(/needs a number/);
    expect(() => applyOverride(files, parseOverride('acts/act1/nope#x=1'))).toThrow(/no such content file/);
    expect(resolveFile(files, 'm1_1')).toBe('content/acts/act1/maps/m1_1_x.yaml');
  });

  it('changes a real map and class, keeps the schema check, and leaves the disk content alone', () => {
    const changed = loadContentWithOverrides(['acts/act1/maps/m1_1#units[id=h9].level=6', 'core/classes#soldier.base.hp+=5', 'core/balance#experience.killBase=99']).data;
    const map = Object.values(changed.maps).find((m) => m.id.startsWith('m1_1'))!;
    expect(map.units.find((u) => u.id === 'h9')!.level).toBe(6);
    expect(changed.classes.vanguard!.base.hp).toBe(data.classes.vanguard!.base.hp + 5);
    expect(changed.balance.experience.killBase).toBe(99);
    expect(data.balance.experience.killBase).not.toBe(99);
    expect(() => loadContentWithOverrides(['acts/act1/maps/m1_1#units[id=h9].level=abc'])).toThrow(/overrides break the content/);
  });
});

describe('balance lab: statistics and verdict', () => {
  it('Wilson interval matches known values and handles the edges', () => {
    const [lo, hi] = wilson(8, 10);
    expect(lo).toBeCloseTo(0.4902, 3);
    expect(hi).toBeCloseTo(0.9433, 3);
    expect(wilson(0, 0)).toEqual([0, 1]);
    expect(wilson(10, 10)[1]).toBe(1);
    expect(wilson(0, 10)[0]).toBe(0);
    expect(wilson(0, 10)[1]).toBeCloseTo(0.2775, 3);
  });

  it('aggregates rows: win rate over arrived runs, downs, lord down, timeouts, defeat reasons, side objectives', () => {
    const rows = [
      row({ run: 0, turns: 8, downs: 1, side: { s: true } }),
      row({ run: 1, turns: 12, side: { s: false } }),
      row({ run: 2, outcome: 'defeat', defeatReason: 'unit_dies:avatar', lordDown: true, downs: 2 }),
      row({ run: 3, outcome: 'timeout', turns: 41 }),
      row({ run: 4, outcome: 'notArrived', turns: 0 }),
    ];
    const s = summarizeRuns(rows, ['s']);
    expect(s).toMatchObject({ n: 5, arrived: 4, arrivalRate: 0.8, winRate: 0.5, lordDownRate: 0.25, timeoutRate: 0.25, downsAvg: 0.75 });
    expect(s.defeatReasons).toEqual({ 'unit_dies:avatar': 1, timeout: 1 });
    expect(s.side).toEqual({ s: 0.25 });
    expect(s.turns).toEqual(turnStats([8, 12]));
  });

  it('the verdict follows the corridor per difficulty and skips downs for win-only nodes', () => {
    const sim = data.balance.simulation;
    const stats = (win: number, downs: number, arrived = 20) => summarizeRuns(Array.from({ length: arrived }, (_, i) => row({ run: i, outcome: i < win * arrived ? 'victory' : 'defeat', downs })), []);
    const v = (node: string, difficulty: 'easy' | 'normal' | 'hard', s: ReturnType<typeof stats>) => cellVerdict(s, { node, difficulty, simulation: sim });
    expect(v('m1_1', 'normal', stats(0.9, 0.8)).status).toBe('ok');
    expect(v('m1_1', 'normal', stats(0.5, 0.8))).toMatchObject({ status: 'tooHard', flags: expect.arrayContaining(['win:low']) });
    expect(v('m1_1', 'normal', stats(0.9, 2)).flags).toContain('downs:high');
    expect(v('m1_1', 'normal', stats(0.9, 0)).status).toBe('tooEasy');
    expect(v('m1_1', 'easy', stats(1, 0.2)).status).toBe('ok');
    expect(v('m1_1', 'hard', stats(0.5, 9)).status).toBe('ok');
    expect(v('m1_1', 'hard', stats(0.95, 0)).status).toBe('tooEasy');
    expect(v('prologue', 'normal', stats(0.9, 5)).status).toBe('ok');
    expect(v('prologue', 'normal', stats(0.9, 5)).corridor.downsChecked).toBe(false);
    expect(v('m1_1', 'normal', summarizeRuns([row({ outcome: 'notArrived' })], [])).status).toBe('noData');
    expect(cellVerdict(stats(0.9, 0.8), { node: 'm1_1', difficulty: 'normal', simulation: sim, armyLevel: 5, expectedLevel: 2 }).flags).toContain('level:high');
  });
});

describe('balance lab: cell keys and diff', () => {
  const cell: CellSpec = { node: 'm1_1', difficulty: 'normal', player: { label: 'standard', profile: 'standard' }, army: { kind: 'fresh' } };
  it('the key is stable, ignores the label and changes with every input', () => {
    const k = cellKeys(cell, 1, 20, 'c', 'e');
    expect(cellKeys({ ...cell, label: 'other name' }, 1, 20, 'c', 'e')).toEqual(k);
    expect(cellKeys({ ...cell, player: { profile: 'standard', label: 'standard' } }, 1, 20, 'c', 'e')).toEqual(k);
    expect(cellKeys({ ...cell, death: 'standard' }, 1, 20, 'c', 'e')).toEqual(k);
    for (const other of [
      cellKeys(cell, 2, 20, 'c', 'e'),
      cellKeys(cell, 1, 21, 'c', 'e'),
      cellKeys(cell, 1, 20, 'c2', 'e'),
      cellKeys(cell, 1, 20, 'c', 'e2'),
      cellKeys({ ...cell, difficulty: 'hard' }, 1, 20, 'c', 'e'),
      cellKeys({ ...cell, overrides: [{ file: 'core/balance', path: 'a', op: 'set', value: 1 }] }, 1, 20, 'c', 'e'),
      cellKeys({ ...cell, army: { kind: 'synthetic', level: 3 } }, 1, 20, 'c', 'e'),
    ])
      expect(other.key).not.toBe(k.key);
    expect(cellKeys({ ...cell, difficulty: 'hard' }, 1, 20, 'c', 'e').specKey).not.toBe(k.specKey);
    expect(cellKeys(cell, 2, 20, 'c', 'e').specKey).toBe(k.specKey);
  });

  it('pairs cells by label and counts flipped runs by seed', () => {
    const mk = (label: string, outcomes: Array<'victory' | 'defeat'>): CellResult => {
      const rows = outcomes.map((o, i) => row({ run: i, seed: 1 + i, outcome: o }));
      return { key: label, specKey: label, spec: cell, label, runs: rows, stats: summarizeRuns(rows, []), verdict: { corridor: { downsChecked: true }, status: 'ok', flags: [] } } as unknown as CellResult;
    };
    const exp = (cells: CellResult[]) => ({ cells }) as ExperimentResult;
    const d = diffExperiments(exp([mk('a', ['victory', 'defeat', 'defeat', 'victory']), mk('only-a', ['victory'])]), exp([mk('a', ['victory', 'victory', 'defeat', 'defeat']), mk('only-b', ['victory'])]));
    expect(d.rows).toHaveLength(1);
    expect(d.rows[0]).toMatchObject({ label: 'a', winA: 0.5, winB: 0.5, gained: 1, lost: 1, paired: 4 });
    expect(d.onlyA).toEqual(['only-a']);
    expect(d.onlyB).toEqual(['only-b']);
  });
});

describe('balance lab: synthetic army', () => {
  const build = (seed: number, spec: Parameters<typeof buildSynthetic>[3]): CampaignState => {
    const c = campaignAt(data, seed, 'm1_4', 'normal', 'standard');
    buildSynthetic(data, c, 'm1_4', spec);
    return c;
  };

  it('levels everyone to the requested level, deterministically per seed, differently across seeds', () => {
    const a = build(7, { kind: 'synthetic', level: 6 });
    const b = build(7, { kind: 'synthetic', level: 6 });
    expect(a.roster.length).toBeGreaterThan(3);
    expect(a.roster.every((u) => u.level >= 6)).toBe(true);
    expect(a.roster).toEqual(b.roster);
    expect(build(8, { kind: 'synthetic', level: 6 }).roster.map((u) => u.stats)).not.toEqual(a.roster.map((u) => u.stats));
    // expected level + offset: m1_4 expects level 5 (re-anchored 2026-12-05)
    expect(Math.min(...build(7, { kind: 'synthetic', level: { expectedOffset: 2 } }).roster.map((u) => u.level))).toBe(7);
  });

  it('applies gear tiers and patches in order and rejects unknown ids and impossible equipment', () => {
    const c = build(3, {
      kind: 'synthetic',
      level: 5,
      gear: { weaponUpgrade: 2 },
      patch: [
        { op: 'upgrade', units: { top: 1 }, slot: 'mainHand', level: 4 },
        { op: 'gold', amount: 1234 },
        { op: 'sparks', count: 2 },
        { op: 'deploy', strategy: 'strongest', max: 3 },
      ],
    });
    const main = c.roster.map((u) => u.equip.mainHand).filter(Boolean);
    expect(main.some((i) => i!.upgrade === 4)).toBe(true);
    expect(main.some((i) => i!.upgrade === 2)).toBe(true);
    expect(c.gold).toBe(1234);
    expect(c.convoy.filter((i) => i.def === 'ember_spark')).toHaveLength(2);
    const bad = (patch: Parameters<typeof buildSynthetic>[3]['patch']) => () => build(3, { kind: 'synthetic', level: 2, patch });
    expect(bad([{ op: 'equip', item: 'no_such_item' }])).toThrow(ArmyError);
    expect(bad([{ op: 'skill', skill: 'no_such_skill' }])).toThrow(/unknown skill/);
    expect(bad([{ op: 'level', units: ['ghost'], level: 3 }])).toThrow(/not in the company/);
    expect(bad([{ op: 'rune', slot: 'mainHand', runes: ['rune_x', 'rune_y', 'rune_z', 'rune_w', 'rune_v'] }])).toThrow(ArmyError);
    expect(bad([{ op: 'room', room: 'smith', level: 9 }])).toThrow(/goes up to level/);
  });

  it('the effective level of a promoted unit counts the pro offset', () => {
    const c = build(4, { kind: 'synthetic', level: 10, promote: 'a' });
    const promoted = c.roster.filter((u) => data.classes[u.classId]!.tier === 'pro');
    expect(promoted.length).toBeGreaterThan(0);
    for (const u of promoted) expect(effectiveLevel(data, u)).toBe(u.level + data.balance.experience.advancedLevelOffset);
  });
});
