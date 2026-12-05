/** Ursache view, level 3: rounds, side goals, army, runs, numbers and flags in words, who falls, the level curve. Real cells (trimmed fixture); the sweep is made of real cells with other levels. */
import { describe, expect, it } from 'vitest';
import fixture from '../fixtures/lab-ui/ursache-overview.json';
import type { CellResult, ExperimentResult } from '../../src/lab/balanceTypes';
import type { WhyAggregate } from '../../src/lab/whyAggregate';
import { armyRows, fallsByRound, flagSentences, isWeak, lostCount, numberRows, roundsMiddle, roundsSentence, runRows, sideName, sideRows, whyLines } from '../../src/devtools/lab/model/ursacheDetail';
import { levelCurve, levelSentence, levelText, offsetLabel, sweepId, sweepRange, type LevelPoint } from '../../src/devtools/lab/model/ursacheLevel';
import { FLAG_SENTENCE } from '../../src/devtools/lab/strings/ursache';

const exp = fixture as unknown as ExperimentResult;
const cellOf = (node: string, difficulty: string, player = 'average'): CellResult => exp.cells.find((c) => c.axes.node === node && c.axes.difficulty === difficulty && c.axes.player === player)!;

describe('rounds, side goals, army, runs', () => {
  it('says how long wins take', () => {
    const cell = cellOf('m1_3', 'hard');
    const { p10, p50, p90 } = cell.stats.turns;
    expect(roundsMiddle(cell)).toBe(p50);
    expect(roundsSentence(cell)).toBe(p10 === p90 ? `Siege dauern ${p50} Runden.` : `Siege dauern meist ${p10} bis ${p90} Runden, in der Mitte ${p50}.`);
    const noWin = { ...cell, stats: { ...cell.stats, turns: { p10: null, p50: null, p90: null, dist: {} } } };
    expect(roundsSentence(noWin)).toBe('Kein Sieg, also keine Rundenzahl.');
    expect(roundsMiddle(noWin)).toBeUndefined();
  });

  it('translates the side objectives and never shows their ids', () => {
    const rows = sideRows(cellOf('m1_3', 'hard'));
    expect(rows.length).toBeGreaterThan(0);
    for (const r of rows) {
      expect(r.label).not.toMatch(/^s_/);
      expect(r.value).toMatch(/^\d+ %$/);
    }
    expect(sideName('s_clean')).toBe('ohne Ausfälle');
    expect(sideName('s_secret_cellar')).toBe('Secret cellar');
  });

  it('puts army and enemy side by side', () => {
    const rows = armyRows(cellOf('m1_3', 'hard'));
    expect(rows.map((r) => r.label)).toEqual(['Figuren', 'Ø Stufe', 'Kampfkraft']);
    expect(rows[1]!.army).toMatch(/^\d+,\d \(erwartet \d+\)$/);
  });

  it('lists every run with its result; a run that never arrived has nothing to watch', () => {
    const cell = cellOf('m1_3', 'hard');
    const rows = runRows(cell);
    expect(rows).toHaveLength(40);
    expect(rows[0]).toMatchObject({ run: 1, seed: 1, result: 'nicht angekommen', canOpen: false, rounds: '–' });
    const lost = rows.find((r) => r.result === 'Niederlage')!;
    expect(lost).toMatchObject({ lost: true, canOpen: true });
    expect(rows.filter((r) => r.lost)).toHaveLength(lostCount(cell));
  });
});

describe('all numbers and flags', () => {
  it('writes the interval as "sicher zwischen 38 und 71 %"', () => {
    const rows = numberRows(cellOf('m1_3', 'hard'), 0.25);
    expect(rows.find((r) => r.label === 'Siegquote')!.value).toBe('sicher zwischen 38 und 71 %');
    expect(rows.find((r) => r.label === 'Siege')!.value).toBe('17 von 31 Kämpfen (55 %)');
    expect(rows.find((r) => r.label === 'Ziel')!.value).toBe('30–70 %');
    expect(rows.find((r) => r.label === 'Bis hierher gekommen')!.value).toBe('31 von 40 Läufen');
    expect(rows.map((r) => r.label)).toContain('Tote');
  });

  it('translates every flag of the real cells into a sentence', () => {
    const flags = [...new Set(exp.cells.flatMap((c) => c.verdict.flags))];
    expect(flags.length).toBeGreaterThan(2);
    const sentences = flagSentences(flags);
    expect(sentences).toHaveLength(flags.length);
    for (const s of sentences) {
      expect(s).not.toMatch(/[a-z]+:[a-z]+/i);
      expect(s).toMatch(/[.]$/);
    }
  });

  it('knows the sentence of every flag the engine documents and leaves unknown ones out', () => {
    const documented = ['win:low', 'win:high', 'downs:low', 'downs:high', 'lordDown:high', 'timeouts', 'arrival:low', 'win:uncertain', 'level:low', 'level:high', 'level:aboveCap', 'level:belowUnit'];
    for (const f of documented) expect(FLAG_SENTENCE[f], f).toBeTruthy();
    expect(flagSentences(['win:uncertain', 'future:flag'])).toEqual([FLAG_SENTENCE['win:uncertain']]);
  });
});

describe('who falls', () => {
  const count = (key: string, n: number) => ({ key, n });
  const aggregate = {
    recorded: 14,
    outcomes: [],
    endRound: { min: 9, median: 10, max: 10 },
    losses: 40,
    lossesPerRun: 2.9,
    firstToFall: [],
    whoFell: [count('Brenna', 18), count('Tobin', 12)],
    byRound: [count('8', 6), count('9', 14), count('10', 20)],
    byFoeClass: [count('Schütze', 25), count('–', 5)],
    byCause: [],
    finishedOff: 0,
    blowAvg: 8,
    foesAtLossAvg: 4.25,
    foesAtEndAvg: 3,
    dangerousFoes: [],
    units: [],
    meanDealt: 10,
    damage: { player: 1, enemy: 1 },
    runs: [],
  } as unknown as WhyAggregate;

  it('reads the aggregate in a few sentences', () => {
    expect(whyLines(aggregate)).toEqual([
      'Am häufigsten fällt Brenna (18 von 40 Ausfällen).',
      'Die meisten Ausfälle kommen in Runde 10.',
      'Meist ist ein Gegner der Klasse „Schütze“ schuld (25 von 40).',
      'Als eine Figur fiel, standen im Schnitt noch 4,3 Gegner.',
    ]);
    expect(whyLines({ ...aggregate, losses: 0 })).toEqual(['In den ausgewerteten Kämpfen ist keine Figur gefallen.']);
  });

  it('turns the falls into a distribution and finds the weak links', () => {
    expect(fallsByRound(aggregate)).toEqual({ '8': 6, '9': 14, '10': 20 });
    expect(isWeak(4, 10)).toBe(true);
    expect(isWeak(5, 10)).toBe(false);
  });
});

describe('level curve', () => {
  const base = cellOf('m1_3', 'hard');
  const expected = base.army.expectedLevel;
  /** a cell of a level-sweep: a synthetic squad at expected + offset, with the given win rate */
  const sweepCell = (offset: number, win: number, over: { difficulty?: 'easy' | 'normal' | 'hard'; flags?: string[]; levelAvg?: number; corridor?: CellResult['verdict']['corridor'] } = {}): CellResult => {
    const difficulty = over.difficulty ?? 'hard';
    return {
      ...base,
      key: `sweep-${difficulty}-${offset}`,
      runs: [],
      spec: { ...base.spec, difficulty, army: { kind: 'synthetic', level: { expectedOffset: offset } } },
      axes: { ...base.axes, difficulty, army: `E${offset >= 0 ? '+' : ''}${offset}` },
      stats: { ...base.stats, arrived: 16, winRate: win, winCI: [Math.max(0, win - 0.08), Math.min(1, win + 0.08)] },
      army: { ...base.army, levelAvg: over.levelAvg ?? expected + offset },
      verdict: { ...base.verdict, corridor: over.corridor ?? { winMin: 0.3, winMax: 0.7, downsChecked: true }, flags: over.flags ?? [] },
    } as CellResult;
  };
  const sweep = (cells: CellResult[]): ExperimentResult => ({ ...exp, spec: { ...exp.spec, id: sweepId('m1_3') }, cells });

  it('names the measurement of a mission', () => {
    expect(sweepId('m1_3')).toBe('level-sweep-m1_3');
    expect(sweepRange(5)).toEqual({ from: 3, to: 8 });
    expect(sweepRange(1)).toEqual({ from: 1, to: 4 });
  });

  it('draws the plain squad of the chosen difficulty, sorted by level, with the target', () => {
    const e = sweep([sweepCell(1, 0.8), sweepCell(-2, 0.1), sweepCell(0, 0.5), sweepCell(-1, 0.3), sweepCell(0, 0.99, { difficulty: 'easy' })]);
    const curve = levelCurve(e, 'm1_3', 'hard')!;
    expect(curve.expected).toBe(expected);
    expect(curve.points.map((p) => p.level)).toEqual([expected - 2, expected - 1, expected, expected + 1]);
    expect(curve.points.map((p) => p.sub)).toEqual(['E−2', 'E−1', 'E', 'E+1']);
    expect(curve.points.map((p) => p.state.key)).toEqual(['zuSchwer', 'passt', 'passt', 'zuLeicht']);
    expect(curve.corridor).toEqual({ winMin: 0.3, winMax: 0.7 });
    expect(levelCurve(e, 'm1_3', 'normal')).toBeUndefined();
    expect(levelCurve(e, 'm1_4', 'hard')).toBeUndefined();
  });

  it('puts a limited squad at its real level and keeps it out of the sentence', () => {
    const e = sweep([sweepCell(-2, 0.3, { flags: ['level:belowUnit'], levelAvg: expected - 0.5 }), sweepCell(-1, 0.3, { flags: ['level:belowUnit'], levelAvg: expected - 0.5 }), sweepCell(0, 0.5)]);
    const curve = levelCurve(e, 'm1_3', 'hard')!;
    expect(curve.points).toHaveLength(2);
    const limited = curve.points[0]!;
    expect(limited.clamped).toBe(true);
    expect(limited.level).toBe(expected - 0.5);
    expect(limited.sub).toBe('E−2 / E−1');
    expect(curve.sentence).toContain(`ab Stufe ${expected} im Ziel`);
  });

  it('writes the sentence: from where it fits, where it gets too easy, the dip, the expected level', () => {
    const e = sweep([sweepCell(-2, 0.1), sweepCell(-1, 0.5), sweepCell(0, 0.2), sweepCell(1, 0.5), sweepCell(2, 0.95)]);
    const curve = levelCurve(e, 'm1_3', 'hard')!;
    expect(curve.sentence).toBe(`Schwer liegt ab Stufe ${expected - 1} im Ziel. Ab Stufe ${expected + 2} wird es zu leicht. Bei Stufe ${expected} fällt es wieder unter das Ziel. Bei der erwarteten Stufe: zu schwer.`);
  });

  it('says so when nothing fits, only too easy, or nothing arrived', () => {
    const hard = levelCurve(sweep([sweepCell(-1, 0.05), sweepCell(0, 0.1)]), 'm1_3', 'hard')!;
    expect(hard.sentence).toBe(`Schwer liegt bis Stufe ${expected} nicht im Ziel, selbst dort gewinnt der Trupp nur 10 %.`);
    const easy = levelCurve(sweep([sweepCell(0, 0.95), sweepCell(1, 0.99)]), 'm1_3', 'hard')!;
    expect(easy.sentence).toBe(`Schwer ist ab Stufe ${expected} zu leicht, darunter liegt nichts im Ziel.`);
    expect(levelSentence([], 'hard', expected)).toBe('Schwer: keine Daten, kein Lauf hat die Mission erreicht.');
    const none: LevelPoint[] = [];
    expect(levelSentence(none, 'easy', 3)).toBe('Leicht: keine Daten, kein Lauf hat die Mission erreicht.');
  });

  it('formats levels the German way', () => {
    expect(levelText(3)).toBe('3');
    expect(levelText(2.5)).toBe('2,5');
    expect(offsetLabel(0)).toBe('E');
    expect(offsetLabel(2)).toBe('E+2');
    expect(offsetLabel(-1)).toBe('E−1');
  });
});
