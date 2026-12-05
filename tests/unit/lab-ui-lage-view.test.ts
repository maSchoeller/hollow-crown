/** Lage view: the root rendered from props (components expanded by hand, no DOM) on the overview fixture. Counts what level one shows. */
import type { ComponentChild, VNode } from 'preact';
import { describe, expect, it, vi } from 'vitest';
import type { LabMeta } from '../../src/lab/balanceApi';
import type { ExperimentResult } from '../../src/lab/balanceTypes';
import fixture from '../fixtures/lab-ui/lage-overview.json';
import { buildRoute, type LabRoute, type RoutePatch } from '../../src/devtools/lab/model/route';
import { axesOf } from '../../src/devtools/lab/pivot';
import type { RunViewProps } from '../../src/devtools/lab/shell/contract';
import { InspectorSlot, ToolbarSlot } from '../../src/devtools/lab/shell/slots';
import { Lage } from '../../src/devtools/lab/views/lage/Lage';

const exp = fixture as unknown as ExperimentResult;
const NAMES: Record<string, string> = { prologue: 'Prolog', m1_1: 'Steckbriefe', m1_2: 'Asche über Erlbach', m1_3: 'Der Fremde mit dem Siegel', m1_4: 'Die Spur des Maklers', m1_5: 'Der Hof', m1_6: 'Die Furt', m1_7: 'Das Lager', m1_8: 'Der Pass' };
const meta = { nodes: Object.entries(NAMES).map(([id, name]) => ({ id, name, map: id, act: 1, expectedLevel: 5, kind: 'story' })), profiles: [{ id: 'average', label: 'Durchschnitt' }, { id: 'novice', label: 'Anfänger' }, { id: 'optimizer', label: 'Optimierer' }], referenceProfile: 'average', levelTolerance: 1 } as unknown as LabMeta;

interface Part {
  text: string;
  nodes: Array<{ tag: string; props: Record<string, unknown> }>;
}
/** The visible text and the elements of a tree, split into content, toolbar and inspector. */
function render(root: ComponentChild): { content: Part; toolbar: Part; inspector: Part } {
  const parts = { content: { text: '', nodes: [] } as Part, toolbar: { text: '', nodes: [] } as Part, inspector: { text: '', nodes: [] } as Part };
  const walk = (x: ComponentChild, into: Part): void => {
    if (x === null || x === undefined || typeof x === 'boolean') return;
    if (typeof x === 'string' || typeof x === 'number') {
      into.text += ` ${String(x)}`;
      return;
    }
    if (Array.isArray(x)) return x.forEach((c) => walk(c, into));
    const v = x as VNode<Record<string, unknown>>;
    if (v.type === ToolbarSlot) return walk(v.props.children as ComponentChild, parts.toolbar);
    if (v.type === InspectorSlot) return walk(v.props.children as ComponentChild, parts.inspector);
    if (typeof v.type === 'function') return walk((v.type as (p: unknown) => ComponentChild)(v.props), into);
    into.nodes.push({ tag: v.type, props: v.props });
    walk(v.props.children as ComponentChild, into);
  };
  walk(root, parts.content);
  for (const p of Object.values(parts)) p.text = p.text.replace(/\s+/g, ' ').trim();
  return parts;
}

function props(route: Partial<LabRoute> = {}, patches: Array<{ patch: RoutePatch; replace?: boolean }> = []): RunViewProps {
  const full: LabRoute = { view: 'lage', extra: {}, ...route };
  return {
    route: full,
    navigate: (patch, opts) => void patches.push({ patch, ...(opts?.replace !== undefined ? { replace: opts.replace } : {}) }),
    hrefFor: (p) => buildRoute({ ...full, ...p, extra: p.extra ?? full.extra } as LabRoute),
    meta,
    experiments: [],
    run: { id: 'overview', entry: { id: 'overview', title: 'Übersicht', cells: 81, runs: 40, startedAt: exp.finishedAt, finishedAt: exp.finishedAt, file: 'overview.json' }, exp, axes: axesOf(exp), reference: 'average', stale: false },
  };
}

const numbers = (s: string): string[] => s.match(/\d+(?:,\d+)?/g) ?? [];
const words = (s: string): string[] => s.split(/\s+/).filter((w) => /[A-Za-zÄÖÜäöüß]{2,}/.test(w));

describe('Lage, level one', () => {
  const { content, toolbar, inspector } = render(Lage(props()));

  it('answers first, then the findings, then the matrix', () => {
    expect(content.text).toMatch(/^Leicht und Normal passen\./);
    const h1 = content.nodes.find((n) => n.tag === 'h1');
    expect(h1).toBeTruthy();
    const findings = content.nodes.find((n) => n.tag === 'ul');
    expect(findings).toBeTruthy();
    const rows = content.nodes.filter((n) => n.tag === 'a');
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.length).toBeLessThanOrEqual(4);
  });

  it('shows one glyph and one win rate per cell: 27 cells, nine missions', () => {
    const cells = content.nodes.filter((n) => n.props.role === 'gridcell' && n.tag === 'button');
    expect(cells).toHaveLength(27);
    expect(cells.every((c) => typeof c.props.title === 'string' && (c.props['aria-label'] as string).includes('Siege'))).toBe(true);
    expect(content.nodes.filter((n) => n.props.role === 'rowheader')).toHaveLength(9);
  });

  it('keeps level one at or below 45 numbers and 80 words', () => {
    expect(numbers(content.text).length).toBeLessThanOrEqual(45);
    expect(words(content.text).length).toBeLessThanOrEqual(80);
  });

  it('shows no raw flag keys or jargon', () => {
    expect(content.text + toolbar.text + inspector.text).not.toMatch(/win:|downs:|level:|arrival:|Seed|Konfidenz|Intervall/);
  });

  it('has exactly one tab stop in the matrix, on the first cell when nothing is selected', () => {
    const stops = content.nodes.filter((n) => n.props.role === 'gridcell' && n.props.tabIndex === 0);
    expect(stops).toHaveLength(1);
    expect(stops[0]!.props['data-mission']).toBe('prologue');
  });

  it('puts the players and the mode switch in the toolbar and a quiet hint in the inspector', () => {
    expect(toolbar.text).toContain('Durchschnitt');
    expect(toolbar.text).toContain('Anfänger');
    expect(toolbar.text).toContain('Matrix');
    expect(toolbar.text).toContain('Kampagne');
    expect(inspector.text).toContain('Wähle eine Zelle.');
  });
});

describe('Lage, a selected cell', () => {
  const sel = { mission: 'm1_5', difficulty: 'hard' as const };
  const out = render(Lage(props(sel)));

  it('marks it selected and makes it the tab stop', () => {
    const cell = out.content.nodes.find((n) => n.props['data-mission'] === 'm1_5' && n.props['data-difficulty'] === 'hard')!;
    expect(cell.props['aria-selected']).toBe(true);
    expect(cell.props.tabIndex).toBe(0);
  });

  it('fills the inspector: state word, reason, four numbers, players, neighbours, the way to Ursache', () => {
    const t = out.inspector.text;
    expect(t).toContain('Der Hof, Schwer');
    expect(t).toMatch(/Siege .*Ausfälle .*Tote .*Runden|\d+ ?% Siege/);
    for (const w of ['Siege', 'Ausfälle', 'Tote', 'Runden', 'Spielertypen', 'Nachbarn', 'Ursache ansehen']) expect(t).toContain(w);
    expect(t).toContain('Leicht');
    expect(t).toContain('Normal');
    expect(t).toMatch(/passt|zu leicht|zu schwer|unsicher|kaum erreicht|keine Daten/);
    const link = out.inspector.nodes.find((n) => n.tag === 'a' && String(n.props.href).startsWith('#/ursache'));
    expect(link?.props.href).toContain('mission=m1_5');
    expect(link?.props.href).toContain('difficulty=hard');
  });
});

describe('Lage, keyboard and routes', () => {
  it('selects a clicked cell in place and opens Ursache on Enter', () => {
    const patches: Array<{ patch: RoutePatch; replace?: boolean }> = [];
    const out = render(Lage(props({}, patches)));
    const cell = out.content.nodes.find((n) => n.props['data-mission'] === 'm1_2' && n.props['data-difficulty'] === 'normal')!;
    (cell.props.onClick as () => void)();
    expect(patches.pop()).toEqual({ patch: { mission: 'm1_2', difficulty: 'normal' }, replace: true });
    const grid = out.content.nodes.find((n) => n.props.role === 'grid')!;
    const prevent = vi.fn();
    const target = { closest: () => ({ dataset: { mission: 'm1_2', difficulty: 'normal' } }) };
    (grid.props.onKeyDown as (e: unknown) => void)({ key: 'Enter', target, preventDefault: prevent });
    expect(prevent).toHaveBeenCalled();
    expect(patches.pop()).toEqual({ patch: { view: 'ursache', mission: 'm1_2', difficulty: 'normal' } });
  });

  it('moves the selection with the arrow keys and clears it with Esc', () => {
    const patches: Array<{ patch: RoutePatch; replace?: boolean }> = [];
    const out = render(Lage(props({ mission: 'm1_2', difficulty: 'normal' }, patches)));
    const grid = out.content.nodes.find((n) => n.props.role === 'grid')!;
    const target = { closest: () => ({ dataset: { mission: 'm1_2', difficulty: 'normal' } }) };
    const root = { querySelectorAll: () => [] };
    (grid.props.onKeyDown as (e: unknown) => void)({ key: 'ArrowRight', target, currentTarget: root, preventDefault() {} });
    expect(patches.pop()).toEqual({ patch: { mission: 'm1_2', difficulty: 'hard' }, replace: true });
    const rootDiv = render(Lage(props({ mission: 'm1_2', difficulty: 'normal' }, patches))).content.nodes.find((n) => n.props.class === 'lage')!;
    (rootDiv.props.onKeyDown as (e: unknown) => void)({ key: 'Escape', preventDefault() {} });
    expect(patches.pop()).toEqual({ patch: { clear: ['mission', 'difficulty'] }, replace: true });
  });

  it('does not react to Esc without a selection', () => {
    const patches: Array<{ patch: RoutePatch; replace?: boolean }> = [];
    const rootDiv = render(Lage(props({}, patches))).content.nodes.find((n) => n.props.class === 'lage')!;
    (rootDiv.props.onKeyDown as (e: unknown) => void)({ key: 'Escape', preventDefault() {} });
    expect(patches).toHaveLength(0);
  });

  it('shows another player on request and names him in the toolbar selection', () => {
    const out = render(Lage(props({ player: 'novice' })));
    const pressed = out.toolbar.nodes.filter((n) => n.tag === 'button' && n.props['aria-pressed'] === true);
    expect(pressed.map((n) => n.props.children)).toContain('Anfänger');
  });
});

describe('Lage, the campaign strip', () => {
  it('shows level, share still alive and deaths so far per cell, with one legend line', () => {
    const out = render(Lage(props({ extra: { mode: 'kampagne' } })));
    expect(out.content.text).toMatch(/Stufe \d/);
    expect(out.content.text).toMatch(/\d+ % dabei/);
    expect(out.content.text).toMatch(/\d+(,\d+)? Tote/);
    expect(out.content.text).toContain('Je Zelle: Truppenstufe');
    expect(out.content.nodes.filter((n) => n.props.role === 'gridcell' && n.tag === 'button')).toHaveLength(27);
  });
});

describe('Lage, empty forms', () => {
  it('offers the reference player when the chosen one has no cells', () => {
    const p = props({ player: 'novice' });
    const emptyExp = { ...exp, cells: exp.cells.filter((c) => c.axes.player !== 'novice') };
    p.run = { ...p.run, exp: emptyExp, axes: { ...axesOf(emptyExp), players: ['average', 'novice'] } };
    const out = render(Lage(p));
    expect(out.content.text).toContain('Keine Daten für diesen Spieler');
    expect(out.content.text).toContain('Zum Referenzspieler');
  });

  it('says so in the inspector when the route names a cell the run lacks', () => {
    const out = render(Lage(props({ mission: 'm9_9', difficulty: 'hard' })));
    expect(out.inspector.text).toContain('Diese Zelle gibt es in diesem Lauf nicht.');
    expect(out.inspector.text).toContain('Auswahl aufheben');
  });

  it('says there is no campaign when the run has only fixed armies', () => {
    const p = props({ extra: { mode: 'kampagne' } });
    const fixed = { ...exp, cells: exp.cells.map((c) => ({ ...c, spec: { army: { kind: 'fixed' } } })) } as unknown as ExperimentResult;
    p.run = { ...p.run, exp: fixed };
    const out = render(Lage(p));
    expect(out.content.text).toContain('Keine Kampagnen-Läufe');
    expect(out.content.text).toContain('Lauf starten');
  });
});
