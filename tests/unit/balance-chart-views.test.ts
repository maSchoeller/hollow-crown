import { describe, expect, it } from 'vitest';
import { spreadLabels } from '../../src/devtools/lab/charts/LineChart';
import { campaignPlayers, outsideSentences } from '../../src/devtools/lab/views/campaignData';
import { clampNote, levelRows, levelRowLabel, levelSentence, offsetLabel, sweepSeries, variantOf } from '../../src/devtools/lab/views/levelCurveData';
import { pairedVerdict, playerRows, signTestP } from '../../src/devtools/lab/views/strategiesData';
import { summarizeRuns } from '../../src/lab/balanceStats';
import type { CellResult, ExperimentResult, RunRow } from '../../src/lab/balanceTypes';
import type { LabMeta } from '../../src/lab/balanceApi';

const row = (seed: number, won: boolean): RunRow => ({ seed, run: seed - 1, outcome: won ? 'victory' : 'defeat', turns: 8, downs: won ? 0 : 2, fallen: [], lost: [], lordDown: false, side: {}, armyLevel: 3, armyPower: 100, deployed: 6, ms: 1 });

function cell(o: { node?: string; difficulty?: 'easy' | 'normal' | 'hard'; player?: string; army?: CellResult['spec']['army']; armyLabel?: string; wins: boolean[]; status?: CellResult['verdict']['status']; flags?: string[]; level?: number; expected?: number }): CellResult {
  const runs = o.wins.map((w, i) => row(i + 1, w));
  const node = o.node ?? 'm1_1';
  const difficulty = o.difficulty ?? 'normal';
  const player = o.player ?? 'average';
  const army = o.army ?? { kind: 'campaign', profile: player };
  return {
    key: `${node}-${difficulty}-${player}-${o.armyLabel ?? army.kind}-${JSON.stringify(army)}`,
    specKey: 'x',
    spec: { node, difficulty, player: { label: player }, army },
    label: `${node}/${difficulty}/${player}`,
    axes: { node, difficulty, player, army: o.armyLabel ?? army.kind },
    runs,
    stats: summarizeRuns(runs, []),
    army: { levelAvg: o.level ?? 3, expectedLevel: o.expected ?? 3, powerAvg: 100, deployedAvg: 6, units: [] },
    enemy: { count: 5, levelAvg: 3, power: 100, reinforcements: { count: 0, levelAvg: 0, power: 0, waves: [] }, byDifficultyTag: {}, units: [] },
    verdict: { corridor: { winMin: 0.75, winMax: 1, downsChecked: false }, status: o.status ?? 'ok', flags: o.flags ?? [] },
    ms: 1,
  };
}
const exp = (cells: CellResult[]): ExperimentResult => ({ spec: { id: 't', title: 't', seed: 1, runs: 4, cells: [] }, contentHash: 'c', engineHash: 'e', overridesHash: 'o', startedAt: '', finishedAt: '', cells });

describe('level curve', () => {
  const syn = (off: number, wins: boolean[], status: CellResult['verdict']['status'], flags: string[] = []) =>
    cell({ army: { kind: 'synthetic', level: { expectedOffset: off } }, armyLabel: offsetLabel(off), wins, status, flags, expected: 2 });
  const e = exp([syn(-1, [false, false, true, false], 'tooHard'), syn(0, [true, false, true, true], 'tooHard'), syn(1, [true, true, true, true], 'ok'), syn(2, [true, true, true, true], 'tooEasy')]);

  it('reads series with absolute levels sorted', () => {
    const s = sweepSeries(e, 'm1_1');
    expect(s).toHaveLength(1);
    expect(s[0]!.points.map((p) => p.level)).toEqual([1, 2, 3, 4]);
    expect(s[0]!.points.map((p) => p.offset)).toEqual([-1, 0, 1, 2]);
  });

  it('states from which level the difficulty is in the corridor', () => {
    const text = levelSentence(sweepSeries(e, 'm1_1')[0], 'normal', 2);
    expect(text).toContain('ab Armee-Stufe 3 im Ziel');
    expect(text).toContain('erwartet: 2');
    expect(text).toContain('Ab Stufe 4: zu leicht');
    expect(text).toContain('Bei der erwarteten Stufe: zu schwer');
  });

  it('handles never-in-target and no data', () => {
    const hard = exp([syn(0, [false, false, false, false], 'tooHard')]);
    expect(levelSentence(sweepSeries(hard, 'm1_1')[0], 'hard', 2)).toContain('nicht im Ziel');
    expect(levelSentence(undefined, 'easy', 2)).toContain('keine Daten');
  });

  it('labels variants and clamps', () => {
    const c = cell({ army: { kind: 'synthetic', level: 4, gear: { weaponUpgrade: 2 }, promote: 'a' }, wins: [true], flags: ['level:belowUnit'] });
    expect(variantOf(c)).toBe('Waffe +2, befördert (a)');
    expect(clampNote(c)).toContain('nach unten');
    expect(offsetLabel(-2)).toBe('E−2');
  });
});

describe('level curve with clamped armies', () => {
  const syn = (off: number, level: number, wins: boolean[], status: CellResult['verdict']['status'], flags: string[] = []) =>
    cell({ army: { kind: 'synthetic', level: { expectedOffset: off } }, armyLabel: offsetLabel(off), wins, status, flags, expected: 2, level });
  const e = exp([
    syn(-2, 1.5, [false, true, false, false], 'tooHard', ['level:belowUnit']),
    syn(-1, 1.5, [false, true, false, false], 'tooHard', ['level:belowUnit']),
    syn(0, 2.25, [true, true, true, true], 'ok'),
    syn(1, 3, [true, true, true, true], 'tooEasy', ['downs:low']),
  ]);

  it('puts clamped armies at their real level and merges identical ones', () => {
    const s = sweepSeries(e, 'm1_1')[0]!;
    expect(s.points.map((p) => p.level)).toEqual([1.5, 2, 3]);
    expect(s.points[0]!.clamped).toBe(true);
    expect(s.points[0]!.offsets).toEqual([-2, -1]);
    const rows = levelRows([s]);
    expect(levelRowLabel(rows[0]!)).toBe('Stufe 1,5 (begrenzt)');
    expect(Math.min(...rows.map((r) => r.level))).toBeGreaterThanOrEqual(1);
  });

  it('never counts a clamped point as the first level in the corridor', () => {
    const ok = exp([syn(-1, 1.5, [true, true, true, true], 'ok', ['level:belowUnit']), syn(0, 2, [false, false, false, true], 'tooHard'), syn(1, 3, [true, true, true, true], 'ok')]);
    const text = levelSentence(sweepSeries(ok, 'm1_1')[0], 'normal', 2);
    expect(text).toContain('ab Armee-Stufe 3 im Ziel');
    expect(text).toContain('tatsächlich Stufe 1,5');
  });

  it('names the deciding criterion and the doubt', () => {
    const text = levelSentence(sweepSeries(e, 'm1_1')[0], 'normal', 2);
    expect(text).toContain('kaum Niedergestreckte');
    const doubt = exp([syn(0, 2, [true, false, true, true], 'tooHard', ['win:low', 'win:uncertain'])]);
    expect(levelSentence(sweepSeries(doubt, 'm1_1')[0], 'normal', 2)).toContain('vermutlich zu schwer (niedrige Siegquote)');
  });
});

describe('paired verdict', () => {
  it('needs a significant difference, not a single flipped run', () => {
    expect(pairedVerdict({ gained: 1, lost: 0 })).toBe('same');
    expect(pairedVerdict({ gained: 1, lost: 2 })).toBe('same');
    expect(pairedVerdict({ gained: 9, lost: 1 })).toBe('better');
    expect(pairedVerdict({ gained: 0, lost: 8 })).toBe('worse');
    expect(signTestP(0, 0)).toBe(1);
    expect(signTestP(5, 5)).toBe(1);
  });
});

describe('strategies', () => {
  const ref = (n: string) => cell({ node: n, player: 'average', wins: [true, true, false, false] });
  const nov = (n: string) => cell({ node: n, player: 'novice', wins: [true, false, false, true] });
  const e = exp([ref('m1_1'), nov('m1_1'), ref('m1_2'), nov('m1_2')]);

  it('pairs runs on the same seeds against the reference', () => {
    const rows = playerRows(e, { nodes: ['m1_1'], difficulty: 'normal', army: 'campaign', overrides: '' }, ['novice', 'average'], 'average');
    expect(rows.map((r) => r.player)).toEqual(['average', 'novice']);
    expect(rows[1]!.paired).toEqual({ gained: 1, lost: 1, paired: 4 });
  });

  it('pools missions', () => {
    const rows = playerRows(e, { nodes: ['m1_1', 'm1_2'], difficulty: 'normal', army: 'campaign', overrides: '' }, ['average', 'novice'], 'average');
    expect(rows[0]!.stats.n).toBe(8);
    expect(rows[1]!.paired).toEqual({ gained: 2, lost: 2, paired: 8 });
  });

  it('skips players that lack a mission', () => {
    const partial = exp([ref('m1_1'), nov('m1_1'), ref('m1_2')]);
    const rows = playerRows(partial, { nodes: ['m1_1', 'm1_2'], difficulty: 'normal', army: 'campaign', overrides: '' }, ['average', 'novice'], 'average');
    expect(rows.map((r) => r.player)).toEqual(['average']);
  });
});

describe('campaign', () => {
  const meta = {
    levelTolerance: 1,
    nodes: [
      { id: 'prologue', name: 'Prolog', map: 'p', act: 1, expectedLevel: 1, kind: 'story' },
      { id: 'm1_1', name: 'Steckbriefe', map: 'm', act: 1, expectedLevel: 2, kind: 'story' },
      { id: 'm1_x', name: 'Neben', map: 'x', act: 1, expectedLevel: 2, kind: 'side' },
    ],
  } as unknown as LabMeta;
  const e = exp([
    cell({ node: 'prologue', wins: [true, true], level: 1, expected: 1 }),
    cell({ node: 'm1_1', wins: [true, true], level: 3.6, expected: 2, status: 'tooHard', flags: ['downs:high', 'level:high'] }),
    cell({ node: 'm1_x', wins: [true], level: 9, expected: 2 }),
  ]);

  it('follows story missions only and flags the level gap', () => {
    const [p] = campaignPlayers(e, meta, 'normal', 'campaign', '');
    expect(p!.steps.map((s) => s.node.id)).toEqual(['prologue', 'm1_1']);
    expect(p!.steps[1]!.levelOff).toBe(true);
    const words = outsideSentences(p!, 1);
    expect(words.level[0]).toContain('zu stark');
    expect(words.verdict[0]).toContain('zu schwer (viele Niedergestreckte)');
  });
});

describe('spreadLabels', () => {
  it('keeps the gap and the order', () => {
    const out = spreadLabels([100, 101, 102], 15, 10, 200);
    expect(out[1]! - out[0]!).toBeGreaterThanOrEqual(15);
    expect(out[2]! - out[1]!).toBeGreaterThanOrEqual(15);
    expect(out[0]!).toBeLessThan(out[1]!);
  });
  it('clamps into the plot', () => {
    const out = spreadLabels([5, 6, 195], 15, 10, 200);
    expect(Math.min(...out)).toBeGreaterThanOrEqual(10);
    expect(Math.max(...out)).toBeLessThanOrEqual(200);
  });
});
