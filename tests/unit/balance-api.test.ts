import { beforeAll, describe, expect, it } from 'vitest';
import type { LabMeta } from '../../src/lab/balanceApi';
import { ApiError, isId, isLocalHost, isSameOrigin, JobQueue, planRun, runArgs, sanitizeInput, type Launch } from '../../tools/balance/api';
import { contentMeta } from '../../tools/balance/meta';
import { cellStatus } from '../../src/devtools/lab/status';
import { axesOf, findCell, isStale } from '../../src/devtools/lab/pivot';
import { buildHash, parseHash } from '../../src/devtools/lab/router';
import type { CellResult, ExperimentResult } from '../../src/lab/balanceTypes';

let meta: LabMeta;
beforeAll(() => {
  meta = { ...contentMeta(), hashes: { content: 'c1', engine: 'e1' }, limits: { maxRuns: 100, maxCells: 50, maxBattles: 2000 } };
});

const input = (over: Record<string, unknown> = {}) => ({
  id: 'mine',
  title: 'Mine',
  seed: 1,
  runs: 5,
  matrix: { nodes: ['m1_1'], difficulties: ['normal'], players: ['average'], armies: [{ kind: 'campaign', profile: '$player' }] },
  ...over,
});

describe('lab dev API: validation', () => {
  it('knows the reference profile and the overview preset', () => {
    expect(meta.referenceProfile).toBe('average');
    expect(meta.profiles.find((p) => p.reference)?.id).toBe('average');
    const overview = meta.presets.find((p) => p.id === 'overview')!;
    expect(overview.cells).toBe(81);
    expect(overview.needsNode).toBe(false);
    expect(meta.presets.find((p) => p.id === 'level-sweep')?.needsNode).toBe(true);
  });

  it('accepts only plain ids and local hosts', () => {
    expect(isId('level-sweep_m1_1.s2a')).toBe(true);
    for (const bad of ['a b', 'a;b', '../x', 'a/b', '', 'x'.repeat(81), 3, undefined]) expect(isId(bad)).toBe(false);
    expect(isLocalHost('localhost:5173')).toBe(true);
    expect(isLocalHost('127.0.0.1:5173')).toBe(true);
    expect(isLocalHost('[::1]:5173')).toBe(true);
    expect(isLocalHost('evil.example:5173')).toBe(false);
    expect(isLocalHost('localhost.evil.example')).toBe(false);
    expect(isLocalHost(undefined)).toBe(false);
    expect(isSameOrigin(undefined, 'localhost:5173')).toBe(true);
    expect(isSameOrigin('http://localhost:5173', 'localhost:5173')).toBe(true);
    expect(isSameOrigin('http://evil.example', 'localhost:5173')).toBe(false);
  });

  it('plans a preset run and builds an args array without shell text', () => {
    const plan = planRun({ preset: 'overview', runs: 12, seed: 3, name: 'my-run', overrides: ['core/balance#experience.killBase=38'] }, meta);
    expect(runArgs(plan)).toEqual(['run', 'overview', '--runs', '12', '--seed', '3', '--name', 'my-run', '--set', 'core/balance#experience.killBase=38', '--progress']);
    const sweep = planRun({ preset: 'level-sweep', node: 'm1_2', force: true }, meta);
    expect(runArgs(sweep)).toEqual(['run', 'level-sweep', '--node', 'm1_2', '--force', '--progress']);
  });

  it('rejects bad requests', () => {
    const bad = (body: unknown) => expect(() => planRun(body, meta)).toThrow(ApiError);
    bad(null);
    bad({});
    bad({ preset: 'nope' });
    bad({ preset: 'level-sweep' });
    bad({ preset: 'level-sweep', node: 'x; rm -rf' });
    bad({ preset: 'overview', name: 'a b' });
    bad({ preset: 'overview', overrides: ['no equals sign'] });
    bad({ preset: 'overview', runs: 'many' });
    bad({ preset: 'overview', input: input() });
  });

  it('clamps numbers and checks ids of a custom input', () => {
    expect(planRun({ preset: 'overview', runs: 100000, seed: -4 }, meta)).toMatchObject({ runs: 100, seed: 0 });
    const ok = sanitizeInput(input({ matrix: { nodes: ['m1_1'], difficulties: ['normal'], players: [{ label: 'brave', profile: 'average', style: { healBelow: 900, mistakes: -1 } }], armies: [{ kind: 'synthetic', level: { expectedOffset: 99 } }] } }), meta);
    expect(ok.matrix!.players[0]).toMatchObject({ style: { healBelow: 100, mistakes: 0 } });
    expect(ok.matrix!.armies[0]).toMatchObject({ level: { expectedOffset: 10 } });
    expect(() => sanitizeInput(input({ matrix: { nodes: ['nowhere'], difficulties: ['normal'], players: ['average'], armies: [{ kind: 'fresh' }] } }), meta)).toThrow(/unknown mission/);
    expect(() => sanitizeInput(input({ matrix: { nodes: ['m1_1'], difficulties: ['normal'], players: ['ghost'], armies: [{ kind: 'fresh' }] } }), meta)).toThrow(/unknown player/);
    expect(() => sanitizeInput(input({ id: 'a b' }), meta)).toThrow(ApiError);
    expect(() => sanitizeInput(input({ runs: 100, matrix: { nodes: ['prologue', 'm1_1', 'm1_2'], difficulties: ['easy', 'normal', 'hard'], players: ['average', 'novice', 'optimizer'], armies: [{ kind: 'fresh' }] } }), meta)).toThrow(/too many battles/);
    expect(() => sanitizeInput(input({ matrix: { nodes: ['m1_1'], difficulties: ['normal'], players: [{ label: 'x', style: { bogus: 1 } }], armies: [{ kind: 'fresh' }] } }), meta)).toThrow(/Unrecognized key/);
  });

  it('a custom run needs a spec file and passes only the file path', () => {
    const plan = planRun({ input: input(), noCache: true }, meta);
    expect(() => runArgs(plan)).toThrow();
    expect(runArgs(plan, '.sim/lab/specs/1-mine.json')).toEqual(['run', '.sim/lab/specs/1-mine.json', '--no-cache', '--progress']);
  });
});

/** A queue whose "processes" are driven by the test. */
function fakeQueue(limit = 1) {
  const launched: Launch[] = [];
  const killed: number[] = [];
  const q = new JobQueue({ limit, start: (l) => (launched.push(l), { kill: () => killed.push(launched.indexOf(l)) }), now: () => new Date('2026-12-04T10:00:00Z') });
  return { q, launched, killed };
}
const progress = (done: number) => JSON.stringify({ type: 'progress', done, total: 10, cellsDone: 1, cellsTotal: 2, cell: 'm1_1/normal/average/campaign', phase: 'run' });

describe('lab dev API: job queue', () => {
  it('runs one job at a time, queued jobs wait with their position', () => {
    const { q, launched } = fakeQueue();
    const a = q.enqueue('run', 'A', ['run', 'a']);
    const b = q.enqueue('run', 'B', ['run', 'b']);
    expect(launched).toHaveLength(1);
    expect(q.get(a.id)!.state).toBe('running');
    expect(q.get(b.id)).toMatchObject({ state: 'queued', position: 1 });
    launched[0]!.onExit(0);
    expect(q.get(a.id)!.state).toBe('done');
    expect(launched).toHaveLength(2);
    expect(q.get(b.id)).toMatchObject({ state: 'running' });
  });

  it('reads progress lines, the result and the error line', () => {
    const { q, launched } = fakeQueue();
    const a = q.enqueue('run', 'A', ['run', 'a']);
    launched[0]!.onLine(progress(3), 'stdout');
    launched[0]!.onLine('not json', 'stdout');
    expect(q.get(a.id)!.progress).toMatchObject({ done: 3, total: 10, cell: 'm1_1/normal/average/campaign' });
    launched[0]!.onLine(JSON.stringify({ type: 'result', file: 'f', id: 'exp1' }), 'stdout');
    launched[0]!.onExit(0);
    expect(q.get(a.id)).toMatchObject({ state: 'done', experimentId: 'exp1' });

    const b = q.enqueue('run', 'B', ['run', 'b']);
    launched[1]!.onLine(JSON.stringify({ type: 'error', message: 'bad override' }), 'stdout');
    launched[1]!.onExit(1);
    expect(q.get(b.id)).toMatchObject({ state: 'failed', error: 'bad override' });
  });

  it('a failed job without an error line reports the stderr tail', () => {
    const { q, launched } = fakeQueue();
    const a = q.enqueue('record', 'R', ['record']);
    launched[0]!.onLine('boom happened', 'stderr');
    launched[0]!.onExit(1);
    expect(q.get(a.id)).toMatchObject({ state: 'failed', error: 'boom happened' });
  });

  it('cancels a queued job at once and kills a running one', async () => {
    const { q, launched, killed } = fakeQueue();
    const a = q.enqueue('run', 'A', []);
    const b = q.enqueue('run', 'B', []);
    expect(q.cancel(b.id).state).toBe('cancelled');
    q.cancel(a.id);
    expect(killed).toEqual([0]);
    launched[0]!.onExit(null);
    expect(q.get(a.id)!.state).toBe('cancelled');
    expect((await q.wait(a.id)).state).toBe('cancelled');
    expect(() => q.cancel('nope')).toThrow(ApiError);
  });

  it('collects stdout of short commands and notifies subscribers', async () => {
    const { q, launched } = fakeQueue();
    const seen: string[] = [];
    const a = q.enqueue('enemy', 'E', ['enemy']);
    q.subscribe(a.id, (j) => seen.push(j.state));
    const done = q.wait(a.id);
    launched[0]!.onLine('{"a":1}', 'stdout');
    launched[0]!.onExit(0);
    expect((await done).state).toBe('done');
    expect(q.output(a.id)).toEqual(['{"a":1}']);
    expect(seen).toEqual(['done']);
  });

  it('a start that throws fails the job and the next one starts', () => {
    let n = 0;
    const q = new JobQueue({ limit: 1, start: () => { if (n++ === 0) throw new Error('spawn failed'); return { kill: () => undefined }; } });
    const a = q.enqueue('run', 'A', []);
    const b = q.enqueue('run', 'B', []);
    expect(q.get(a.id)).toMatchObject({ state: 'failed', error: 'spawn failed' });
    expect(q.get(b.id)!.state).toBe('running');
  });
});

describe('lab UI: pure helpers', () => {
  const cell = (axes: CellResult['axes'], status: CellResult['verdict']['status'], flags: string[] = []): CellResult =>
    ({ key: `${axes.node}${axes.difficulty}${axes.player}`, axes, verdict: { status, flags, corridor: { downsChecked: true } } }) as unknown as CellResult;
  const exp = {
    contentHash: 'old',
    engineHash: 'e1',
    cells: [cell({ node: 'm1_1', difficulty: 'hard', player: 'average', army: 'campaign' }, 'ok'), cell({ node: 'm1_1', difficulty: 'easy', player: 'novice', army: 'campaign' }, 'tooEasy')],
  } as unknown as ExperimentResult;

  it('status words: unsure only for ok verdicts with a crossing interval', () => {
    const ax = { node: 'a', difficulty: 'easy', player: 'p', army: 'x' } as const;
    expect(cellStatus(cell(ax, 'ok')).key).toBe('ok');
    expect(cellStatus(cell(ax, 'ok', ['win:uncertain'])).key).toBe('unsure');
    expect(cellStatus(cell(ax, 'tooHard', ['win:uncertain']))).toMatchObject({ key: 'tooHard', uncertain: true });
    expect(cellStatus(cell(ax, 'noData')).word).toBe('keine Daten');
  });

  it('pivots an experiment and detects stale hashes', () => {
    const axes = axesOf(exp);
    expect(axes).toMatchObject({ nodes: ['m1_1'], difficulties: ['easy', 'hard'], players: ['average', 'novice'] });
    expect(findCell(exp, { node: 'm1_1', difficulty: 'hard', player: 'average', army: 'campaign', overrides: '' })?.verdict.status).toBe('ok');
    expect(findCell(exp, { node: 'm1_1', difficulty: 'hard', player: 'novice', army: 'campaign', overrides: '' })).toBeUndefined();
    expect(isStale(exp, meta)).toBe(true);
    expect(isStale({ contentHash: 'c1', engineHash: 'e1' }, { ...meta, hashes: { content: 'c1', engine: 'e1' } })).toBe(false);
  });

  it('routes round-trip through the hash', () => {
    const r = parseHash('#/protokoll/overview/abc123/7?why=1');
    expect(r).toEqual({ tab: 'protokolle', args: ['overview', 'abc123', '7'], query: { why: '1' } });
    expect(buildHash(r)).toBe('#/protokoll/overview/abc123/7?why=1');
    expect(parseHash('#/nonsense').tab).toBe('uebersicht');
    expect(parseHash('').tab).toBe('uebersicht');
  });
});
