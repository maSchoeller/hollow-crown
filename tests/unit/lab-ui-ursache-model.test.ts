/** Ursache view, model: selection, head sentence and metrics, losses, lost battles, inspector rows. Real cells of the Akt-1 overview (trimmed fixture). */
import { describe, expect, it } from 'vitest';
import fixture from '../fixtures/lab-ui/ursache-overview.json';
import type { CellResult, ExperimentResult } from '../../src/lab/balanceTypes';
import { describeCell, matrixOf } from '../../src/devtools/lab/model/cells';
import {
  battlePatch,
  battleRows,
  canonicalPatch,
  cellPatch,
  headMetrics,
  headSentence,
  lossKind,
  lossLine,
  LOST_SHOWN,
  lostRuns,
  neighbourRows,
  orderPlayers,
  playerRows,
  resolveSelection,
  worstCell,
} from '../../src/devtools/lab/model/ursache';
import { axesOf } from '../../src/devtools/lab/pivot';

const exp = fixture as unknown as ExperimentResult;
const axes = axesOf(exp);
const cellOf = (node: string, difficulty: string, player = 'average'): CellResult => exp.cells.find((c) => c.axes.node === node && c.axes.difficulty === difficulty && c.axes.player === player)!;
const infoOf = (node: string, difficulty: string, player = 'average') => describeCell(cellOf(node, difficulty, player));

/** a copy of a real cell with other numbers, for the states the fixture's average player does not reach */
function variant(base: CellResult, over: { winRate?: number; ci?: [number, number]; arrived?: number; corridor?: CellResult['verdict']['corridor']; flags?: string[]; runs?: CellResult['runs'] }): CellResult {
  return {
    ...base,
    runs: over.runs ?? base.runs,
    stats: { ...base.stats, ...(over.winRate !== undefined ? { winRate: over.winRate } : {}), ...(over.ci ? { winCI: over.ci } : {}), ...(over.arrived !== undefined ? { arrived: over.arrived } : {}) },
    verdict: { ...base.verdict, ...(over.corridor ? { corridor: over.corridor } : {}), ...(over.flags ? { flags: over.flags } : {}) },
  };
}

describe('selection', () => {
  const none = {};
  it('puts the reference player first', () => {
    expect(orderPlayers(['novice', 'optimizer', 'average'], 'average')).toEqual(['average', 'novice', 'optimizer']);
  });

  it('without a route falls back to the cell that is most off for the reference player', () => {
    const r = resolveSelection(exp, axes, 'average', none);
    // m1_4 hard (average) wins 87 % against a band up to 70 % and its interval stays above: zuLeicht, ahead of m1_3 hard which only carries the attrition marker
    expect(r.selection).toEqual({ mission: 'm1_4', difficulty: 'hard', player: 'average' });
    expect(r.info!.state.key).toBe('zuLeicht');
    expect(r.players).toEqual(['average', 'novice', 'optimizer']);
    expect(r.missions).toEqual(['m1_3', 'm1_4']);
    expect(r.difficulties).toEqual(['easy', 'normal', 'hard']);
  });

  it('follows the route and knows previous and next mission', () => {
    const first = resolveSelection(exp, axes, 'average', { mission: 'm1_3', difficulty: 'hard', player: 'average' });
    expect(first.selection).toEqual({ mission: 'm1_3', difficulty: 'hard', player: 'average' });
    expect(first.prev).toBeUndefined();
    expect(first.next).toBe('m1_4');
    const last = resolveSelection(exp, axes, 'average', { mission: 'm1_4', difficulty: 'easy', player: 'novice' });
    expect(last.prev).toBe('m1_3');
    expect(last.next).toBeUndefined();
    expect(last.info!.player).toBe('novice');
  });

  it('repairs unknown parts: a player the run lacks becomes the reference, a missing difficulty the first cell of the mission', () => {
    const r = resolveSelection(exp, axes, 'average', { mission: 'm1_3', player: 'cautious' });
    expect(r.selection).toEqual({ mission: 'm1_3', difficulty: 'easy', player: 'average' });
    const unknownMission = resolveSelection(exp, axes, 'average', { mission: 'm9_9', difficulty: 'hard', player: 'novice' });
    expect(unknownMission.selection!.player).toBe('novice');
    expect(unknownMission.missions).toContain(unknownMission.selection!.mission);
  });

  it('writes what it fell back to into the address, and nothing when the address says it already', () => {
    const route = { mission: 'm1_3', difficulty: 'hard' as const, player: 'average' };
    expect(canonicalPatch(resolveSelection(exp, axes, 'average', route), route)).toBeUndefined();
    const bare = resolveSelection(exp, axes, 'average', none);
    expect(canonicalPatch(bare, none)).toEqual({ mission: 'm1_4', difficulty: 'hard', player: 'average' });
  });

  it('has no selection for a run without cells', () => {
    const empty = { ...exp, cells: [] } as ExperimentResult;
    const r = resolveSelection(empty, { nodes: [], difficulties: [], players: [], armies: [], overrides: [] }, 'average', none);
    expect(r.selection).toBeUndefined();
    expect(canonicalPatch(r, none)).toBeUndefined();
  });

  it('ranks too hard before too easy before uncertain', () => {
    const hard = describeCell(variant(cellOf('m1_3', 'hard'), { winRate: 0.1, ci: [0.03, 0.2] }));
    const easy = describeCell(variant(cellOf('m1_3', 'normal'), { winRate: 1, ci: [0.95, 1], corridor: { winMin: 0.4, winMax: 0.6, downsChecked: false } }));
    expect(hard.state.key).toBe('zuSchwer');
    expect(easy.state.key).toBe('zuLeicht');
    expect(worstCell([infoOf('m1_4', 'hard'), easy, hard])).toBe(hard);
    expect(worstCell([infoOf('m1_3', 'hard'), easy])).toBe(easy);
    expect(worstCell([infoOf('m1_3', 'hard'), infoOf('m1_3', 'easy')])!.mission).toBe('m1_3');
    expect(worstCell([])).toBeUndefined();
  });
});

describe('head sentence and metrics', () => {
  it('names the attrition when the win rate fits but the squad pays', () => {
    const c = infoOf('m1_3', 'hard');
    expect(c.state.key).toBe('passt');
    expect(c.attrition).toBe(true);
    expect(headSentence(c)).toBe('Die Siege passen (55 %), aber der Trupp zahlt viele Ausfälle dafür.');
  });

  it('says a fitting cell fits, with the target', () => {
    expect(headSentence(infoOf('m1_4', 'normal'))).toBe('Der Trupp gewinnt 100 % der Kämpfe, das liegt im Ziel (75–100 %).');
  });

  it('words a sure too-easy cell with the limit the target allows', () => {
    expect(headSentence(infoOf('m1_4', 'hard'))).toBe('Der Trupp gewinnt 87 % der Kämpfe, das Ziel erlaubt höchstens 70 %.');
  });

  it('words an uncertain cell as not sure, with the direction', () => {
    const easy = describeCell(variant(cellOf('m1_4', 'hard'), { ci: [0.6, 0.95] }));
    expect(easy.state).toMatchObject({ key: 'unsicher', lean: 'easy' });
    expect(headSentence(easy)).toBe('Mit 87 % liegt der Trupp über dem Ziel (30–70 %), aber das ist nicht sicher: Es könnte noch passen.');
    const hard = describeCell(variant(cellOf('m1_3', 'hard'), { winRate: 0.25, ci: [0.1, 0.4] }));
    expect(hard.state).toMatchObject({ key: 'unsicher', lean: 'hard' });
    expect(headSentence(hard)).toBe('Mit 25 % liegt der Trupp unter dem Ziel (30–70 %), aber das ist nicht sicher: Es könnte noch passen.');
  });

  it('words too hard, too easy and the level hint', () => {
    const hard = describeCell(variant(cellOf('m1_3', 'hard'), { winRate: 0.1, ci: [0.03, 0.2], flags: ['level:low'] }));
    expect(headSentence(hard)).toBe('Der Trupp gewinnt nur 10 % der Kämpfe, das Ziel verlangt mindestens 30 %. Die Truppe ist schwächer als erwartet.');
    const easy = describeCell(variant(cellOf('m1_4', 'hard'), { winRate: 0.97, ci: [0.9, 1], flags: ['level:high'] }));
    expect(headSentence(easy)).toBe('Der Trupp gewinnt 97 % der Kämpfe, das Ziel erlaubt höchstens 70 %. Die Truppe ist stärker als erwartet.');
  });

  it('words a hardly reached mission and the two kinds of no data', () => {
    const few = describeCell(variant(cellOf('m1_3', 'hard', 'novice'), { winRate: 0.1, ci: [0.01, 0.4], arrived: 10, flags: ['arrival:low'] }));
    expect(few.state.key).toBe('kaumErreicht');
    expect(headSentence(few)).toBe('Nur 10 von 40 Läufen kamen bis zu dieser Mission, die Siegquote sagt darum wenig.');
    const nothing = describeCell(variant(cellOf('m1_3', 'hard'), { arrived: 0 }));
    expect(headSentence(nothing)).toBe('Kein Lauf hat diese Mission erreicht.');
    const noTarget = describeCell(variant(cellOf('m1_3', 'hard'), { corridor: { downsChecked: false } }));
    expect(headSentence(noTarget)).toBe('Für diesen Spielertyp gibt es hier kein Ziel.');
  });

  it('has four metrics: Siege with target, Ausfälle, Tote, Truppenstufe with erwartet N', () => {
    const items = headMetrics(infoOf('m1_3', 'hard'));
    expect(items.map((m) => m.label)).toEqual(['Siege', 'Ausfälle', 'Tote', 'Truppenstufe']);
    expect(items[0]).toMatchObject({ value: '55 %', note: 'Ziel 30–70 %' });
    expect(items[1]).toMatchObject({ value: '2,9', note: 'je Kampf' });
    expect(items[2]!.value).toBe('1,2');
    const cell = cellOf('m1_3', 'hard');
    expect(items[3]!.note).toBe(`erwartet ${cell.army.expectedLevel}`);
  });

  it('shows dashes where nothing arrived', () => {
    const items = headMetrics(describeCell(variant(cellOf('m1_3', 'hard'), { arrived: 0 })));
    expect(items.map((m) => m.value)).toEqual(['–', '–', '–', '–']);
  });
});

describe('losses', () => {
  it('reads the line from the real runs of the cell', () => {
    const cell = cellOf('m1_3', 'hard');
    expect(lostRuns(cell)).toHaveLength(14);
    expect(lossLine(cell)).toBe('14 von 31 Kämpfen verloren, jedes Mal fiel Liora. 9 Läufe kamen gar nicht erst bis hierher.');
  });

  it('says so when nothing was lost', () => {
    expect(lossLine(cellOf('m1_4', 'normal'))).toBe('Kein Kampf verloren (39 gespielt). 1 Lauf kam gar nicht erst bis hierher.');
  });

  it('names the main figure, a mix of reasons and the clock', () => {
    const base = cellOf('m1_4', 'normal');
    const run = (n: number, outcome: 'defeat' | 'timeout' | 'victory', defeatReason?: string) => ({ seed: n + 1, run: n, outcome, turns: 8 + n, downs: n, fallen: [], lost: [], lordDown: false, side: {}, armyLevel: 3, armyPower: 100, deployed: 4, ms: 1, ...(defeatReason ? { defeatReason } : {}) }) as CellResult['runs'][number];
    const cell = variant(base, { runs: [run(0, 'defeat', 'avatar'), run(1, 'defeat', 'avatar'), run(2, 'defeat', 'lucan'), run(3, 'timeout', 'turns'), run(4, 'victory')] });
    expect(lossLine(cell)).toBe('4 von 5 Kämpfen verloren, 2 Mal fiel die Hauptfigur, 1 Mal fiel Lucan.');
    expect(lossLine(variant(base, { runs: [run(0, 'timeout'), run(1, 'victory')] }))).toBe('1 von 2 Kämpfen verloren, 1 Mal lief die Zeit ab.');
  });

  it('maps the engine reasons to who is meant', () => {
    expect(lossKind('defeat', 'avatar')).toEqual({ kind: 'main' });
    expect(lossKind('defeat', 'unit_dies:lucan')).toEqual({ kind: 'unit', name: 'Lucan' });
    expect(lossKind('defeat', 'company')).toEqual({ kind: 'company' });
    expect(lossKind('timeout', undefined)).toEqual({ kind: 'timeout' });
    expect(lossKind('defeat', 'turns')).toEqual({ kind: 'timeout' });
    expect(lossKind('defeat', undefined)).toEqual({ kind: 'other' });
  });

  it('lists every lost battle as "Lauf N, verloren in Runde R" with its reason and a route to Kampf', () => {
    const cell = cellOf('m1_3', 'hard');
    const rows = battleRows(cell);
    expect(rows).toHaveLength(14);
    expect(rows[0]).toMatchObject({ key: 3, seed: 3, title: 'Lauf 3, verloren in Runde 10', subtitle: 'Liora fiel · 3 Ausfälle' });
    expect(rows.length).toBeGreaterThan(LOST_SHOWN);
    expect(rows.find((r) => r.key === 15)!.subtitle).toBe('Liora fiel · 0 Ausfälle');
    expect(rows.find((r) => r.key === 17)!.subtitle).toBe('Liora fiel · 1 Ausfall');
    expect(battlePatch({ mission: 'm1_3', difficulty: 'hard', player: 'average' }, 3)).toEqual({ view: 'kampf', mission: 'm1_3', difficulty: 'hard', player: 'average', seed: 3, from: 'ursache' });
  });
});

describe('inspector rows', () => {
  const sel = { mission: 'm1_3', difficulty: 'hard' as const, player: 'average' };

  it('Nachbarn: the other difficulties of the mission with their state word and win rate', () => {
    const rows = neighbourRows(matrixOf(exp, 'average'), sel);
    expect(rows.map((r) => r.id)).toEqual(['easy', 'normal']);
    expect(rows[0]).toMatchObject({ title: 'Leicht', subtitle: 'passt', win: '100 %' });
  });

  it('Spielertypen: the same cell for every player, the current one marked', () => {
    const rows = playerRows(exp, ['average', 'novice', 'optimizer'], sel, (id) => id);
    expect(rows.map((r) => [r.id, r.win, r.current])).toEqual([
      ['average', '55 %', true],
      ['novice', '40 %', false],
      ['optimizer', '66 %', false],
    ]);
    expect(rows[0]!.subtitle).toBe('2,9 Ausfälle je Kampf');
  });

  it('every row leads to a route of the Ursache view', () => {
    expect(cellPatch(sel, { difficulty: 'easy' })).toEqual({ view: 'ursache', mission: 'm1_3', difficulty: 'easy', player: 'average' });
    expect(cellPatch(sel, { player: 'novice' })).toEqual({ view: 'ursache', mission: 'm1_3', difficulty: 'hard', player: 'novice' });
  });
});
