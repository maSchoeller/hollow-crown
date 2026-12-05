/** Balancing lab, view "Läufe": the pure model (time wording, jobs, scope in words, recompute, sheet scope) and one render of the view root. */
import { h, type ComponentChild, type VNode } from 'preact';
import { describe, expect, it, vi } from 'vitest';
import type { ExperimentListEntry, JobInfo, LabMeta } from '../../src/lab/balanceApi';
import type { ExperimentResult } from '../../src/lab/balanceTypes';
import fixture from '../fixtures/lab-ui/laeufe-overview.json';

// The root uses hooks and the data layer; here they are replaced by plain values so the root can be expanded by hand (no DOM in this suite).
const jobsState = vi.hoisted(() => ({ value: { status: 'ready', data: [] as unknown[], reload: () => undefined } as { status: string; data?: unknown[]; error?: string; reload: () => void } }));
vi.mock('preact/hooks', () => ({
  useState: (v: unknown) => [typeof v === 'function' ? (v as () => unknown)() : v, () => undefined],
  useEffect: () => undefined,
  useMemo: (f: () => unknown) => f(),
  useRef: () => ({ current: null }),
  useContext: () => ({ toolbar: null, inspector: null }),
  useCallback: (f: unknown) => f,
}));
vi.mock('../../src/devtools/lab/data', async (orig) => ({ ...(await orig<typeof import('../../src/devtools/lab/data')>()), useResource: () => jobsState.value }));
vi.mock('../../src/devtools/lab/shell/slots', () => ({
  ToolbarSlot: ({ children }: { children: ComponentChild }) => children,
  InspectorSlot: ({ children }: { children: ComponentChild }) => h('aside', { 'data-slot': 'inspector' }, children as never),
}));

import { activeJobs, answerLine, durationWords, failedJob, newestFirst, recomputeRequest, runStatus, scopeWords, summarize, whenWords } from '../../src/devtools/lab/model/laeufe';
import { ARMY_CHOICES, cellCount, customRequest, defaultMission, defaultScope, initialPreset, orderedPresets, presetRequest, runStamp, scopeProblem, scopeProblemText, toggled } from '../../src/devtools/lab/model/laeufeSheet';
import { Laeufe } from '../../src/devtools/lab/views/laeufe/Laeufe';
import type { ActiveRun } from '../../src/devtools/lab/shell/contract';
import { axesOf } from '../../src/devtools/lab/pivot';
import { LAEUFE, PRESET_WORDS, SHEET } from '../../src/devtools/lab/strings/laeufe';

const entry = fixture.entry as ExperimentListEntry;
const exp = fixture.exp as unknown as ExperimentResult;

const preset = (id: string, cells: number, runs: number, needsNode = false) => ({ id, title: `title ${id}`, cells, runs, needsNode });
const meta = {
  nodes: [
    { id: 'prologue', name: 'Prolog', map: 'a', act: 1, expectedLevel: 1, kind: 'story' },
    { id: 'm1_1', name: 'Erste Schritte', map: 'b', act: 1, expectedLevel: 2, kind: 'story' },
    { id: 'm1_4', name: 'Die Brücke', map: 'c', act: 1, expectedLevel: 4, kind: 'story' },
    { id: 's_x', name: 'Nebenweg', map: 'd', act: 1, expectedLevel: 3, kind: 'side' },
  ],
  difficulties: [
    { id: 'easy', label: 'Leicht' },
    { id: 'normal', label: 'Normal' },
    { id: 'hard', label: 'Schwer' },
  ],
  profiles: [
    { id: 'average', label: 'Durchschnittsspieler', reference: true },
    { id: 'novice', label: 'Anfänger', reference: false },
  ],
  referenceProfile: 'average',
  presets: [preset('early', 45, 20), preset('level-sweep', 18, 20, true), preset('overview', 81, 20), preset('abilities', 40, 16), preset('profiles', 72, 20)],
  hashes: { content: fixture.entry.contentHash, engine: fixture.entry.engineHash },
  limits: { maxRuns: 500, maxCells: 400, maxBattles: 60_000 },
} as unknown as LabMeta;

const job = (over: Partial<JobInfo>): JobInfo => ({ id: 'r1', kind: 'run', title: 'Übersicht', state: 'running', createdAt: '2026-12-05T10:00:00Z', ...over });

describe('time wording', () => {
  const now = new Date(2026, 11, 5, 12, 0, 0).getTime();
  const at = (d: number, h: number, m: number) => new Date(2026, 11, d, h, m, 0).toISOString();
  it('says today, yesterday, days ago and the date', () => {
    expect(whenWords(new Date(now - 20_000).toISOString(), now)).toBe('gerade eben');
    expect(whenWords(at(5, 10, 33), now)).toBe('heute, 10:33');
    expect(whenWords(at(4, 21, 5), now)).toBe('gestern, 21:05');
    expect(whenWords(at(2, 9, 0), now)).toBe('vor 3 Tagen');
    expect(whenWords(at(20, 9, 0).replace('2026-12', '2026-11'), now)).toMatch(/^\d{2}\.\d{2}\.2026$/);
    expect(whenWords('nonsense', now)).toBe('');
  });
  it('words the real run duration of the fixture', () => {
    expect(durationWords(entry.startedAt, entry.finishedAt)).toBe('47 Min.');
    expect(durationWords('2026-12-05T10:00:00Z', '2026-12-05T11:05:00Z')).toBe('1 Std. 5 Min.');
    expect(durationWords('2026-12-05T10:00:00Z', '2026-12-05T10:00:20Z')).toBe('unter 1 Min.');
  });
});

describe('runs and jobs', () => {
  it('marks a run stale when content or engine changed', () => {
    expect(runStatus(entry, meta)).toBe('current');
    expect(runStatus({ ...entry, engineHash: 'other' }, meta)).toBe('stale');
    expect(runStatus({ ...entry, contentHash: 'other' }, meta)).toBe('stale');
  });
  it('lists running jobs before the queue and computes the percentage', () => {
    const lines = activeJobs([
      job({ id: 'q2', state: 'queued', position: 2, title: 'B' }),
      job({ id: 'q1', state: 'queued', position: 1, title: 'A' }),
      job({ id: 'r', progress: { type: 'progress', done: 31, total: 50, cellsDone: 12, cellsTotal: 81, cell: 'x', phase: 'run' } }),
      job({ id: 'd', state: 'done' }),
      job({ id: 'rec', kind: 'record' }),
    ]);
    expect(lines.map((l) => l.id)).toEqual(['r', 'q1', 'q2']);
    expect(lines[0]).toMatchObject({ percent: 62, detail: 'Zelle 13 von 81' });
    expect(lines[1]).toMatchObject({ percent: undefined, detail: 'wartet, Platz 1 in der Schlange' });
    expect(activeJobs([job({})])[0]).toMatchObject({ percent: undefined, detail: 'startet' });
  });
  it('reports a failed run only when it is the newest finished one', () => {
    expect(failedJob([job({ state: 'failed', error: 'kaputt' }), job({ id: 'o', state: 'done' })])?.error).toBe('kaputt');
    expect(failedJob([job({ id: 'n', state: 'done' }), job({ state: 'failed' })])).toBeUndefined();
    expect(failedJob([job({ state: 'running' })])).toBeUndefined();
  });
  it('writes one answer sentence', () => {
    const none = { total: 0, stale: 0, running: 0, queued: 0 };
    expect(answerLine(none)).toBe('Noch kein Lauf gespeichert.');
    expect(answerLine({ ...none, total: 1 })).toBe('Der Lauf ist aktuell.');
    expect(answerLine({ ...none, total: 3 })).toBe('Alle Läufe sind aktuell.');
    expect(answerLine({ ...none, total: 3, stale: 2 })).toBe('2 von 3 Läufen sind veraltet.');
    expect(answerLine({ ...none, total: 2, stale: 2 })).toBe('Alle Läufe sind veraltet.');
    expect(answerLine({ ...none, total: 3, running: 1, queued: 1 })).toBe('Ein Lauf läuft. Ein weiterer wartet. Alle Läufe sind aktuell.');
    expect(answerLine({ ...none, queued: 2 })).toBe('2 Läufe warten.');
    expect(summarize([entry, { ...entry, id: 'b', engineHash: 'x' }], [job({})], meta)).toEqual({ total: 2, stale: 1, running: 1, queued: 0 });
  });
  it('sorts the newest run first', () => {
    const older = { ...entry, id: 'older', finishedAt: '2026-12-01T10:00:00Z' };
    expect(newestFirst([older, entry]).map((e) => e.id)).toEqual(['overview', 'older']);
  });
});

describe('scope in words', () => {
  it('names missions, difficulties, players and army of the fixture', () => {
    expect(axesOf(exp).nodes).toEqual(['prologue', 'm1_4']);
    const lines = Object.fromEntries(scopeWords(exp, meta).map((l) => [l.label, l.value]));
    expect(lines['Missionen']).toBe('Prolog, Die Brücke');
    expect(lines['Schwierigkeiten']).toBe('Leicht, Normal, Schwer');
    expect(lines['Spielertypen']).toBe('Durchschnittsspieler');
    expect(lines['Armee']).toBe('Kampagnen-Armee');
  });
  it('shortens a long mission list to a range', () => {
    const many = { cells: ['prologue', 'm1_1', 'm1_4', 's_x'].map((node) => ({ axes: { node, difficulty: 'easy', player: 'average', army: 'campaign' } })) } as unknown as ExperimentResult;
    expect(scopeWords(many, meta)[0]?.value).toBe('4 Missionen, Prolog bis Nebenweg');
  });
});

describe('recompute request', () => {
  it('goes through the preset for a preset run and keeps the run count', () => {
    expect(recomputeRequest({ id: 'overview', runs: 40 }, meta)).toEqual({ preset: 'overview', runs: 40, name: 'overview' });
    expect(recomputeRequest({ id: 'overview', runs: 40 }, meta, exp)).toMatchObject({ preset: 'overview', seed: 1 });
  });
  it('finds the mission of a preset with a mission variable', () => {
    expect(recomputeRequest({ id: 'level-sweep-m1_4', runs: 20 }, meta)).toEqual({ preset: 'level-sweep', node: 'm1_4', runs: 20, name: 'level-sweep-m1_4' });
    expect(recomputeRequest({ id: 'level-sweep-nowhere', runs: 20 }, meta)).toBeUndefined();
  });
  it('rebuilds an own run from its stored spec, as matrix when the matrix still fits', () => {
    expect(recomputeRequest({ id: 'lauf-1', runs: 40 }, meta)).toBeUndefined();
    const req = recomputeRequest({ id: 'lauf-1', runs: 40 }, meta, exp);
    expect(req).toMatchObject({ force: true, name: 'overview', runs: 40 });
    expect(req?.input?.matrix?.nodes).toEqual(['prologue', 'm1_4']);
    expect(req?.input?.cells).toBeUndefined();
  });
  it('falls back to the cells when a cell has changes of its own', () => {
    const withOverride = { spec: { ...exp.spec, cells: exp.spec.cells.map((c, i) => (i === 0 ? { ...c, overrides: [{ file: 'core/balance', path: 'a.b', op: 'set', value: 1 }] } : c)) } } as unknown as ExperimentResult;
    const req = recomputeRequest({ id: 'lauf-1', runs: 40 }, meta, withOverride);
    expect(req?.input?.matrix).toBeUndefined();
    expect(req?.input?.cells).toHaveLength(6);
  });
});

describe('sheet scope', () => {
  it('puts the four presets of the owner first and opens on the overview', () => {
    expect(orderedPresets(meta.presets).map((p) => p.id)).toEqual(['overview', 'profiles', 'level-sweep', 'early', 'abilities']);
    expect(initialPreset(meta.presets)).toBe('overview');
    expect(initialPreset(meta.presets, 'early')).toBe('early');
    expect(initialPreset(meta.presets, 'gone')).toBe('overview');
    expect(PRESET_WORDS['level-sweep']?.title).toBe('Stufen-Kurve');
  });
  it('defaults to every story mission for the reference player', () => {
    const s = defaultScope(meta);
    expect(s).toMatchObject({ nodes: ['prologue', 'm1_1', 'm1_4'], difficulties: ['easy', 'normal', 'hard'], players: ['average'], armies: ['campaign'], runs: 20, seed: 1 });
    expect(cellCount(s)).toBe(9);
    expect(defaultMission(meta)).toBe('m1_1');
  });
  it('names what keeps an own scope from starting', () => {
    const s = defaultScope(meta);
    expect(scopeProblem(s, meta)).toBeUndefined();
    expect(scopeProblem({ ...s, nodes: [] }, meta)).toBe('nodes');
    expect(scopeProblem({ ...s, armies: [] }, meta)).toBe('armies');
    expect(scopeProblem({ ...s, runs: 1000 }, meta)).toBe('runs');
    expect(scopeProblem({ ...s, runs: 500, players: ['average', 'novice'], nodes: Array.from({ length: 50 }, (_, i) => `n${i}`) }, meta)).toBe('tooBig');
    expect(scopeProblemText('nodes', meta)).toBe(SHEET.needNodes);
  });
  it('builds the request of an own run with a fresh name and no raw keys in the title', () => {
    const when = new Date(2026, 11, 5, 10, 33);
    expect(runStamp(when)).toBe('lauf-20261205-1033');
    const req = customRequest({ ...defaultScope(meta), armies: ['campaign', 'fresh'], runs: 40, seed: 7 }, when);
    expect(req).toMatchObject({ runs: 40, seed: 7, name: 'lauf-20261205-1033' });
    expect(req.input?.title).toBe('Eigener Lauf: 3 Missionen, 3 Schwierigkeiten');
    expect(req.input?.matrix?.armies).toEqual([{ kind: 'campaign', profile: '$player' }, { kind: 'fresh' }]);
    expect(presetRequest(meta.presets[1]!, 'm1_4')).toEqual({ preset: 'level-sweep', node: 'm1_4' });
    expect(presetRequest(meta.presets[2]!, 'm1_4')).toEqual({ preset: 'overview' });
  });
  it('keeps the order of the list when toggling', () => {
    expect(toggled(['a', 'c'], 'b', ['a', 'b', 'c'])).toEqual(['a', 'b', 'c']);
    expect(toggled(['a', 'b'], 'a')).toEqual(['b']);
    expect(ARMY_CHOICES).toContain('chain');
  });
});

// ---------------------------------------------------------------------------------------------------------------------------------
// Render of the view root
// ---------------------------------------------------------------------------------------------------------------------------------

function text(n: ComponentChild): string {
  let out = '';
  const walk = (x: ComponentChild): void => {
    if (x === null || x === undefined || typeof x === 'boolean') return;
    if (typeof x === 'string' || typeof x === 'number') {
      out += ` ${String(x)}`;
      return;
    }
    if (Array.isArray(x)) return x.forEach(walk);
    const v = x as VNode<Record<string, unknown>>;
    if (typeof v.type === 'function') return walk((v.type as (p: unknown) => ComponentChild)(v.props));
    if (typeof v.props['aria-label'] === 'string') out += ` [${v.props['aria-label']}]`;
    walk(v.props.children as ComponentChild);
  };
  walk(n);
  return out.replace(/\s+/g, ' ').trim();
}

const run: ActiveRun = { id: 'overview', entry, exp, axes: axesOf(exp), reference: 'average', stale: false };
const viewProps = (over: Record<string, unknown> = {}) => ({ route: { view: 'laeufe', extra: {} }, navigate: () => undefined, hrefFor: () => '#/lage/overview', meta, experiments: [entry], run, ...over }) as unknown as Parameters<typeof Laeufe>[0];

describe('Laeufe view root', () => {
  it('shows the answer, the run with its state and the inspector with the scope in words', () => {
    jobsState.value = { status: 'ready', data: [], reload: () => undefined };
    const t = text(Laeufe(viewProps()));
    expect(t).toContain('Der Lauf ist aktuell.');
    expect(t).toContain(`Angezeigt wird: ${entry.title}`);
    expect(t).toContain('81 Zellen mit je 40 Läufen');
    expect(t).toContain('aktuell');
    expect(t).toContain('Angezeigter Lauf');
    expect(t).toContain('Spielertypen Durchschnittsspieler');
    expect(t).toContain('3.240');
    expect(t).not.toContain(LAEUFE.recompute);
  });
  it('offers "Neu rechnen" for a stale run and "Abbrechen" for a running one', () => {
    jobsState.value = { status: 'ready', data: [job({ title: 'Frühspiel', progress: { type: 'progress', done: 5, total: 10, cellsDone: 1, cellsTotal: 4, cell: 'x', phase: 'run' } })], reload: () => undefined };
    const stale = { ...entry, engineHash: 'old' };
    const t = text(Laeufe(viewProps({ experiments: [stale], run: { ...run, entry: stale, stale: true } })));
    expect(t).toContain('Ein Lauf läuft. Der Lauf ist veraltet.');
    expect(t).toContain('veraltet');
    expect(t).toContain('Neu rechnen');
    expect(t).toContain('Frühspiel 50 %');
    expect(t).toContain('Zelle 2 von 4');
    expect(t).toContain('Abbrechen');
  });
  it('has an empty form with one action, and an error form for the job status', () => {
    jobsState.value = { status: 'ready', data: [], reload: () => undefined };
    const empty = text(Laeufe(viewProps({ experiments: [], run: undefined })));
    expect(empty).toContain(LAEUFE.emptyTitle);
    expect(empty).toContain('Lauf starten');
    jobsState.value = { status: 'error', error: 'Der Dev-Server antwortet nicht.', reload: () => undefined };
    const err = text(Laeufe(viewProps()));
    expect(err).toContain(LAEUFE.jobsErrorTitle);
    expect(err).toContain('Der Dev-Server antwortet nicht.');
    expect(err).toContain('Erneut versuchen');
    jobsState.value = { status: 'loading', reload: () => undefined };
    expect(text(Laeufe(viewProps()))).toContain(LAEUFE.loadingJobs);
  });
});
