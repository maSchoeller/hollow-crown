/**
 * Balancing lab, Versuch view: the root rendered with the trimmed overview fixture. There is no DOM here, so the hooks are replaced by
 * plain stand-ins (state stays at its first value, effects do not run) and the tree of vnodes is read as text, classes and elements.
 */
import { readFileSync } from 'node:fs';
import type { ComponentChild, VNode } from 'preact';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('preact/hooks', () => ({
  useState: (init: unknown) => [typeof init === 'function' ? (init as () => unknown)() : init, () => undefined],
  useEffect: () => undefined,
  useLayoutEffect: () => undefined,
  useMemo: (f: () => unknown) => f(),
  useCallback: (f: unknown) => f,
  useRef: (v: unknown) => ({ current: v ?? null }),
  useId: () => 'id',
  useContext: () => ({ toolbar: null, inspector: null }),
}));
vi.mock('../../src/devtools/lab/shell/slots', async () => {
  const { h } = await import('preact');
  return {
    ToolbarSlot: ({ children }: { children: ComponentChild }) => h('div', { 'data-slot': 'toolbar' }, children),
    InspectorSlot: ({ children }: { children: ComponentChild }) => h('div', { 'data-slot': 'inspector' }, children),
  };
});

import type { ExperimentListEntry, JobInfo, LabMeta } from '../../src/lab/balanceApi';
import type { ExperimentResult } from '../../src/lab/balanceTypes';
import { contentResource, experimentResource, jobsResource } from '../../src/devtools/lab/data';
import { parseRoute } from '../../src/devtools/lab/model/route';
import { emptyDraft } from '../../src/devtools/lab/model/versuchDraft';
import { axesOf } from '../../src/devtools/lab/pivot';
import type { ViewProps } from '../../src/devtools/lab/shell/contract';
import { Versuch } from '../../src/devtools/lab/views/versuch/Versuch';
import { draftStore, pendingStore } from '../../src/devtools/lab/views/versuch/store';

const base = JSON.parse(readFileSync(new URL('../fixtures/lab-ui/versuch-overview.json', import.meta.url), 'utf8')) as ExperimentResult;

interface Dump {
  text: string;
  classes: string[];
  nodes: Array<{ tag: string; props: Record<string, unknown> }>;
}
/** text, class names and elements of a vnode tree; every function component is called */
function dump(n: ComponentChild): Dump {
  const out: Dump = { text: '', classes: [], nodes: [] };
  const walk = (x: ComponentChild): void => {
    if (x === null || x === undefined || typeof x === 'boolean') return;
    if (typeof x === 'string' || typeof x === 'number') {
      out.text += ` ${String(x)}`;
      return;
    }
    if (Array.isArray(x)) return x.forEach(walk);
    const v = x as VNode<Record<string, unknown>>;
    if (typeof v.type === 'function') return walk((v.type as (p: unknown) => ComponentChild)(v.props));
    out.nodes.push({ tag: v.type, props: v.props });
    const cls = v.props.class;
    if (typeof cls === 'string') out.classes.push(...cls.split(' '));
    // a title attribute and the accessible name are text a reader gets, too
    const label = v.props['aria-label'];
    if (typeof label === 'string') out.text += ` ${label}`;
    walk(v.props.children as ComponentChild);
  };
  walk(n);
  out.text = out.text.replace(/\s+/g, ' ').trim();
  return out;
}

const meta = {
  nodes: [
    { id: 'm1_3', name: 'Die Brücke' },
    { id: 'm1_4', name: 'Der Pass' },
    { id: 'm1_5', name: 'Das Lager' },
  ],
  profiles: [
    { id: 'average', label: 'Durchschnitt', reference: true, battle: {}, home: {} },
    { id: 'novice', label: 'Anfänger', reference: false, battle: {}, home: {} },
  ],
  referenceProfile: 'average',
  patchOps: [],
  styleKnobs: [],
  limits: { maxRuns: 100, maxCells: 30, maxBattles: 5000 },
  hashes: { content: base.contentHash, engine: base.engineHash },
} as unknown as LabMeta;

const entry = (id: string): ExperimentListEntry => ({ id, title: id, cells: 18, runs: 40, startedAt: base.startedAt, finishedAt: base.finishedAt, file: `${id}.json` });

const props = (hash: string, over: Partial<ViewProps> = {}): ViewProps => ({
  route: parseRoute(hash).route,
  navigate: () => undefined,
  hrefFor: (p) => `#/x/${JSON.stringify(p)}`,
  meta,
  experiments: [entry('overview'), entry('versuch-overview')],
  run: { id: 'overview', entry: entry('overview'), exp: base, axes: axesOf(base), reference: 'average', stale: false },
  ...over,
});

/** the fixture with the wins of the hard cells of the reference player cut by 40 % */
function variant(): ExperimentResult {
  const cells = base.cells.map((c) => {
    if (c.axes.difficulty !== 'hard' || c.axes.player !== 'average') return c;
    const runs = c.runs.map((r) => ({ ...r }));
    let n = Math.round(0.4 * runs.filter((r) => r.outcome === 'victory').length);
    for (const r of runs)
      if (n > 0 && r.outcome === 'victory') {
        r.outcome = 'defeat';
        n--;
      }
    const arrived = runs.filter((r) => r.outcome !== 'notArrived').length;
    const wins = runs.filter((r) => r.outcome === 'victory').length;
    const rate = wins / arrived;
    return { ...c, runs, stats: { ...c.stats, winRate: rate, winCI: [Math.max(0, rate - 0.15), Math.min(1, rate + 0.15)] as [number, number] } };
  });
  return { ...base, spec: { ...base.spec, id: 'versuch-overview', note: 'Variante von overview: Schwer: Gegner-Werte in Prozent: 10' }, cells };
}

const balance = { difficulty: { easy: {}, normal: {}, hard: { enemyStatPercent: 0 } }, experience: {}, levelCurve: [10, 20], levels: {}, armySize: 4 };

beforeEach(() => {
  draftStore.set(emptyDraft());
  pendingStore.set({});
  contentResource.state = { status: 'ready', data: { balance } };
  jobsResource.state = { status: 'ready', data: [] };
  experimentResource('overview').state = { status: 'ready', data: base };
  experimentResource('versuch-overview').state = { status: 'ready', data: variant() };
});

const withEnemyChange = () => draftStore.set({ ...emptyDraft(), v: { ...emptyDraft().v, difficulty: { hard: { enemyStatPercent: '10' } } } });

describe('Versuch view, level one', () => {
  it('asks what to change when there is no change yet, with one action', () => {
    const d = dump(Versuch(props('#/versuch/overview')));
    expect(d.text).toContain('Was passiert, wenn du einen Wert änderst?');
    expect(d.text).toContain('Noch keine Änderung.');
    expect(d.nodes.filter((n) => n.tag === 'button' && /Änderung hinzufügen/.test(JSON.stringify(n.props.children)))).not.toHaveLength(0);
    expect(d.classes).not.toContain('vm');
    expect(d.classes).not.toContain('vs-measure');
  });

  it('lists the change in words with its old value, the scope behind a disclosure and "Messen" with its cost', () => {
    withEnemyChange();
    const d = dump(Versuch(props('#/versuch/overview?difficulty=hard')));
    expect(d.text).toContain('Messen zeigt, was die Änderung bewirkt.');
    expect(d.text).toContain('Schwer: Gegner-Werte in Prozent');
    expect(d.text).toContain('bisher 0');
    expect(d.text).toContain('Alle Missionen · Schwer · Durchschnitt');
    expect(d.text).toContain('3 Zellen, 120 Kämpfe');
    const measure = d.nodes.find((n) => n.tag === 'button' && JSON.stringify(n.props.children).includes('Messen'))!;
    expect(measure.props.disabled).toBe(false);
    // the scope itself is closed: its checkboxes are not built
    expect(d.nodes.some((n) => n.tag === 'input')).toBe(false);
    // nothing of level 3 and no raw keys
    expect(d.text).not.toMatch(/enemyStatPercent|Seed|Konfidenz/);
  });

  it('disables "Messen" and says why when a value is wrong', () => {
    draftStore.set({ ...emptyDraft(), v: { ...emptyDraft().v, difficulty: { hard: { enemyStatPercent: 'viel' } } } });
    const d = dump(Versuch(props('#/versuch/overview?difficulty=hard')));
    expect(d.nodes.find((n) => n.tag === 'button' && JSON.stringify(n.props.children).includes('Messen'))!.props.disabled).toBe(true);
    expect(d.text).toContain('keine Zahl');
  });
});

describe('Versuch view, result', () => {
  const hash = '#/versuch/overview?variant=versuch-overview&mission=m1_5&difficulty=hard';

  it('answers first, then shows the before/after matrix with both glyphs and the change in each cell', () => {
    const d = dump(Versuch(props(hash)));
    expect(d.text).toMatch(/^.*2 Zellen kommen ins Ziel/);
    expect(d.classes).toContain('vm');
    const cells = d.nodes.filter((n) => n.tag === 'button' && typeof n.props['data-m'] === 'string');
    // missions down, difficulties across: 3 x 3 for the reference player
    expect(cells).toHaveLength(9);
    const selected = cells.filter((n) => n.props['aria-pressed'] === true);
    expect(selected.map((n) => `${String(n.props['data-m'])}/${String(n.props['data-d'])}`)).toEqual(['m1_5/hard']);
    expect(String(selected[0]!.props['aria-label'])).toMatch(/Das Lager, Schwer\. Vorher: zu leicht\. Nachher: passt(, viele Ausfälle)?\. −\d+ Pkt\./);
    // roving tab stop: only the selected cell is reachable by Tab
    expect(cells.filter((n) => n.props.tabIndex === 0)).toHaveLength(1);
  });

  it('keeps level 3 closed and offers the two actions', () => {
    const d = dump(Versuch(props(hash)));
    expect(d.text).toContain('Änderung kopieren');
    expect(d.text).toContain('Als Lauf speichern');
    expect(d.text).toContain('Alle Zellen nach Wirkung');
    expect(d.nodes.some((n) => n.tag === 'table' && n.props.class === 'vr-table')).toBe(false);
  });

  it('shows the selected cell before and after in the inspector, with a way to the cause', () => {
    const d = dump(Versuch(props(hash)));
    expect(d.nodes.some((n) => n.props['data-slot'] === 'inspector')).toBe(true);
    expect(d.classes).toContain('vi');
    expect(d.text).toContain('Das Lager');
    expect(d.text).toContain('Die Siege sinken von 93 % auf');
    expect(d.text).toContain('Die Zelle ist jetzt passt.');
    expect(d.text).toContain('Ursache ansehen');
    const link = d.nodes.find((n) => n.tag === 'a' && JSON.stringify(n.props.children).includes('Ursache ansehen'))!;
    expect(String(link.props.href)).toContain('"view":"ursache"');
    expect(String(link.props.href)).toContain('"run":"versuch-overview"');
  });

  it('warns when the list of changes no longer matches the result', () => {
    draftStore.set({ ...emptyDraft(), v: { ...emptyDraft().v, difficulty: { hard: { enemyStatPercent: '25' } } } });
    expect(dump(Versuch(props(hash))).text).toContain('Das Ergebnis gehört zu anderen Änderungen');
  });

  it('compares two player types of the run without a measurement', () => {
    const d = dump(Versuch(props('#/versuch/overview?compare=novice&player=average')));
    expect(d.classes).toContain('vm');
    expect(d.text).not.toContain('Die Messung läuft');
  });
});

describe('Versuch view, empty, loading and error forms', () => {
  it('says that a run is missing, with the one action', () => {
    const d = dump(Versuch(props('#/versuch', { experiments: [], run: undefined })));
    expect(d.text).toContain('Ohne Lauf kein Versuch');
    expect(d.text).toContain('Lauf starten');
  });

  it('says that the named run does not exist', () => {
    const d = dump(Versuch(props('#/versuch/nirgends', { run: undefined })));
    expect(d.text).toContain('Lauf „nirgends“ nicht gefunden');
    expect(d.text).toContain('Läufe öffnen');
  });

  it('loads while the run or the result is on its way', () => {
    expect(dump(Versuch(props('#/versuch/overview', { run: undefined }))).text).toContain('Lade den Lauf');
    experimentResource('versuch-overview').state = { status: 'loading' };
    expect(dump(Versuch(props('#/versuch/overview?variant=versuch-overview'))).text).toContain('Lade das Ergebnis');
  });

  it('fails with a sentence and one action when the result cannot be loaded', () => {
    experimentResource('versuch-overview').state = { status: 'error', error: 'Der Dev-Server antwortet nicht.' };
    const d = dump(Versuch(props('#/versuch/overview?variant=versuch-overview')));
    expect(d.text).toContain('Das Ergebnis lässt sich nicht laden');
    expect(d.text).toContain('Der Dev-Server antwortet nicht.');
    expect(d.text).toContain('Erneut versuchen');
  });
});

describe('Versuch view, measuring', () => {
  const job = (state: JobInfo['state'], extra: Partial<JobInfo> = {}): JobInfo => ({ id: 'j1', kind: 'run', title: 'Versuch', state, createdAt: '2026-12-05T10:00:00Z', ...extra });

  it('shows progress and "Abbrechen" instead of the result while the job runs', () => {
    withEnemyChange();
    pendingStore.set({ purpose: 'measure', variantId: 'versuch-overview', baseId: 'overview', jobId: 'j1' });
    jobsResource.state = { status: 'ready', data: [job('running', { progress: { type: 'progress', done: 31, total: 50, cell: 'm1_4/hard' } as JobInfo['progress'] })] };
    const d = dump(Versuch(props('#/versuch/overview?difficulty=hard')));
    expect(d.text).toContain('Die Messung läuft.');
    expect(d.text).toContain('62 %');
    expect(d.text).toContain('Abbrechen');
    expect(d.nodes.find((n) => n.tag === 'button' && JSON.stringify(n.props.children).includes('Messe …'))!.props.disabled).toBe(true);
  });

  it('fails with a sentence and one action when the job failed', () => {
    withEnemyChange();
    pendingStore.set({ purpose: 'measure', variantId: 'versuch-overview', baseId: 'overview', jobId: 'j1' });
    jobsResource.state = { status: 'ready', data: [job('failed', { error: 'Der Kampf brach ab.' })] };
    const d = dump(Versuch(props('#/versuch/overview?difficulty=hard')));
    expect(d.text).toContain('Die Messung hat nicht geklappt');
    expect(d.text).toContain('Der Kampf brach ab.');
    expect(d.text).toContain('Erneut versuchen');
    expect(d.text).not.toContain('Die Messung läuft.');
  });
});
