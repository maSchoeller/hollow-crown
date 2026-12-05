/** Ursache view root: rendered from props with the real-cell fixture (function components expanded by hand, no DOM). Checks what is on screen on each level. */
import type { ComponentChild, VNode } from 'preact';
import { describe, expect, it, vi } from 'vitest';
import fixture from '../fixtures/lab-ui/ursache-overview.json';
import type { LabMeta } from '../../src/lab/balanceApi';
import type { ExperimentResult } from '../../src/lab/balanceTypes';
import { applyPatch, buildRoute, type LabRoute, type RoutePatch } from '../../src/devtools/lab/model/route';
import { axesOf } from '../../src/devtools/lab/pivot';
import type { RunViewProps } from '../../src/devtools/lab/shell/contract';
import { InspectorSlot, ToolbarSlot } from '../../src/devtools/lab/shell/slots';
import { Disclosure } from '../../src/devtools/lab/ui/Disclosure';
import { CanonicalRoute, Ursache } from '../../src/devtools/lab/views/ursache/Ursache';
import { LOST_SHOWN } from '../../src/devtools/lab/model/ursache';

interface Node {
  tag: string;
  props: Record<string, unknown>;
  /** the closest slot the node sits in */
  slot?: 'toolbar' | 'inspector';
}
interface Dump {
  text: string;
  nodes: Node[];
  inSlot: (slot: 'toolbar' | 'inspector') => { text: string; nodes: Node[] };
}

/** Expands function components; hook users are kept as `<Name>` nodes, the two slots are walked through (with the slot noted). */
function dump(root: ComponentChild): Dump {
  const nodes: Node[] = [];
  const texts: Array<{ t: string; slot?: 'toolbar' | 'inspector' }> = [];
  const walk = (x: ComponentChild, slot?: 'toolbar' | 'inspector'): void => {
    if (x === null || x === undefined || typeof x === 'boolean') return;
    if (typeof x === 'string' || typeof x === 'number') {
      texts.push({ t: String(x), ...(slot ? { slot } : {}) });
      return;
    }
    if (Array.isArray(x)) return x.forEach((c) => walk(c, slot));
    const v = x as VNode<Record<string, unknown>>;
    if (typeof v.type === 'function') {
      if (v.type === ToolbarSlot || v.type === InspectorSlot) return walk(v.props.children as ComponentChild, v.type === ToolbarSlot ? 'toolbar' : 'inspector');
      if (v.type === Disclosure || v.type === CanonicalRoute) {
        nodes.push({ tag: `<${v.type.name}>`, props: v.props, ...(slot ? { slot } : {}) });
        return;
      }
      return walk((v.type as (p: unknown) => ComponentChild)(v.props), slot);
    }
    nodes.push({ tag: v.type, props: v.props, ...(slot ? { slot } : {}) });
    walk(v.props.children as ComponentChild, slot);
  };
  walk(root);
  const join = (xs: Array<{ t: string }>) => xs.map((x) => x.t).join(' ').replace(/\s+/g, ' ').trim();
  return {
    text: join(texts),
    nodes,
    inSlot: (slot) => ({ text: join(texts.filter((t) => t.slot === slot)), nodes: nodes.filter((n) => n.slot === slot) }),
  };
}

const exp = fixture as unknown as ExperimentResult;
const meta = {
  nodes: [
    { id: 'm1_3', name: 'Der Hohlweg', map: 'm', act: 1, expectedLevel: 3, kind: 'story' },
    { id: 'm1_4', name: 'Die Furt', map: 'm', act: 1, expectedLevel: 4, kind: 'story' },
  ],
  profiles: [
    { id: 'average', label: 'Durchschnitt' },
    { id: 'novice', label: 'Anfänger' },
    { id: 'optimizer', label: 'Optimierer' },
  ],
  referenceProfile: 'average',
  lordDownMax: 0.25,
  hashes: { content: 'c', engine: 'e' },
} as unknown as LabMeta;

function props(route: Partial<LabRoute> = {}, over: Partial<RunViewProps> = {}) {
  const full: LabRoute = { view: 'ursache', run: 'fixture', extra: {}, ...route };
  const navigate = vi.fn();
  const p: RunViewProps = {
    route: full,
    navigate,
    hrefFor: (patch: RoutePatch) => buildRoute(applyPatch(full, patch)),
    meta,
    experiments: [],
    run: { id: 'fixture', entry: { id: 'fixture' } as never, exp, axes: axesOf(exp), reference: 'average', stale: false },
    ...over,
  };
  return { p, navigate };
}

const hard = { mission: 'm1_3', difficulty: 'hard' as const, player: 'average' };

describe('Ursache view, levels one and two', () => {
  it('shows the sentence, four metrics and the line on the losses, nothing of level three', () => {
    const d = dump(Ursache(props(hard).p));
    expect(d.text).toContain('Die Siege passen (55 %), aber der Trupp zahlt viele Ausfälle dafür.');
    for (const label of ['Siege', 'Ausfälle', 'Tote', 'Truppenstufe']) expect(d.text).toContain(label);
    expect(d.text).toContain('Ziel 30–70 %');
    expect(d.text).toContain('erwartet 4');
    expect(d.text).toContain('14 von 31 Kämpfen verloren, jedes Mal fiel Liora.');
    expect(d.text).toContain('Passt · viele Ausfälle');
    // level three is behind closed rows: no table, no chart, no interval wording in the open
    expect(d.nodes.some((n) => n.tag === 'table' || (n.tag === 'svg' && String(n.props.class).startsWith('uc-')))).toBe(false);
    expect(d.text).not.toContain('sicher zwischen');
  });

  it('has no raw flag keys, no seed and no jargon on the screen', () => {
    const d = dump(Ursache(props(hard).p));
    expect(d.text).not.toMatch(/[a-z]+:[a-z]+/i);
    expect(d.text).not.toMatch(/seed|konfidenz|korridor|niedergestreckt/i);
  });

  it('lists the first lost battles as rows that open Kampf, the rest folded', () => {
    const d = dump(Ursache(props(hard).p));
    const rows = d.nodes.filter((n) => n.tag === 'a' && String(n.props.class).startsWith('row') && !n.slot);
    expect(rows).toHaveLength(14);
    const shown = rows.slice(0, LOST_SHOWN);
    expect(String(shown[0]!.props.href)).toMatch(/^#\/kampf\/fixture\?/);
    expect(String(shown[0]!.props.href)).toContain('seed=3');
    expect(String(shown[0]!.props.href)).toContain('mission=m1_3');
    expect(String(shown[0]!.props.href)).toContain('from=ursache');
    expect(d.text).toContain('Lauf 3, verloren in Runde 10');
    const more = d.nodes.filter((n) => n.tag === 'details');
    expect(more).toHaveLength(1);
    expect(d.text).toContain('Weitere 9 Kämpfe zeigen');
  });

  it('shows no lost-battle section when nothing was lost', () => {
    const d = dump(Ursache(props({ mission: 'm1_4', difficulty: 'normal', player: 'average' }).p));
    expect(d.text).not.toContain('Verlorene Kämpfe');
    expect(d.text).toContain('Kein Kampf verloren (39 gespielt).');
  });

  it('closes the seven level-three rows, in order, and builds none of their bodies', () => {
    const d = dump(Ursache(props(hard).p));
    const rows = d.nodes.filter((n) => n.tag === '<Disclosure>');
    expect(rows.map((n) => n.props.title)).toEqual(['Wer fällt und wann', 'Runden', 'Nebenziele', 'Stufen-Kurve', 'Armee und Gegner', 'Alle Läufe', 'Alle Zahlen']);
    expect(rows.some((n) => n.props.defaultOpen)).toBe(false);
    expect(rows[0]!.props.summary).toBe('14 verloren');
  });

  it('has the toolbar: previous (disabled on the first mission) and next mission, mission, difficulty, player', () => {
    const d = dump(Ursache(props(hard).p)).inSlot('toolbar');
    const buttons = d.nodes.filter((n) => n.tag === 'button' && n.props['aria-label']);
    expect(buttons.map((b) => [b.props['aria-label'], b.props.disabled])).toEqual([
      ['Vorherige Mission', true],
      ['Nächste Mission', false],
    ]);
    const selects = d.nodes.filter((n) => n.tag === 'select');
    expect(selects.map((n) => n.props['aria-label'])).toEqual(['Mission', 'Spielertyp']);
    expect(selects[0]!.props.value).toBe('m1_3');
    expect(d.text).toContain('Der Hohlweg');
    expect(d.text).toContain('Die Furt');
    for (const word of ['Leicht', 'Normal', 'Schwer', 'Durchschnitt', 'Anfänger', 'Optimierer']) expect(d.text).toContain(word);
    const groups = d.nodes.filter((n) => n.tag === 'div' && n.props.role === 'group').map((n) => n.props['aria-label']);
    expect(groups).toEqual(['Mission', 'Schwierigkeit']);
  });

  it('navigates with routes: next mission, other difficulty', () => {
    const { p, navigate } = props(hard);
    const d = dump(Ursache(p)).inSlot('toolbar');
    const next = d.nodes.find((n) => n.props['aria-label'] === 'Nächste Mission')!;
    (next.props.onClick as () => void)();
    expect(navigate).toHaveBeenCalledWith({ mission: 'm1_4' });
    const normal = d.nodes.find((n) => n.tag === 'button' && n.props['aria-pressed'] === false && (n.props.children as string) === 'Normal')!;
    (normal.props.onClick as () => void)();
    expect(navigate).toHaveBeenCalledWith({ difficulty: 'normal' });
  });

  it('has the inspector with Nachbarn and Spielertypen as links to routes', () => {
    const d = dump(Ursache(props(hard).p)).inSlot('inspector');
    expect(d.text).toContain('Nachbarn');
    expect(d.text).toContain('Spielertypen');
    const links = d.nodes.filter((n) => n.tag === 'a').map((n) => String(n.props.href));
    expect(links).toHaveLength(5);
    expect(links[0]).toBe('#/ursache/fixture?mission=m1_3&difficulty=easy&player=average');
    expect(links.some((l) => l.includes('player=novice') && l.includes('difficulty=hard'))).toBe(true);
    // the current player is marked
    expect(d.nodes.filter((n) => n.tag === 'a' && n.props['aria-current'] === 'true')).toHaveLength(1);
    expect(d.text).toContain('Durchschnitt');
    expect(d.text).toContain('40 %');
  });

  it('writes the fallback selection into the address when the route has none', () => {
    const { p } = props({});
    const d = dump(Ursache(p));
    const canon = d.nodes.find((n) => n.tag === '<CanonicalRoute>')!;
    expect(canon.props.patch).toEqual({ mission: 'm1_4', difficulty: 'hard', player: 'average' });
    expect(dump(Ursache(props(hard).p)).nodes.find((n) => n.tag === '<CanonicalRoute>')!.props.patch).toBeUndefined();
  });

  it('has an empty form with one action when the run has no cell', () => {
    const { p, navigate } = props({}, { run: { id: 'x', entry: { id: 'x' } as never, exp: { ...exp, cells: [] }, axes: { nodes: [], difficulties: [], players: [], armies: [], overrides: [] }, reference: 'average', stale: false } });
    const d = dump(Ursache(p));
    expect(d.text).toContain('Dieser Lauf hat keine Zellen');
    const button = d.nodes.find((n) => n.tag === 'button')!;
    (button.props.onClick as () => void)();
    expect(navigate).toHaveBeenCalledWith({ view: 'laeufe' });
    expect(d.inSlot('inspector').nodes).toHaveLength(0);
  });
});
