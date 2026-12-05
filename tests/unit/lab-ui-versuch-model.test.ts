/** Balancing lab, Versuch view: the pure model (draft and list of changes, scope, pairing and answer sentence, run request) on real cells. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { ContentView } from '../../src/lab/balanceApi';
import { wilson } from '../../src/lab/balanceStats';
import type { CellResult, ExperimentResult } from '../../src/lab/balanceTypes';
import { parseRoute } from '../../src/devtools/lab/model/route';
import { changeItems, emptyDraft, removeChange, resetGroup, type DescribeContext, type Draft } from '../../src/devtools/lab/model/versuchDraft';
import { answerOf, byEffect, copyText, detailMetrics, focusRows, layoutOf, pairExperiments, pairPlayers, reasonOf, sameState, variantChanges, type PairRow } from '../../src/devtools/lab/model/versuchResult';
import { isRunName, isScratch, noteDescriptions, planMeasure, saveRequest, scratchId, targetOf, withPlayer } from '../../src/devtools/lab/model/versuchRun';
import { defaultScope, effectiveScope, scopeCells, scopeCost, scopeProblem, toggled } from '../../src/devtools/lab/model/versuchScope';
import { axesOf } from '../../src/devtools/lab/pivot';
import { VERSUCH } from '../../src/devtools/lab/strings/versuch';

const base = JSON.parse(readFileSync(new URL('../fixtures/lab-ui/versuch-overview.json', import.meta.url), 'utf8')) as ExperimentResult;

/** The base with `share` of the wins lost in every cell `pick` selects: same labels and seeds, as a measured variant would have. */
function variantOf(pick: (c: CellResult) => boolean, share: number, extra?: (c: CellResult) => Partial<CellResult>): ExperimentResult {
  const cells = base.cells.map((c) => {
    if (!pick(c)) return { ...c, key: `${c.key}v` };
    const runs = c.runs.map((r) => ({ ...r }));
    let n = Math.round(share * runs.filter((r) => r.outcome === 'victory').length);
    for (const r of runs)
      if (n > 0 && r.outcome === 'victory') {
        r.outcome = 'defeat';
        n--;
      }
    const arrived = runs.filter((r) => r.outcome !== 'notArrived').length;
    const wins = runs.filter((r) => r.outcome === 'victory').length;
    return { ...c, key: `${c.key}v`, runs, stats: { ...c.stats, winRate: arrived ? wins / arrived : 0, winCI: wilson(wins, arrived) }, ...(extra?.(c) ?? {}) } as CellResult;
  });
  return { ...base, spec: { ...base.spec, id: 'versuch-overview', note: 'Variante von overview: Schwer: Gegner-Werte in Prozent: 10' }, cells };
}

const isHard = (c: CellResult): boolean => c.axes.difficulty === 'hard' && c.axes.player === 'average';

const balance: ContentView['balance'] = {
  difficulty: { easy: { enemyStatPercent: -15 }, normal: { enemyStatPercent: 0 }, hard: { enemyStatPercent: 0, enemyLevelBonus: [1, 3], aiDangerAware: false } },
  experience: { killBase: 30 },
  levelCurve: [10, 20, 30, 40, 50, 60, 70, 80, 90, 100],
  levels: { max: 10 },
  armySize: 4,
};
const ctx = (over: Partial<DescribeContext> = {}): DescribeContext => ({ balance, maps: {}, missionName: (id) => id, playerName: (id) => id, scopePlayer: 'average', ...over });

describe('the list of changes', () => {
  it('has one row per changed value and leaves out values the content already has', () => {
    const d: Draft = { v: { ...emptyDraft().v, difficulty: { hard: { enemyStatPercent: '10', aiDangerAware: false }, normal: { enemyStatPercent: '0' } }, armySize: '6', curveFactor: '100' } };
    const items = changeItems(d, ctx());
    expect(items.map((i) => i.id)).toEqual(['enemy:hard:enemyStatPercent', 'rules:armySize']);
    expect(items[0]).toMatchObject({ title: 'Schwer: Gegner-Werte in Prozent', value: '10', was: '0', group: 'enemy' });
    expect(items[1]).toMatchObject({ value: '6', was: '4', group: 'rules' });
  });

  it('writes switches and choices in words, never as raw keys', () => {
    const d: Draft = { v: { ...emptyDraft().v, difficulty: { hard: { aiDangerAware: true, aiFinishDowned: 'prefer' } } } };
    const items = changeItems(d, ctx());
    expect(items.map((i) => i.value)).toEqual(['bevorzugt', 'an']);
    expect(items.every((i) => !/[a-z]+[A-Z]/.test(i.title + i.value))).toBe(true);
  });

  it('names army, player and free lines, and takes each back', () => {
    let d: Draft = { v: { ...emptyDraft().v, army: { mode: 'synthetic', level: 'E+1', weaponUpgrade: '3', armorUpgrade: '', promote: 'a', patch: '' }, free: 'core/balance#experience.killBase=38\n// ignored' }, player: { profile: 'novice', style: {} } };
    const items = changeItems(d, ctx({ playerName: (id) => (id === 'novice' ? 'Anfänger' : 'Durchschnitt') }));
    expect(items.map((i) => i.id)).toEqual(['rules:free', 'army:mode', 'army:weapon', 'army:promote', 'player']);
    expect(items.find((i) => i.id === 'player')!.value).toBe('Spielertyp Anfänger statt Durchschnitt');
    for (const i of items) d = removeChange(d, i.id);
    expect(changeItems(d, ctx())).toEqual([]);
    expect(d.player).toBeUndefined();
  });

  it('resets a whole group', () => {
    const d: Draft = { v: { ...emptyDraft().v, difficulty: { hard: { enemyStatPercent: '10' } }, armySize: '6' } };
    const after = resetGroup(d, 'enemy');
    expect(changeItems(after, ctx()).map((i) => i.group)).toEqual(['rules']);
  });

  it('lists unit edits with the unit and the wave they belong to', () => {
    const maps = {
      m1_3: {
        node: 'm1_3',
        file: 'acts/act1/maps/m1_3',
        deploySlots: [[0, 0], [1, 0], [2, 0], [3, 0]] as Array<[number, number]>,
        units: [{ id: 'h9', path: 'units[id=h9]', classId: 'raider', level: 4, raw: {} }],
        reinforcements: [{ index: 0, turn: 6, units: [] }],
      },
    };
    const d: Draft = { v: { ...emptyDraft().v, maps: { m1_3: { units: { 'units[id=h9]': { levelDelta: -1 } }, waveTurn: { 0: 4 }, deploySlots: 3 } } } };
    const items = changeItems(d, ctx({ maps }));
    expect(items.map((i) => [i.title, i.value, i.was])).toEqual([
      ['m1_3: h9', '−1', '4'],
      ['m1_3: Verstärkung 1', 'Runde 4', '6'],
      ['m1_3: Einsatzplätze', '3', '4'],
    ]);
    expect(changeItems(removeChange(d, items[1]!.id), ctx({ maps })).map((i) => i.id)).toEqual([items[0]!.id, items[2]!.id]);
  });
});

describe('scope', () => {
  const axes = axesOf(base);

  it('defaults to every mission of the selected difficulty and the reference player', () => {
    expect(defaultScope(axes, 'average', { difficulty: 'hard' })).toEqual({ missions: ['m1_3', 'm1_4', 'm1_5'], difficulties: ['hard'], player: 'average' });
    expect(defaultScope(axes, 'average', {}).difficulties).toEqual(['easy', 'normal', 'hard']);
    expect(defaultScope(axes, 'average', { player: 'novice' }).player).toBe('novice');
    expect(defaultScope(axes, 'average', { player: 'nobody' }).player).toBe('average');
  });

  it('cuts a choice down to what the run has and picks the base cells of the scope', () => {
    const fallback = defaultScope(axes, 'average', {});
    const s = effectiveScope({ missions: ['m1_4', 'm9_9'], difficulties: ['hard', 'easy'], player: 'ghost' }, fallback, axes);
    expect(s).toEqual({ missions: ['m1_4'], difficulties: ['easy', 'hard'], player: 'average' });
    const cells = scopeCells(base, s);
    expect(cells.map((c) => c.label)).toEqual(['m1_4/easy/average/campaign', 'm1_4/hard/average/campaign']);
    expect(scopeCost(cells, base.spec.runs)).toEqual({ cells: 2, battles: 80 });
  });

  it('names what is wrong with a scope', () => {
    const limits = { maxBattles: 100, maxCells: 10 };
    expect(scopeProblem({ cells: 0, battles: 0 }, limits)).toEqual({ kind: 'noCells' });
    expect(scopeProblem({ cells: 3, battles: 120 }, limits)).toEqual({ kind: 'tooMany', battles: 120, max: 100 });
    expect(scopeProblem({ cells: 2, battles: 80 }, limits)).toBeUndefined();
    expect(toggled(['a', 'c'], 'b', ['a', 'b', 'c'])).toEqual(['a', 'b', 'c']);
  });
});

describe('result of a variant on real cells', () => {
  const variant = variantOf(isHard, 0.4);
  const pairing = pairExperiments(base, variant);

  it('pairs every cell by label and sees the shift', () => {
    expect(pairing.rows).toHaveLength(18);
    expect(pairing.onlyBase + pairing.onlyVariant).toBe(0);
    const row = pairing.rows.find((r) => r.mission === 'm1_5' && r.difficulty === 'hard' && r.before.player === 'average')!;
    expect(row.before.state.key).toBe('zuLeicht');
    expect(row.after.state.key).toBe('passt');
    expect(row.delta).toBeLessThan(-0.3);
    expect(row.points).toBe(Math.round(row.delta * 100));
    expect(row.stateChanged && row.moved).toBe(true);
    expect(row.lost).toBeGreaterThan(0);
    expect(row.gained).toBe(0);
    const still = pairing.rows.find((r) => r.mission === 'm1_3' && r.difficulty === 'easy' && r.before.player === 'average')!;
    expect(still.moved).toBe(false);
    expect(still.stateChanged).toBe(false);
  });

  it('answers in one sentence about cells that moved into the target', () => {
    const rows = pairing.rows.filter((r) => r.before.player === 'average' && r.difficulty === 'hard');
    expect(rows.map((r) => r.before.state.key)).toEqual(['passt', 'zuLeicht', 'zuLeicht']);
    const text = answerOf(rows);
    expect(text).toMatch(/^2 Zellen kommen ins Ziel\. Danach passen 3 von 3\./);
  });

  it('shows one player of a run that holds several', () => {
    expect(pairing.rows).toHaveLength(18);
    expect(new Set(focusRows(pairing.rows, 'novice').map((r) => r.after.player))).toEqual(new Set(['novice']));
    expect(focusRows(pairing.rows, 'novice')).toHaveLength(9);
    expect(new Set(focusRows(pairing.rows, 'nobody').map((r) => r.after.player)).size).toBe(1);
    expect(focusRows([], 'average')).toEqual([]);
  });

  it('lays the rows out as missions down and difficulties across', () => {
    const rows = pairing.rows.filter((r) => r.before.player === 'average');
    const layout = layoutOf(rows, axesOf(base).nodes);
    expect(layout.missions).toEqual(['m1_3', 'm1_4', 'm1_5']);
    expect(layout.difficulties).toEqual(['easy', 'normal', 'hard']);
    expect(layout.at('m1_4', 'hard')?.mission).toBe('m1_4');
    expect(layout.at('m1_9', 'hard')).toBeUndefined();
    expect(byEffect(rows)[0]!.difficulty).toBe('hard');
  });

  it('explains a cell in one sentence and four before/after numbers', () => {
    const row = pairing.rows.find((r) => r.mission === 'm1_5' && r.difficulty === 'hard' && r.before.player === 'average')!;
    expect(reasonOf(row)).toMatch(/^Die Siege sinken von 93 % auf \d+ %\. Die Zelle ist jetzt passt\./);
    const m = detailMetrics(row, { wins: 'Siege', downs: 'Ausfälle', deaths: 'Tote', rounds: 'Runden' });
    expect(m.map((x) => x.label)).toEqual(['Siege', 'Ausfälle', 'Tote', 'Runden']);
    expect(m[0]).toEqual({ label: 'Siege', before: '93 %', after: `${Math.round(row.after.cell.stats.winRate * 100)} %` });
  });

  it('reads what the variant changed from the cell specs alone', () => {
    const lines = ['core/balance#difficulty.hard.enemyStatPercent=10'];
    const withLines: ExperimentResult = { ...variant, cells: variant.cells.map((c) => ({ ...c, spec: { ...c.spec, overrides: [{ file: 'core/balance', path: 'difficulty.hard.enemyStatPercent', op: 'set', value: 10 }] } })) };
    const changes = variantChanges(base, withLines);
    expect(changes.lines).toEqual(lines);
    expect(changes.army).toEqual([]);
    expect(copyText(changes, ['Schwer: Gegner-Werte in Prozent: 10'])).toBe(lines[0]);
    expect(sameState(base, variant)).toBe(true);
    expect(sameState(base, { ...variant, contentHash: 'other' })).toBe(false);
  });
});

describe('answer sentence', () => {
  const row = (before: string, after: string, points: number, clear = true): PairRow => ({ mission: 'm', difficulty: 'hard', before: { state: { key: before } } as PairRow['before'], after: { state: { key: after } } as PairRow['after'], delta: points / 100, points, moved: Math.abs(points) >= 5, clear, stateChanged: before !== after, gained: 0, lost: 0, paired: 40 });

  it('says when nothing moved', () => {
    expect(answerOf([])).toBe('Keine Zelle zum Vergleichen.');
    expect(answerOf([row('passt', 'passt', 1), row('passt', 'passt', -2)])).toBe('Die Änderung bewegt die Siege kaum.');
    expect(answerOf([row('passt', 'passt', 12), row('zuLeicht', 'zuLeicht', -8)])).toBe('Die Siege ändern sich um bis zu 12 Pkt., aber keine Zelle wechselt den Zustand.');
  });

  it('counts cells into and out of the target, and says what is unsure', () => {
    expect(answerOf([row('zuLeicht', 'passt', -20), row('zuLeicht', 'passt', -25), row('passt', 'zuSchwer', -30, false), row('passt', 'passt', 0)])).toBe('2 Zellen kommen ins Ziel und 1 Zelle verlässt es. Danach passen 3 von 4. Bei 1 Zelle ist der Unterschied unsicher.');
    expect(answerOf([row('passt', 'zuSchwer', -30), row('passt', 'zuSchwer', -30)])).toBe('2 Zellen verlassen das Ziel. Danach passen 0 von 2.');
  });
});

describe('two players of one run', () => {
  it('pairs average against novice by mission and difficulty on the same seeds', () => {
    const p = pairPlayers(base, 'average', 'novice');
    expect(p.rows).toHaveLength(9);
    expect(p.onlyBase + p.onlyVariant).toBe(0);
    const row = p.rows.find((r) => r.mission === 'm1_4' && r.difficulty === 'hard')!;
    expect(row.before.player).toBe('average');
    expect(row.after.player).toBe('novice');
    expect(row.paired).toBeGreaterThan(0);
    expect(pairPlayers(base, 'average', 'novice', { missions: ['m1_3'], difficulties: ['easy'] }).rows).toHaveLength(1);
  });
});

describe('address and run request', () => {
  it('reads the target from the address, old addresses included', () => {
    expect(targetOf(parseRoute('#/versuch/overview').route)).toEqual({ kind: 'none' });
    expect(targetOf(parseRoute('#/versuch/overview?variant=versuch-overview').route)).toEqual({ kind: 'variant', baseId: 'overview', variantId: 'versuch-overview' });
    expect(targetOf(parseRoute('#/stellschrauben/my-variant/overview').route)).toEqual({ kind: 'variant', baseId: 'overview', variantId: 'my-variant' });
    expect(targetOf(parseRoute('#/versuch/overview?compare=novice&player=average').route)).toEqual({ kind: 'players', runId: 'overview', to: 'novice' });
  });

  it('names runs: one scratch id per base, names the API accepts', () => {
    expect(scratchId('overview')).toBe('versuch-overview');
    expect(scratchId('versuch-overview')).toBe('versuch-overview');
    expect(isScratch('versuch-overview')).toBe(true);
    expect(isRunName('schwer-plus-10')).toBe(true);
    expect(isRunName('mit leerzeichen')).toBe(false);
    expect(noteDescriptions('Variante von overview: a: 1 | b: 2')).toEqual(['a: 1', 'b: 2']);
    expect(noteDescriptions('anything else')).toEqual([]);
  });

  const meta = { patchOps: [{ op: 'upgrade', description: '' }], limits: { maxRuns: 100, maxCells: 20, maxBattles: 2000 } };
  const scope = defaultScope(axesOf(base), 'average', { difficulty: 'hard' });
  const draft: Draft = { v: { ...emptyDraft().v, difficulty: { hard: { enemyStatPercent: '10' } } } };

  it('turns a draft into a request on the cells of the scope with the base seeds', () => {
    const plan = planMeasure({ draft, base, scope, balance, maps: {}, meta, descriptions: ['Schwer: Gegner-Werte in Prozent: 10'] });
    expect(plan.kind).toBe('measure');
    if (plan.kind !== 'measure') return;
    const input = plan.request.input!;
    expect(plan.request.force).toBe(true);
    expect(input.id).toBe('versuch-overview');
    expect(input.seed).toBe(base.spec.seed);
    expect(input.runs).toBe(40);
    expect(input.note).toBe('Variante von overview: Schwer: Gegner-Werte in Prozent: 10');
    expect(input.cells!.map((c) => c.label)).toEqual(['m1_3/hard/average/campaign', 'm1_4/hard/average/campaign', 'm1_5/hard/average/campaign']);
    expect(input.cells![0]!.overrides).toEqual([{ file: 'core/balance', path: 'difficulty.hard.enemyStatPercent', op: 'set', value: 10 }]);
    expect(plan.cost).toEqual({ cells: 3, battles: 120 });
  });

  it('blocks without a change, with a bad value and over the limit', () => {
    expect(planMeasure({ draft: emptyDraft(), base, scope, balance, maps: {}, meta, descriptions: [] })).toMatchObject({ kind: 'blocked', noChange: true });
    const bad: Draft = { v: { ...emptyDraft().v, difficulty: { hard: { enemyStatPercent: 'viel' } } } };
    const blocked = planMeasure({ draft: bad, base, scope, balance, maps: {}, meta, descriptions: [] });
    expect(blocked.kind).toBe('blocked');
    expect(blocked.kind === 'blocked' && blocked.errors[0]).toMatch(/keine Zahl/);
    const tight = planMeasure({ draft, base, scope, balance, maps: {}, meta: { ...meta, limits: { ...meta.limits, maxBattles: 100 } }, descriptions: [] });
    expect(tight).toMatchObject({ kind: 'blocked', problem: { kind: 'tooMany', battles: 120, max: 100 } });
    expect(planMeasure({ draft, base, scope: { ...scope, missions: [] }, balance, maps: {}, meta, descriptions: [] })).toMatchObject({ kind: 'blocked', problem: { kind: 'noCells' } });
  });

  it('compares a player type the run already has without a new measurement, and plays a custom one as a new run', () => {
    const inRun: Draft = { ...emptyDraft(), player: { profile: 'novice', style: {} } };
    expect(planMeasure({ draft: inRun, base, scope, balance, maps: {}, meta, descriptions: [] })).toMatchObject({ kind: 'players', to: 'novice', cost: { cells: 3, battles: 0 } });
    const custom: Draft = { ...emptyDraft(), player: { profile: 'novice', style: { healBelow: 70 } } };
    const plan = planMeasure({ draft: custom, base, scope, balance, maps: {}, meta, descriptions: ['Spielertyp'] });
    expect(plan.kind).toBe('measure');
    if (plan.kind !== 'measure') return;
    const cell = plan.request.input!.cells![0]!;
    expect(cell.player).toEqual({ label: 'novice-eigen', profile: 'novice', style: { healBelow: 70 } });
    expect(cell.army).toMatchObject({ kind: 'campaign', profile: 'novice', style: { healBelow: 70 } });
    expect(cell.label).toBe('m1_3/hard/average/campaign');
    const same: Draft = { ...emptyDraft(), player: { profile: 'average', style: {} } };
    expect(planMeasure({ draft: same, base, scope, balance, maps: {}, meta, descriptions: [] })).toMatchObject({ kind: 'blocked', noChange: true });
  });

  it('saves a measured variant under a name of its own with the same cells', () => {
    const variant = variantOf(isHard, 0.4);
    const req = saveRequest(variant, 'schwer-plus-10');
    expect(req.force).toBe(true);
    expect(req.input).toMatchObject({ id: 'schwer-plus-10', seed: 1, runs: 40, cells: variant.spec.cells });
    expect(withPlayer(base.cells[0]!.spec, { profile: 'novice', style: {} }).army).toMatchObject({ kind: 'campaign', profile: 'novice' });
  });

  it('writes the strings the list shows without raw keys', () => {
    expect(VERSUCH.delta(12)).toBe('+12 Pkt.');
    expect(VERSUCH.delta(-3)).toBe('−3 Pkt.');
    expect(VERSUCH.delta(0)).toBe('±0 Pkt.');
  });
});
