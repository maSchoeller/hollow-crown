import { describe, expect, it } from 'vitest';
import type { ContentView } from '../../src/lab/balanceApi';
import type { BattleRecord, CellResult, ExperimentResult, Frame } from '../../src/lab/balanceTypes';
import { aggregateWhy } from '../../src/lab/whyAggregate';
import { goalTiles, sections, stepFrame, tilesAt } from '../../src/devtools/lab/protocol/model';
import { pairCells, pairSummary } from '../../src/devtools/lab/views/abDiff';
import { applyArmy, buildVariantInput, emptyArmy, emptyVariant, handEdit, variantLines } from '../../src/devtools/lab/views/abKnobs';
import { readBalanceView, readMapView } from '../../tools/balance/ui/contentView';
import { loadContentWithOverrides } from '../../tools/simOverrides';

const balance = readBalanceView(process.cwd());
const m11 = readMapView(process.cwd(), 'm1_1', 'm1_1_steckbriefe')!;

describe('lab A/B knobs: override lines', () => {
  it('turns the level bonus of normal into the exact balance override', () => {
    const v = emptyVariant();
    v.difficulty.normal = { enemyLevelBonus: '2, 3' };
    const out = variantLines(v, balance, {});
    expect(out.errors).toEqual([]);
    expect(out.lines).toEqual(['core/balance#difficulty.normal.enemyLevelBonus=[2,3]']);
    expect(handEdit(out.lines[0]!)).toBe('content/core/balance.yaml: difficulty.normal.enemyLevelBonus = [2,3]');
  });

  it('skips values equal to the current one and reports bad numbers', () => {
    const v = emptyVariant();
    v.difficulty.hard = { enemyStatPercent: '15' };
    v.experience = { killBase: 'viel' };
    const out = variantLines(v, balance, {});
    expect(out.lines).toEqual([]);
    expect(out.errors.join(' ')).toContain('killBase');
  });

  it('replaces a whole difficulty block when a key does not exist yet, and the engine accepts the lines', () => {
    const v = emptyVariant();
    v.difficulty.easy = { aiDangerAware: true };
    v.experience = { killBase: '40' };
    v.curveFactor = '90';
    const out = variantLines(v, balance, {});
    expect(out.errors).toEqual([]);
    expect(out.lines.some((l) => l.startsWith('core/balance#difficulty.easy={'))).toBe(true);
    const loaded = loadContentWithOverrides(out.lines);
    expect(loaded.data.balance.difficulty.easy.aiDangerAware).toBe(true);
    expect(loaded.data.balance.experience.killBase).toBe(40);
    expect(loaded.data.balance.levelCurve[0]).toBe(Math.round(loadContentWithOverrides([]).data.balance.levelCurve[0]! * 0.9)); // 90 % of the first step (70 XP since D4)
  });

  it('edits enemy units of a mission: level steps and difficulty tags, both applied by the engine', () => {
    const tagged = m11.units.find((u) => u.difficulty);
    const plain = m11.units.find((u) => !u.difficulty)!;
    expect(tagged && plain).toBeTruthy();
    const v = emptyVariant();
    v.maps.m1_1 = { units: { [plain.path]: { levelDelta: 1, difficulty: ['normal', 'hard'] }, [tagged!.path]: { levelDelta: -1 } }, waveTurn: { 0: 6 } };
    const out = variantLines(v, balance, { m1_1: m11 });
    expect(out.errors).toEqual([]);
    expect(out.lines.some((l) => l.includes(`#${plain.path}={`))).toBe(true);
    expect(out.lines).toContain(`${m11.file}#${tagged!.path}.level-=1`);
    expect(out.lines).toContain(`${m11.file}#reinforcements[0].turn=6`);
    expect(() => loadContentWithOverrides(out.lines)).not.toThrow();
  });

  it('rejects a unit that would be on no difficulty and bad free lines', () => {
    const plain = m11.units.find((u) => !u.difficulty)!;
    const v = emptyVariant();
    v.maps.m1_1 = { units: { [plain.path]: { levelDelta: 0, difficulty: [] } }, waveTurn: {} };
    v.free = 'core/balance#experience.killBase=38\nkaputt';
    const out = variantLines(v, balance, { m1_1: m11 });
    expect(out.lines).toContain('core/balance#experience.killBase=38');
    expect(out.errors.length).toBe(2);
  });
});

describe('lab A/B knobs: army and variant input', () => {
  const patchOps = [{ op: 'upgrade', description: '' }];
  it('keeps the base army unless something changed, and refuses extras on a campaign army', () => {
    const base = { kind: 'campaign', profile: 'average' } as const;
    expect(applyArmy(base, emptyArmy(), patchOps)).toEqual({ army: base, errors: [] });
    expect(applyArmy(base, { ...emptyArmy(), weaponUpgrade: '3' }, patchOps).errors.length).toBe(1);
  });

  it('builds a synthetic army with gear, promotion and a checked patch', () => {
    const { army, errors } = applyArmy({ kind: 'fresh' }, { mode: 'synthetic', level: 'E+1', weaponUpgrade: '2', armorUpgrade: '', promote: 'a', patch: '{"op":"upgrade","slot":"mainHand","level":3}\n{"op":"nope"}' }, patchOps);
    expect(army).toMatchObject({ kind: 'synthetic', level: { expectedOffset: 1 }, gear: { weaponUpgrade: 2 }, promote: 'a', patch: [{ op: 'upgrade' }] });
    expect(errors.length).toBe(1);
  });

  it('appends the variant lines last and keeps the labels so cells pair up', () => {
    const cell = { node: 'm1_1', difficulty: 'normal' as const, player: { label: 'average', profile: 'average' }, army: { kind: 'campaign' as const, profile: 'average' } };
    const input = buildVariantInput({ id: 'v', title: 'V', seed: 1, runs: 4, cells: [cell], lines: ['core/balance#experience.killBase=38'], army: (a) => a });
    expect(input.cells![0]!.label).toBe('m1_1/normal/average/campaign');
    expect(input.cells![0]!.overrides).toEqual([{ file: 'core/balance', path: 'experience.killBase', op: 'set', value: 38 }]);
  });
});

const cellOf = (label: string, win: number, n: number, over: Partial<CellResult> = {}): CellResult =>
  ({
    key: label,
    specKey: label,
    label,
    axes: { node: 'm1_1', difficulty: 'normal', player: 'average', army: 'campaign' },
    spec: { node: 'm1_1', difficulty: 'normal', player: { label: 'average' }, army: { kind: 'fresh' } },
    runs: Array.from({ length: n }, (_, i) => ({ seed: i + 1, run: i, outcome: i < Math.round(win * n) ? 'victory' : 'defeat' })),
    stats: { n, arrived: n, winRate: win, winCI: [Math.max(0, win - 0.1), Math.min(1, win + 0.1)], downsAvg: 1, lordDownRate: 0, turns: { p50: 5 } },
    verdict: { status: 'ok', flags: [], corridor: {} },
    ...over,
  }) as unknown as CellResult;
const expOf = (id: string, cells: CellResult[]): ExperimentResult => ({ spec: { id, seed: 1, runs: 10, cells: [] }, cells, contentHash: 'c', engineHash: 'e' }) as unknown as ExperimentResult;

describe('lab A/B diff', () => {
  it('pairs by label, sorts by the size of the effect and says what moved', () => {
    const a = expOf('a', [cellOf('x', 0.5, 10), cellOf('y', 0.8, 10)]);
    const b = expOf('b', [cellOf('x', 0.5, 10), cellOf('y', 0.3, 10)]);
    const p = pairCells(a, b);
    expect(p.rows.map((r) => r.diff.label)).toEqual(['y', 'x']);
    expect(p.rows[0]!.diff.lost).toBe(5);
    expect(pairSummary(p)).toContain('1 von 2 Zellen');
  });
});

const frame = (index: number, turn: number, sub: number, commandIndex: number, team: Frame['team'] = 'player'): Frame => ({ index, turn, sub, commandIndex, team, text: [], events: [], units: [] });

describe('lab protocol viewer model', () => {
  const frames = [frame(0, 1, 0, -1), frame(1, 1, 0, 0), frame(2, 1, 1, 1, 'enemy'), frame(3, 1, 0, 2), frame(4, 2, 0, 3), frame(5, 2, 0, 4)];
  it('steps by frame, command and round, clamped to the record', () => {
    expect(stepFrame(frames, 0, 'frame', -1)).toBe(0);
    expect(stepFrame(frames, 1, 'frame', 1)).toBe(2);
    expect(stepFrame(frames, 1, 'command', 1)).toBe(3);
    expect(stepFrame(frames, 2, 'round', 1)).toBe(4);
    expect(stepFrame(frames, 5, 'round', 1)).toBe(5);
    expect(stepFrame(frames, 5, 'round', -1)).toBe(4);
    expect(stepFrame(frames, 4, 'round', -1)).toBe(0);
  });
  it('groups the text by round and phase', () => {
    expect(sections(frames).map((s) => `${s.turn}/${s.team}:${s.frames.join(',')}`)).toEqual(['1/player:0,1', '1/enemy:2', '1/player:3', '2/player:4,5']);
  });
  it('marks goal tiles and applies terrain changes up to a frame', () => {
    expect(goalTiles({ type: 'seize', area: { rect: [1, 1, 2, 2] } }).length).toBe(4);
    expect(goalTiles({ type: 'rout' })).toEqual([]);
    const rec = { map: { width: 2, height: 1, tiles: [0, 0] }, frames: [{ ...frame(0, 1, 0, -1) }, { ...frame(1, 1, 0, 0), tiles: [[1, 0, 2] as [number, number, number]] }] } as unknown as BattleRecord;
    expect(tilesAt(rec, 0)).toEqual([0, 0]);
    expect(tilesAt(rec, 1)).toEqual([0, 2]);
  });
});

describe('lab why aggregate', () => {
  it('counts who fell, in which round and by which class, and links the first loss', () => {
    const units = [
      { uid: 'p1', id: 'lucan', name: 'Lucan', team: 'player', className: 'Ritter' },
      { uid: 'e1', id: 'h1', name: 'Bandit h1', team: 'enemy', className: 'Räuber' },
    ];
    const rec = (seed: number, turn: number): BattleRecord =>
      ({
        seed,
        outcome: 'defeat',
        turns: turn,
        defeatReason: 'lucan',
        units,
        summary: {
          losses: [{ uid: 'p1', name: 'Lucan', kind: 'downed', turn, frame: seed * 10, by: 'e1', byName: 'Bandit h1', cause: 'strike', damage: 9, foesAlive: 4 }],
          foesAliveAtEnd: 3,
          perUnit: [{ uid: 'p1', name: 'Lucan', team: 'player', damageDealt: 12, kills: 1, untilTurn: turn, fate: 'downed' }],
          damage: { player: 12, enemy: 9 },
        },
      }) as unknown as BattleRecord;
    const a = aggregateWhy([rec(1, 3), rec(2, 3), rec(3, 5)]);
    expect(a.whoFell).toEqual([{ key: 'Lucan', n: 3 }]);
    expect(a.byRound).toEqual([{ key: '3', n: 2 }, { key: '5', n: 1 }]);
    expect(a.byFoeClass[0]).toEqual({ key: 'Räuber', n: 3 });
    expect(a.runs[1]!.firstLoss?.frame).toBe(20);
    expect(a.outcomes[0]!.key).toBe('Niederlage (Lucan)');
    expect(a.endRound.median).toBe(3);
  });
});

void (null as unknown as ContentView);
