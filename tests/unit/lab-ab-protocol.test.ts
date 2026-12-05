import { describe, expect, it } from 'vitest';
import type { ContentView } from '../../src/lab/balanceApi';
import type { BattleRecord } from '../../src/lab/balanceTypes';
import { aggregateWhy } from '../../src/lab/whyAggregate';
import { applyArmy, buildVariantInput, emptyArmy, emptyVariant, handEdit, variantLines } from '../../src/devtools/lab/model/versuchKnobs';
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
