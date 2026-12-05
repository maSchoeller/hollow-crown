/** Balancing lab redesign: the shell renders its frame from props (function components expanded by hand, no DOM here) with a small fixture experiment. */
import type { ComponentChild, VNode } from 'preact';
import { describe, expect, it } from 'vitest';
import type { CellResult, ExperimentResult } from '../../src/lab/balanceTypes';
import { answerSentence } from '../../src/devtools/lab/model/answer';
import { matrixOf } from '../../src/devtools/lab/model/cells';
import { VIEW_IDS } from '../../src/devtools/lab/model/route';
import { ShellLayout, type ShellLayoutProps } from '../../src/devtools/lab/shell/ShellLayout';
import { StatusChip } from '../../src/devtools/lab/shell/StatusChip';
import { VIEWS } from '../../src/devtools/lab/shell/views';
import { Glyph } from '../../src/devtools/lab/ui/Glyph';
import { Popover } from '../../src/devtools/lab/ui/Popover';
import { VIEW_LABEL } from '../../src/devtools/lab/strings/shared';

interface Dump {
  text: string;
  classes: string[];
  nodes: Array<{ tag: string; props: Record<string, unknown> }>;
}
/** text, class names and elements of a vnode tree; function components are called, except those with hooks (kept as `<Name>`) */
function dump(n: ComponentChild, keep: unknown[] = [Popover]): Dump {
  const out: Dump = { text: '', classes: [], nodes: [] };
  const walk = (x: ComponentChild): void => {
    if (x === null || x === undefined || typeof x === 'boolean') return;
    if (typeof x === 'string' || typeof x === 'number') {
      out.text += ` ${String(x)}`;
      return;
    }
    if (Array.isArray(x)) return x.forEach(walk);
    const v = x as VNode<Record<string, unknown>>;
    if (typeof v.type === 'function') {
      if (keep.includes(v.type)) {
        out.nodes.push({ tag: `<${v.type.name}>`, props: v.props });
        return;
      }
      return walk((v.type as (p: unknown) => ComponentChild)(v.props));
    }
    out.nodes.push({ tag: v.type, props: v.props });
    const cls = v.props.class;
    if (typeof cls === 'string') out.classes.push(...cls.split(' '));
    walk(v.props.children as ComponentChild);
  };
  walk(n);
  out.text = out.text.replace(/\s+/g, ' ').trim();
  return out;
}

const cell = (node: string, difficulty: 'easy' | 'normal' | 'hard', win: number, band: { winMin?: number; winMax?: number }): CellResult =>
  ({ axes: { node, difficulty, player: 'average', army: 'campaign', overrides: '' }, stats: { arrived: 40, winRate: win, winCI: [win - 0.05, Math.min(1, win + 0.05)], downsAvg: 0.3, deathsAvg: 0.1 }, verdict: { corridor: { ...band, downsChecked: false }, flags: [], status: 'ok' } }) as unknown as CellResult;

const fixture = {
  spec: { id: 'fixture' },
  cells: [cell('m1', 'easy', 1, { winMin: 0.9 }), cell('m2', 'easy', 1, { winMin: 0.9 }), cell('m1', 'hard', 0.9, { winMin: 0.45, winMax: 0.7 }), cell('m2', 'hard', 0.6, { winMin: 0.45, winMax: 0.7 })],
} as unknown as ExperimentResult;

const props = (over: Partial<ShellLayoutProps> = {}): ShellLayoutProps => ({
  view: 'lage',
  hrefOf: (v) => `#/${v}/fixture`,
  chip: { kind: 'current' },
  chipHref: '#/laeufe/fixture',
  inspectorOpen: true,
  onToggleInspector: () => undefined,
  onStartRun: () => undefined,
  toolbarRef: () => undefined,
  inspectorRef: () => undefined,
  children: 'CONTENT',
  ...over,
});

describe('shell frame', () => {
  it('has the sidebar with the five views in order, the current one marked', () => {
    const d = dump(ShellLayout(props({ view: 'ursache' })));
    const items = d.nodes.filter((n) => n.props.class === 'nav-item');
    expect(items.map((n) => n.props.href)).toEqual(VIEW_IDS.map((v) => `#/${v}/fixture`));
    expect(items.filter((n) => n.props['aria-current'] === 'page').map((n) => n.props.href)).toEqual(['#/ursache/fixture']);
    expect(d.text).toContain(VIEW_LABEL.lage);
    expect(d.text).toContain('Läufe');
  });

  it('has toolbar slot, help, inspector toggle, primary button and content', () => {
    const d = dump(ShellLayout(props()));
    expect(d.classes).toEqual(expect.arrayContaining(['sidebar', 'toolbar', 'toolbar-slot', 'content', 'inspector', 'inspector-slot']));
    expect(d.nodes.some((n) => n.tag === '<Popover>' && n.props.label === 'Hilfe')).toBe(true);
    expect(d.text).toContain('Lauf starten');
    expect(d.text).toContain('CONTENT');
  });

  it('collapses the inspector without removing its slot', () => {
    const closed = dump(ShellLayout(props({ inspectorOpen: false })));
    expect(closed.classes).toContain('shell-no-inspector');
    expect(closed.nodes.find((n) => n.tag === 'aside')!.props.hidden).toBe(true);
    expect(closed.classes).toContain('inspector-slot');
  });

  it('the status chip says what is going on and opens Läufe', () => {
    expect(dump(StatusChip({ state: { kind: 'current' }, href: '#/laeufe' })).text).toBe('Stand aktuell');
    expect(dump(StatusChip({ state: { kind: 'stale' }, href: '#/laeufe' })).text).toBe('Veraltet');
    const running = dump(StatusChip({ state: { kind: 'running', percent: 62 }, href: '#/laeufe' }));
    expect(running.text).toBe('Läuft 62 %');
    expect(running.nodes.some((n) => n.tag === 'progress' && n.props.value === 62)).toBe(true);
    expect(running.nodes.find((n) => n.tag === 'a')!.props.href).toBe('#/laeufe');
  });

  it('has a root for each of the five views; Lage and Ursache need a loaded run', () => {
    expect(Object.keys(VIEWS).sort()).toEqual([...VIEW_IDS].sort());
    expect(VIEWS.lage.needsRun && VIEWS.ursache.needsRun).toBe(true);
    expect(VIEWS.versuch.needsRun || VIEWS.kampf.needsRun || VIEWS.laeufe.needsRun).toBe(false);
  });
});

describe('fixture experiment through the model and the glyph', () => {
  it('answers and draws the matrix of the reference player', () => {
    const cells = matrixOf(fixture, 'average');
    expect(cells).toHaveLength(4);
    expect(answerSentence(cells)).toBe('Leicht passt. Schwer: 1 zu leicht.');
    const glyphs = cells.map((c) => dump(Glyph({ state: c.state.key, ...(c.state.lean ? { lean: c.state.lean } : {}), attrition: c.attrition })).nodes[0]!.props['aria-label']);
    expect(glyphs).toEqual(['passt', 'passt', 'zu leicht', 'passt']);
  });
});
