/** Balancing lab redesign: the pure model (state rule, attrition, answer sentence, findings, chip, run choice, routes). */
import { describe, expect, it } from 'vitest';
import type { CellResult } from '../../src/lab/balanceTypes';
import { answerSentence } from '../../src/devtools/lab/model/answer';
import { attritionMarker, heavyAttrition } from '../../src/devtools/lab/model/attrition';
import { describeCell, type CellInfo } from '../../src/devtools/lab/model/cells';
import { chipState } from '../../src/devtools/lab/model/chip';
import { ATTRITION_CAMPAIGN_MIN_CELLS, MAX_FINDINGS } from '../../src/devtools/lab/model/constants';
import { buildFindings } from '../../src/devtools/lab/model/findings';
import { applyPatch, buildRoute, parseRoute, type LabRoute } from '../../src/devtools/lab/model/route';
import { ageInDays, chooseRun } from '../../src/devtools/lab/model/run';
import { bandGap, cellState, type StateInput } from '../../src/devtools/lab/model/state';
import { glyphLook } from '../../src/devtools/lab/ui/Glyph';
import { findingText } from '../../src/devtools/lab/strings/lage';

const input = (winRate: number, ci: [number, number], band: { winMin?: number; winMax?: number }, flags: string[] = [], arrived = 40): StateInput => ({ stats: { arrived, winRate, winCI: ci }, verdict: { corridor: band, flags } });

describe('state rule', () => {
  const band = { winMin: 0.85, winMax: 1 };
  it('the point value decides: inside the band is "passt", also when the interval is wide', () => {
    expect(cellState(input(0.9, [0.6, 1], band)).key).toBe('passt');
    expect(cellState(input(0.85, [0.7, 0.95], band)).key).toBe('passt');
    expect(cellState(input(1, [0.91, 1], band)).key).toBe('passt');
  });
  it('outside the band and the interval stays outside: zu schwer / zu leicht', () => {
    expect(cellState(input(0.5, [0.35, 0.65], band))).toEqual({ key: 'zuSchwer', lean: 'hard' });
    expect(cellState(input(0.6, [0.5, 0.7], { winMin: 0.1, winMax: 0.4 }))).toEqual({ key: 'zuLeicht', lean: 'easy' });
  });
  it('"unsicher" only when outside the band and the interval reaches back in', () => {
    expect(cellState(input(0.8, [0.65, 0.9], band))).toEqual({ key: 'unsicher', lean: 'hard' });
    expect(cellState(input(0.5, [0.35, 0.6], { winMin: 0.1, winMax: 0.45 }))).toEqual({ key: 'unsicher', lean: 'easy' });
  });
  it('too few arrivals: kaum erreicht (only when the value is off); nothing arrived or no target: keine Daten', () => {
    expect(cellState(input(0.4, [0.2, 0.6], band, ['arrival:low'])).key).toBe('kaumErreicht');
    expect(cellState(input(0.95, [0.8, 1], band, ['arrival:low'])).key).toBe('passt');
    expect(cellState(input(0, [0, 0], band, [], 0))).toEqual({ key: 'keineDaten' });
    expect(cellState(input(0.5, [0.3, 0.7], {}))).toEqual({ key: 'keineDaten', noTarget: true });
  });
  it('measures the gap to the band', () => {
    expect(bandGap(input(0.5, [0, 1], band))).toBeCloseTo(0.35);
    expect(bandGap(input(0.9, [0, 1], band))).toBe(0);
  });
});

describe('glyph look', () => {
  it('pairs colour with shape; uncertain is the outline of the shape it leans to', () => {
    expect(glyphLook('passt')).toMatchObject({ shape: 'check', tone: 'ok', outline: false });
    expect(glyphLook('zuLeicht')).toMatchObject({ shape: 'diamond', tone: 'easy' });
    expect(glyphLook('zuSchwer')).toMatchObject({ shape: 'triangle', tone: 'hard' });
    expect(glyphLook('unsicher', 'easy')).toMatchObject({ shape: 'diamond', outline: true });
    expect(glyphLook('unsicher', 'hard')).toMatchObject({ shape: 'triangle', outline: true });
    expect(glyphLook('kaumErreicht')).toMatchObject({ shape: 'dash', tone: 'neutral' });
    expect(glyphLook('keineDaten')).toMatchObject({ shape: 'dash', tone: 'neutral' });
  });
});

describe('attrition marker', () => {
  const cell = (deathsAvg: number | undefined, downsAvg: number, downsMax?: number, downsChecked = false) => ({ stats: { downsAvg, ...(deathsAvg !== undefined ? { deathsAvg } : {}) }, verdict: { corridor: { ...(downsMax !== undefined ? { downsMax } : {}), downsChecked } } });
  it('counts real deaths or downs beyond the corridor', () => {
    expect(heavyAttrition(cell(1.2, 2))).toBe(true);
    expect(heavyAttrition(cell(0.2, 3, 2, true))).toBe(true);
    expect(heavyAttrition(cell(0.2, 3, 2, false))).toBe(false);
    expect(heavyAttrition(cell(undefined, 0.5))).toBe(false);
  });
  it('shows only where the win rate fits', () => {
    expect(attritionMarker({ key: 'passt' }, cell(2, 3))).toBe(true);
    expect(attritionMarker({ key: 'zuSchwer', lean: 'hard' }, cell(2, 3))).toBe(false);
  });
});

const info = (mission: string, difficulty: 'easy' | 'normal' | 'hard', win: number, band: { winMin?: number; winMax?: number }, extra: Partial<{ ci: [number, number]; flags: string[]; deaths: number; downs: number }> = {}): CellInfo =>
  describeCell({
    axes: { node: mission, difficulty, player: 'average', army: 'campaign', overrides: '' },
    stats: { arrived: 40, winRate: win, winCI: extra.ci ?? [Math.max(0, win - 0.05), Math.min(1, win + 0.05)], downsAvg: extra.downs ?? 0.3, deathsAvg: extra.deaths ?? 0.1 },
    verdict: { corridor: { ...band, downsChecked: false }, flags: extra.flags ?? [], status: 'ok' },
  } as unknown as CellResult);

describe('answer sentence', () => {
  it('names the passing difficulties and counts the others, uncertain apart', () => {
    const rows = [
      ...['a', 'b'].map((m) => info(m, 'easy', 1, { winMin: 0.9 })),
      ...['a', 'b'].map((m) => info(m, 'normal', 0.9, { winMin: 0.85 })),
      info('a', 'hard', 0.95, { winMin: 0.45, winMax: 0.7 }),
      info('b', 'hard', 0.9, { winMin: 0.45, winMax: 0.7 }),
      info('c', 'hard', 0.72, { winMin: 0.45, winMax: 0.7 }, { ci: [0.6, 0.85] }),
      info('d', 'hard', 0.71, { winMin: 0.45, winMax: 0.7 }, { ci: [0.6, 0.85] }),
    ];
    expect(answerSentence(rows)).toBe('Leicht und Normal passen. Schwer: 2 zu leicht, 2 unsicher.');
  });
  it('says so when everything fits or nothing has data', () => {
    expect(answerSentence([info('a', 'easy', 1, { winMin: 0.9 })])).toBe('Alles im Ziel.');
    expect(answerSentence([])).toBe('Keine Daten für diesen Spieler.');
    expect(answerSentence([info('a', 'normal', 0.9, { winMin: 0.85 }), info('b', 'hard', 0.3, { winMin: 0.45 })])).toBe('Normal passt. Schwer: 1 zu schwer.');
  });
});

describe('findings', () => {
  const hardBand = { winMin: 0.45, winMax: 0.7 };
  it('ranks too hard before too easy, shows single cells with their win rate', () => {
    const cells = [info('m1', 'hard', 0.95, hardBand), info('m2', 'hard', 0.3, hardBand)];
    const f = buildFindings({ cells, stale: false });
    expect(f.map((x) => x.glyph.state)).toEqual(['zuSchwer', 'zuLeicht']);
    expect(f[0]!.value).toEqual({ amount: 0.3, unit: 'winRate' });
    expect(f[0]!.cells).toEqual([{ mission: 'm2', difficulty: 'hard' }]);
  });
  it('groups more than three cells of one difficulty and direction', () => {
    const three = ['a', 'b', 'c'].map((m) => info(m, 'hard', 0.95, hardBand));
    expect(buildFindings({ cells: three, stale: false })).toHaveLength(3);
    const four = ['a', 'b', 'c', 'd'].map((m) => info(m, 'hard', 0.95, hardBand));
    const f = buildFindings({ cells: four, stale: false });
    expect(f).toHaveLength(1);
    expect(f[0]).toMatchObject({ group: { difficulty: 'hard', direction: 'easy', count: 4 }, value: { amount: 4, unit: 'cells' } });
    expect(f[0]!.cells).toHaveLength(4);
  });
  it('adds attrition (from three cells), uncertain, hardly reached and stale; keeps at most four, worst first', () => {
    const heavy = Array.from({ length: ATTRITION_CAMPAIGN_MIN_CELLS }, (_, i) => info(`h${i}`, 'normal', 0.9, { winMin: 0.85 }, { deaths: 1.5 }));
    const cells = [
      ...heavy,
      info('u', 'hard', 0.4, hardBand, { ci: [0.3, 0.55] }),
      info('f', 'hard', 0.3, hardBand, { flags: ['arrival:low'] }),
      info('s', 'hard', 0.2, hardBand),
    ];
    const f = buildFindings({ cells, stale: true, ageDays: 3 });
    expect(f).toHaveLength(MAX_FINDINGS);
    expect(f.map((x) => x.kind)).toEqual(['offTarget', 'stale', 'attrition', 'uncertain']);
    expect(f[1]!.value).toEqual({ amount: 3, unit: 'days' });
    // a free slot shows attrition even from one cell, named in the sentence
    const few = buildFindings({ cells: heavy.slice(0, 1), stale: false });
    expect(few.map((x) => x.kind)).toEqual(['attrition']);
    expect(findingText(few[0]!, (id) => id)).toEqual({ sentence: 'Normal: h0: Siege passen, aber viele Ausfälle', value: '1 Mission' });
  });
  it('words a row from the structure', () => {
    const name = (id: string) => (id === 'm2' ? 'Asche über Erlbach' : id);
    const [single] = buildFindings({ cells: [info('m2', 'hard', 0.3, hardBand)], stale: false });
    expect(findingText(single!, name)).toEqual({ sentence: 'Asche über Erlbach, Schwer: zu schwer', value: '30 % Siege' });
    const [stale] = buildFindings({ cells: [], stale: true, ageDays: 1 });
    expect(findingText(stale!, name).value).toBe('1 Tag');
  });
});

describe('status chip', () => {
  it('running beats queued beats stale beats current', () => {
    const job = (state: 'running' | 'queued' | 'done', done = 0) => ({ kind: 'run' as const, state, progress: { type: 'progress' as const, done, total: 200, cellsDone: 0, cellsTotal: 1, cell: '', phase: 'run' as const } });
    expect(chipState([job('queued'), job('running', 124)], { hasRun: true, stale: true })).toEqual({ kind: 'running', percent: 62 });
    expect(chipState([job('queued')], { hasRun: true, stale: false })).toEqual({ kind: 'queued' });
    expect(chipState([job('done')], { hasRun: true, stale: true })).toEqual({ kind: 'stale' });
    expect(chipState([], { hasRun: true, stale: false })).toEqual({ kind: 'current' });
    expect(chipState([], { hasRun: false, stale: false })).toEqual({ kind: 'none' });
  });
});

describe('run choice', () => {
  const list = [{ id: 'newest' }, { id: 'overview' }];
  it('asked, else stored, else overview, else newest', () => {
    expect(chooseRun('x', 'newest', list)).toBe('x');
    expect(chooseRun(undefined, 'newest', list)).toBe('newest');
    expect(chooseRun(undefined, 'gone', list)).toBe('overview');
    expect(chooseRun(undefined, null, [{ id: 'a' }])).toBe('a');
    expect(chooseRun(undefined, null, [])).toBeUndefined();
    expect(ageInDays('2026-12-01T00:00:00Z', Date.parse('2026-12-04T12:00:00Z'))).toBe(3);
  });
});

describe('routes', () => {
  it('builds and parses every selection', () => {
    const r: LabRoute = { view: 'kampf', run: 'overview', mission: 'm1_5', difficulty: 'hard', player: 'average', seed: 7, from: 'ursache', extra: { cell: 'abc' } };
    const hash = buildRoute(r);
    expect(hash).toBe('#/kampf/overview?mission=m1_5&difficulty=hard&player=average&seed=7&from=ursache&cell=abc');
    expect(parseRoute(hash)).toEqual({ route: r });
  });
  it('an empty or unknown hash lands on Lage and is made canonical', () => {
    expect(parseRoute('')).toEqual({ route: { view: 'lage', extra: {} }, redirect: '#/lage' });
    expect(parseRoute('#/nirgends/x').route.view).toBe('lage');
  });
  it('drops invalid values', () => {
    const { route } = parseRoute('#/ursache/r?difficulty=brutal&seed=abc&from=zzz');
    expect(route).toEqual({ view: 'ursache', run: 'r', extra: {} });
  });
  it('redirects the old routes to their new homes', () => {
    expect(parseRoute('#/uebersicht/overview?cell=k1')).toEqual({ route: { view: 'lage', run: 'overview', extra: { cell: 'k1' } }, redirect: '#/lage/overview?cell=k1' });
    expect(parseRoute('#/stufen-kurve').redirect).toBe('#/ursache');
    expect(parseRoute('#/strategien/overview').redirect).toBe('#/lage/overview');
    expect(parseRoute('#/stellschrauben/var/base').redirect).toBe('#/versuch/var?base=base');
    expect(parseRoute('#/protokoll/overview/cellkey/12').redirect).toBe('#/kampf/overview?seed=12&cell=cellkey');
    expect(parseRoute('#/kampagne/overview').redirect).toBe('#/lage/overview?mode=kampagne');
  });
  it('a patch keeps selections across views and drops the view-owned keys', () => {
    const cur: LabRoute = { view: 'lage', run: 'r', mission: 'm1', difficulty: 'easy', player: 'p', seed: 3, extra: { mode: 'kampagne' } };
    expect(applyPatch(cur, { mission: 'm2' })).toEqual({ ...cur, mission: 'm2' });
    expect(applyPatch(cur, { view: 'ursache' })).toEqual({ view: 'ursache', run: 'r', mission: 'm1', difficulty: 'easy', player: 'p', extra: {} });
    expect(applyPatch(cur, { view: 'kampf', seed: 9, from: 'lage' })).toMatchObject({ view: 'kampf', seed: 9, from: 'lage' });
    expect(applyPatch(cur, { clear: ['mission'], extra: { mode: 'matrix' } })).toEqual({ view: 'lage', run: 'r', difficulty: 'easy', player: 'p', seed: 3, extra: { mode: 'matrix' } });
  });
});
