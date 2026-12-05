/** Lage view: the pure parts (grid, keyboard movement, reason sentences, campaign strip, view model) on real cells of the overview run. */
import { describe, expect, it } from 'vitest';
import type { CellResult, ExperimentResult } from '../../src/lab/balanceTypes';
import fixture from '../fixtures/lab-ui/lage-overview.json';
import { describeCell } from '../../src/devtools/lab/model/cells';
import { findingPatch } from '../../src/devtools/lab/model/lageFindings';
import { buildGrid, campaignStrip, extraForMode, firstCell, gridCell, hasCampaign, lageModel, moveInGrid, modeOf, neighboursOf, playerRows, playersOf } from '../../src/devtools/lab/model/lageGrid';
import { bandText, cellMetrics, reasonSentence } from '../../src/devtools/lab/model/lageReason';
import { axesOf } from '../../src/devtools/lab/pivot';
import { buildFindings } from '../../src/devtools/lab/model/findings';

const exp = fixture as unknown as ExperimentResult;
const axes = axesOf(exp);
const model = (sel: { player?: string; mission?: string; difficulty?: 'easy' | 'normal' | 'hard'; extra?: Record<string, string> } = {}) =>
  lageModel({ exp, axes, reference: 'average', stale: false, finishedAt: exp.finishedAt, now: Date.parse(exp.finishedAt), meta: { levelTolerance: 1 }, sel: { extra: {}, ...sel } });

describe('players and mode', () => {
  it('puts the reference first', () => {
    expect(playersOf(axes, 'optimizer')[0]).toBe('optimizer');
    expect(playersOf(axes, 'average')).toEqual(['average', 'novice', 'optimizer']);
  });
  it('knows its mode from the route and keeps the matrix address clean', () => {
    expect(modeOf({ mode: 'kampagne' })).toBe('kampagne');
    expect(modeOf({})).toBe('matrix');
    expect(modeOf({ mode: 'x' })).toBe('matrix');
    expect(extraForMode('matrix')).toEqual({});
    expect(extraForMode('kampagne')).toEqual({ mode: 'kampagne' });
  });
});

describe('grid and keyboard movement', () => {
  const m = model();
  it('lays missions down and difficulties across', () => {
    expect(m.grid.rows).toHaveLength(9);
    expect(m.grid.difficulties).toEqual(['easy', 'normal', 'hard']);
    expect(m.grid.rows.every((r) => r.cells.every(Boolean))).toBe(true);
    expect(gridCell(m.grid, { mission: 'm1_5', difficulty: 'hard' })?.mission).toBe('m1_5');
    expect(firstCell(m.grid)).toEqual({ mission: 'prologue', difficulty: 'easy' });
  });
  it('moves with the arrow keys and stops at the edges', () => {
    const g = m.grid;
    expect(moveInGrid(g, { mission: 'm1_1', difficulty: 'easy' }, 'ArrowRight')).toEqual({ mission: 'm1_1', difficulty: 'normal' });
    expect(moveInGrid(g, { mission: 'm1_1', difficulty: 'easy' }, 'ArrowDown')).toEqual({ mission: 'm1_2', difficulty: 'easy' });
    expect(moveInGrid(g, { mission: 'prologue', difficulty: 'easy' }, 'ArrowUp')).toBeUndefined();
    expect(moveInGrid(g, { mission: 'prologue', difficulty: 'easy' }, 'ArrowLeft')).toBeUndefined();
    expect(moveInGrid(g, { mission: 'm1_8', difficulty: 'hard' }, 'ArrowDown')).toBeUndefined();
    expect(moveInGrid(g, { mission: 'm1_3', difficulty: 'normal' }, 'Home')).toEqual({ mission: 'm1_3', difficulty: 'easy' });
    expect(moveInGrid(g, { mission: 'm1_3', difficulty: 'normal' }, 'End')).toEqual({ mission: 'm1_3', difficulty: 'hard' });
    expect(moveInGrid(g, { mission: 'm1_3', difficulty: 'hard' }, 'End')).toBeUndefined();
  });
  it('skips a gap instead of stopping at it', () => {
    const cells = m.cells.filter((c) => !(c.mission === 'm1_1' && c.difficulty === 'normal'));
    const g = buildGrid(cells, axes.nodes, axes.difficulties);
    expect(moveInGrid(g, { mission: 'm1_1', difficulty: 'easy' }, 'ArrowRight')).toEqual({ mission: 'm1_1', difficulty: 'hard' });
    expect(moveInGrid(g, { mission: 'm1_1', difficulty: 'easy' }, 'ArrowDown')).toEqual({ mission: 'm1_2', difficulty: 'easy' });
  });
  it('lists the other difficulties as neighbours', () => {
    const n = neighboursOf(m.grid, { mission: 'm1_5', difficulty: 'normal' });
    expect(n.map((c) => c.difficulty)).toEqual(['easy', 'hard']);
  });
  it('gives the same cell for every player', () => {
    const rows = playerRows(exp, m.players, { mission: 'm1_5', difficulty: 'hard' });
    expect(rows.map((r) => r.player)).toEqual(['average', 'novice', 'optimizer']);
    expect(rows.every((r) => r.info?.mission === 'm1_5')).toBe(true);
  });
});

describe('view model', () => {
  it('answers from the cells of the player shown and ranks findings', () => {
    const m = model();
    expect(m.answer).toMatch(/^Leicht und Normal passen\./);
    expect(m.findings.length).toBeGreaterThan(0);
    expect(m.findings.length).toBeLessThanOrEqual(4);
  });
  it('falls back to the reference for an unknown player and flags a selection the run lacks', () => {
    expect(model({ player: 'nobody' }).player).toBe('average');
    expect(model({ player: 'novice' }).player).toBe('novice');
    const m = model({ mission: 'm1_5', difficulty: 'hard' });
    expect(m.selected?.mission).toBe('m1_5');
    expect(m.selectionMissing).toBe(false);
    const gone = model({ mission: 'nope', difficulty: 'hard' });
    expect(gone.selected).toBeUndefined();
    expect(gone.selectionMissing).toBe(true);
    expect(model().selectionMissing).toBe(false);
  });
  it('builds the campaign strip only in that mode', () => {
    expect(model().campaign).toBeUndefined();
    const m = model({ extra: { mode: 'kampagne' } });
    expect(m.campaignAvailable).toBe(true);
    expect(m.campaign).toHaveLength(9);
  });
  it('words the age of a stale run into the findings', () => {
    const cells = model().cells;
    const f = buildFindings({ cells, stale: true, ageDays: 3 });
    expect(f.some((x) => x.kind === 'stale') || f.length === 4).toBe(true);
  });
});

describe('campaign strip', () => {
  const m = model({ extra: { mode: 'kampagne' } });
  const strip = m.campaign!;
  it('adds deaths up down each difficulty, none before the first mission', () => {
    for (let col = 0; col < 3; col++) {
      expect(strip[0]![col]!.deathsSoFar).toBe(0);
      let sum = 0;
      for (let r = 0; r < strip.length; r++) {
        expect(strip[r]![col]!.deathsSoFar).toBeCloseTo(sum, 9);
        sum += m.grid.rows[r]!.cells[col]!.cell.stats.deathsAvg ?? 0;
      }
    }
  });
  it('carries the level, the expected one and the share still alive', () => {
    const s = strip[5]![2]!;
    const c = m.grid.rows[5]!.cells[2]!.cell;
    expect(s.level).toBe(c.army.levelAvg);
    expect(s.expected).toBe(c.army.expectedLevel);
    expect(s.alive).toBe(c.stats.arrivalRate);
    expect(s.levelOff).toBe(Math.abs(c.army.levelAvg - c.army.expectedLevel) > 1);
  });
  it('has no strip for runs without campaign armies, and an unknown count stays unknown', () => {
    const fixed = m.cells.map((c) => ({ ...c, cell: { ...c.cell, spec: { army: { kind: 'fixed' } } } as unknown as CellResult }));
    expect(hasCampaign(fixed)).toBe(false);
    expect(hasCampaign(m.cells)).toBe(true);
    const noDeaths = m.cells.map((c) => describeCell({ ...c.cell, stats: { ...c.cell.stats, deathsAvg: undefined } } as unknown as CellResult));
    const s = campaignStrip(buildGrid(noDeaths, axes.nodes, axes.difficulties), 1);
    expect(s[0]![0]!.deathsSoFar).toBe(0);
    expect(s[1]![0]!.deathsSoFar).toBeUndefined();
  });
});

describe('reason sentence and metrics', () => {
  const m = model();
  const byState = (key: string) => m.cells.find((c) => c.state.key === key);

  it('names the band in words', () => {
    const c = byState('passt')!;
    expect(bandText(c)).toMatch(/\d+–\d+ %|^ab \d+ %|^bis \d+ %/);
  });
  it('says what is wrong in the owner words and never leaks a flag key', () => {
    for (const c of m.cells) {
      const s = reasonSentence(c);
      expect(s.length).toBeGreaterThan(10);
      expect(s).not.toMatch(/win:|downs:|level:|arrival:|[Ss]eed|Konfidenz/);
    }
    const easy = byState('zuLeicht');
    if (easy) expect(reasonSentence(easy)).toMatch(/zu oft/);
    const unsure = byState('unsicher');
    if (unsure) expect(reasonSentence(unsure)).toMatch(/nicht sicher/);
  });
  it('mentions the level when the verdict flags it', () => {
    const c = m.cells.find((x) => x.state.key === 'zuLeicht' && x.cell.verdict.flags.includes('level:high'));
    if (c) expect(reasonSentence(c)).toMatch(/Stufe .* statt der erwarteten/);
  });
  it('gives exactly four metrics, with the target as the note of the first', () => {
    const items = cellMetrics(byState('passt')!);
    expect(items.map((i) => i.label)).toEqual(['Siege', 'Ausfälle', 'Tote', 'Runden']);
    expect(items[0]!.note).toMatch(/^Ziel /);
  });
  it('uses dashes, not zeros, for a cell nobody reached', () => {
    const c = describeCell({ ...m.cells[0]!.cell, stats: { ...m.cells[0]!.cell.stats, arrived: 0, winRate: 0 } });
    expect(c.state.key).toBe('keineDaten');
    expect(cellMetrics(c).map((i) => i.value)).toEqual(['–', '–', '–', '–']);
    expect(reasonSentence(c)).toMatch(/Kein Lauf/);
  });
  it('says there is no target when none exists', () => {
    const c = describeCell({ ...m.cells[0]!.cell, verdict: { ...m.cells[0]!.cell.verdict, corridor: { downsChecked: false } } });
    expect(c.state.noTarget).toBe(true);
    expect(reasonSentence(c)).toMatch(/kein Ziel/);
  });
});

describe('where a finding leads', () => {
  const m = model();
  it('opens Ursache for a single cell, selects the first of several, goes to Läufe for a stale run', () => {
    const base = { kind: 'offTarget', severity: 1, glyph: { state: 'zuLeicht' }, value: { amount: 1, unit: 'cells' } } as const;
    const one = findingPatch({ ...base, cells: [{ mission: 'm1_5', difficulty: 'hard' }] });
    expect(one).toEqual({ view: 'ursache', mission: 'm1_5', difficulty: 'hard' });
    const many = findingPatch({ ...base, cells: [{ mission: 'm1_5', difficulty: 'hard' }, { mission: 'm1_4', difficulty: 'hard' }] });
    expect(many).toEqual({ mission: 'm1_5', difficulty: 'hard' });
    expect(findingPatch({ ...base, kind: 'stale', cells: [] })).toEqual({ view: 'laeufe' });
    expect(m.findings.every((f) => (f.cells.length ? findingPatch(f).mission === f.cells[0]!.mission : findingPatch(f).view === 'laeufe'))).toBe(true);
  });
});
