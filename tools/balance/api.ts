/**
 * Balancing lab dev API, the pure parts: request validation, command-line building and the job queue. No fs, no spawning (the Vite plugin
 * injects both), so all of it is unit-tested. Nothing from a request is ever put into a command line as text: ids are checked against
 * ID_PATTERN and the content, numbers are clamped integers, every value goes in as one element of an args array (no shell).
 */
import { parseExperiment, resolveExperiment } from '../../src/lab/balanceSpec';
import { parseOverride } from '../../src/lab/balanceOverrides';
import { ID_PATTERN, isFinished, type JobInfo, type JobKind, type LabMeta, type RunRequest } from '../../src/lab/balanceApi';
import type { ExperimentInput, PlayerSpec, ProgressLine } from '../../src/lab/balanceTypes';

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status = 400,
  ) {
    super(message);
  }
}

export const isId = (x: unknown): x is string => typeof x === 'string' && x.length <= 80 && ID_PATTERN.test(x);

/** An id from a request: a string of ID_PATTERN, else a 400. */
export function idOf(x: unknown, what: string): string {
  if (!isId(x)) throw new ApiError(`${what}: letters, digits, _ . - only`);
  return x;
}

/** A whole number from a request, clamped into [min, max]; a missing value gives `fallback`, a non-number is a 400. */
export function intOf(x: unknown, what: string, min: number, max: number, fallback?: number): number {
  if (x === undefined || x === null) {
    if (fallback === undefined) throw new ApiError(`${what} is missing`);
    return fallback;
  }
  if (typeof x !== 'number' || !Number.isFinite(x)) throw new ApiError(`${what} must be a number`);
  return Math.min(max, Math.max(min, Math.round(x)));
}

/** Only the local machine may talk to the API (a DNS-rebinding page on another host name is refused). */
export function isLocalHost(host: string | undefined): boolean {
  if (!host) return false;
  const name = host.startsWith('[') ? host.slice(0, host.indexOf(']') + 1) : host.split(':')[0]!;
  return name === 'localhost' || name === '127.0.0.1' || name === '[::1]';
}

/** The peer of the socket must be this machine too: a LAN client (`pnpm dev --host`) can send any `Host` header it likes. */
export function isLoopbackAddress(addr: string | undefined): boolean {
  return addr === '127.0.0.1' || addr === '::1' || addr === '::ffff:127.0.0.1';
}

/** A browser request that names an origin must come from the page of this server. */
export function isSameOrigin(origin: string | undefined, host: string | undefined): boolean {
  if (!origin) return true;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

/** The numbers of a custom player's style are clamped into the knob ranges. */
function clampStyle(style: PlayerSpec['style'], meta: LabMeta): PlayerSpec['style'] {
  if (!style) return undefined;
  const out: Record<string, number | boolean | string> = {};
  for (const [k, v] of Object.entries(style)) {
    const knob = meta.styleKnobs.find((x) => x.key === k);
    if (!knob) throw new ApiError(`unknown style field "${k}"`);
    if (knob.type === 'choice') {
      if (!knob.options?.some((o) => o.value === v)) throw new ApiError(`style ${k} must be one of ${(knob.options ?? []).map((o) => String(o.value)).join(', ')}`);
      out[k] = v as string | boolean;
    } else if (knob.type === 'boolean') {
      if (typeof v !== 'boolean') throw new ApiError(`style ${k} must be true or false`);
      out[k] = v;
    } else {
      if (typeof v !== 'number' || !Number.isFinite(v)) throw new ApiError(`style ${k} must be a number`);
      const n = Math.min(knob.max, Math.max(knob.min, v));
      out[k] = knob.step >= 1 ? Math.round(n) : Math.round(n * 1000) / 1000;
    }
  }
  return out as PlayerSpec['style'];
}

/**
 * Checks a custom experiment against the content (`meta`) and returns it with the numbers clamped. Throws a 400 naming the problem.
 * The structure is checked by the engine's own spec parser; this adds the ids of nodes and profiles, the limits and the clamping.
 */
export function sanitizeInput(raw: unknown, meta: LabMeta): ExperimentInput {
  try {
    return sanitize(raw, meta);
  } catch (e) {
    if (e instanceof ApiError) throw e;
    throw new ApiError(e instanceof Error ? e.message : String(e));
  }
}

function sanitize(raw: unknown, meta: LabMeta): ExperimentInput {
  const input = parseExperiment(raw);
  const out: ExperimentInput = { ...input, runs: Math.min(meta.limits.maxRuns, Math.max(1, input.runs)), seed: Math.round(input.seed) };
  if (!isId(out.id)) throw new ApiError('id: letters, digits, _ . - only');
  const nodes = new Set(meta.nodes.map((n) => n.id));
  const profiles = new Set(meta.profiles.map((p) => p.id));
  const checkNode = (n: string) => {
    if (!nodes.has(n)) throw new ApiError(`unknown mission "${n}"`);
  };
  const checkProfile = (p: string | undefined, what: string) => {
    if (p !== undefined && p !== '$player' && !profiles.has(p)) throw new ApiError(`${what}: unknown player profile "${p}"`);
  };
  const clampArmy = <A extends { kind: string }>(a: A): A => {
    if (a.kind === 'synthetic') {
      const s = a as unknown as { level: number | { expectedOffset: number } };
      s.level = typeof s.level === 'number' ? Math.min(60, Math.max(1, s.level)) : { expectedOffset: Math.min(10, Math.max(-10, s.level.expectedOffset)) };
    }
    if (a.kind === 'campaign') checkProfile((a as unknown as { profile: string }).profile, 'army');
    return a;
  };
  if (out.matrix) {
    out.matrix.nodes.forEach(checkNode);
    out.matrix.players = out.matrix.players.map((p) => {
      if (typeof p === 'string') {
        checkProfile(p, 'player');
        return p;
      }
      checkProfile(p.profile, 'player');
      const style = clampStyle(p.style, meta);
      return { ...p, ...(style ? { style } : {}) };
    });
    out.matrix.armies = out.matrix.armies.map((a) => clampArmy({ ...a }));
  }
  if (out.cells) {
    out.cells = out.cells.map((c) => {
      checkNode(c.node);
      checkProfile(c.player.profile, 'player');
      const style = clampStyle(c.player.style, meta);
      return { ...c, player: { ...c.player, ...(style ? { style } : {}) }, army: clampArmy({ ...c.army }) };
    });
  }
  for (const o of out.overrides ?? []) if (typeof o === 'string') parseOverrideChecked(o);
  const spec = resolveExperiment(out);
  if (spec.cells.length > meta.limits.maxCells) throw new ApiError(`too many cells (${spec.cells.length}, at most ${meta.limits.maxCells})`);
  if (spec.cells.length * spec.runs > meta.limits.maxBattles) throw new ApiError(`too many battles (${spec.cells.length} cells x ${spec.runs} runs, at most ${meta.limits.maxBattles})`);
  return out;
}

function parseOverrideChecked(s: string): void {
  try {
    parseOverride(s);
  } catch (e) {
    throw new ApiError(e instanceof Error ? e.message : `bad override "${s}"`);
  }
}

/** A validated run: what the plugin writes to a spec file (if `doc`) and which CLI arguments it builds. */
export interface RunPlan {
  title: string;
  /** a preset id, or undefined with `doc` */
  preset?: string;
  node?: string;
  doc?: ExperimentInput;
  runs?: number;
  seed?: number;
  name?: string;
  sets: string[];
  force: boolean;
  noCache: boolean;
}

export function planRun(body: unknown, meta: LabMeta): RunPlan {
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new ApiError('body must be a JSON object');
  const r = body as RunRequest;
  if ((r.preset === undefined) === (r.input === undefined)) throw new ApiError('give either preset or input');
  const sets = (r.overrides ?? []).map((s) => {
    if (typeof s !== 'string' || s.length > 300) throw new ApiError('overrides must be short strings (file#path=value)');
    parseOverrideChecked(s);
    return s;
  });
  if (sets.length > 40) throw new ApiError('at most 40 overrides');
  const plan: Pick<RunPlan, 'sets' | 'force' | 'noCache'> & Partial<RunPlan> = {
    sets,
    force: r.force === true,
    noCache: r.noCache === true,
    ...(r.runs !== undefined ? { runs: intOf(r.runs, 'runs', 1, meta.limits.maxRuns) } : {}),
    ...(r.seed !== undefined ? { seed: intOf(r.seed, 'seed', 0, 1_000_000) } : {}),
    ...(r.name !== undefined ? { name: idOf(r.name, 'name') } : {}),
  };
  if (r.preset !== undefined) {
    const p = meta.presets.find((x) => x.id === r.preset);
    if (!p) throw new ApiError(`unknown preset "${String(r.preset)}"`);
    if (p.needsNode) {
      const n = meta.nodes.find((x) => x.id === r.node);
      if (!n) throw new ApiError(`preset ${p.id} needs a mission (node)`);
      plan.node = n.id;
    }
    return { ...plan, title: p.title.includes('$node') ? p.title.replaceAll('$node', plan.node ?? '') : `${p.title}${plan.node ? ` (${plan.node})` : ''}`, preset: p.id } as RunPlan;
  }
  const doc = sanitizeInput(r.input, meta);
  return { ...plan, title: doc.title, doc } as RunPlan;
}

/** The arguments after the CLI entry for a planned run (`specFile` = where the plugin wrote `plan.doc`). Nothing here is shell text. */
export function runArgs(plan: RunPlan, specFile?: string): string[] {
  const args = ['run', plan.preset ?? specFile ?? ''];
  if (!args[1]) throw new Error('runArgs needs a spec file for a custom run');
  if (plan.node) args.push('--node', plan.node);
  if (plan.runs !== undefined) args.push('--runs', String(plan.runs));
  if (plan.seed !== undefined) args.push('--seed', String(plan.seed));
  if (plan.name) args.push('--name', plan.name);
  for (const s of plan.sets) args.push('--set', s);
  if (plan.force) args.push('--force');
  if (plan.noCache) args.push('--no-cache');
  args.push('--progress');
  return args;
}

// ---------------------------------------------------------------------------------------------------------------------------------
// Jobs
// ---------------------------------------------------------------------------------------------------------------------------------

/** A started child process, as the queue sees it. */
export interface Process {
  kill(): void;
}

export interface Launch {
  args: string[];
  onLine: (line: string, stream: 'stdout' | 'stderr') => void;
  onExit: (code: number | null) => void;
}

interface Entry {
  info: JobInfo;
  launch: { args: string[] };
  proc?: Process;
  /** last stderr lines, the failure text when the CLI printed no `error` line */
  stderr: string[];
  listeners: Set<(j: JobInfo) => void>;
  waiters: Array<(j: JobInfo) => void>;
  /** the stdout of a non-progress job */
  stdout: string[];
  cancelled?: boolean;
}

export interface QueueOptions {
  /** how many jobs run at once */
  limit: number;
  start: (launch: Launch) => Process;
  now?: () => Date;
  /** finished jobs kept for GET jobs */
  keep?: number;
  /** id prefix (default `j`): two queues in one server need different ones, or their ids collide */
  prefix?: string;
}

/**
 * Jobs in order, `limit` at a time. A job is `queued` until a slot is free, `running` while its process lives, then `done` (exit 0),
 * `failed` (anything else, with the CLI's error text) or `cancelled`. Progress lines of `--progress` runs update `progress`.
 */
export class JobQueue {
  private jobs = new Map<string, Entry>();
  private counter = 0;

  constructor(private readonly opts: QueueOptions) {}

  private stamp(): string {
    return (this.opts.now?.() ?? new Date()).toISOString();
  }

  enqueue(kind: JobKind, title: string, args: string[]): JobInfo {
    const id = `${this.opts.prefix ?? 'j'}${++this.counter}`;
    const entry: Entry = { info: { id, kind, title, state: 'queued', createdAt: this.stamp() }, launch: { args }, stderr: [], stdout: [], listeners: new Set(), waiters: [] };
    this.jobs.set(id, entry);
    this.pump();
    this.trim();
    return this.get(id)!;
  }

  get(id: string): JobInfo | undefined {
    this.positions();
    const e = this.jobs.get(id);
    return e ? { ...e.info } : undefined;
  }

  /** Newest first. */
  list(): JobInfo[] {
    this.positions();
    return [...this.jobs.values()].map((e) => ({ ...e.info })).reverse();
  }

  /** The stdout lines of a finished job that is no progress run (`record`, `enemy`, `meta`, `why`). */
  output(id: string): string[] {
    return this.jobs.get(id)?.stdout ?? [];
  }

  /** Calls `fn` with every change of the job; returns the unsubscribe function. */
  subscribe(id: string, fn: (j: JobInfo) => void): () => void {
    const e = this.jobs.get(id);
    if (!e) return () => undefined;
    e.listeners.add(fn);
    return () => e.listeners.delete(fn);
  }

  /** Resolves when the job has ended (at once when it has). */
  wait(id: string): Promise<JobInfo> {
    const e = this.jobs.get(id);
    if (!e) return Promise.reject(new ApiError(`no job ${id}`, 404));
    if (isFinished(e.info.state)) return Promise.resolve({ ...e.info });
    return new Promise((resolve) => e.waiters.push(resolve));
  }

  cancel(id: string): JobInfo {
    const e = this.jobs.get(id);
    if (!e) throw new ApiError(`no job ${id}`, 404);
    if (isFinished(e.info.state)) return { ...e.info };
    e.cancelled = true;
    if (e.info.state === 'queued') this.finish(e, 'cancelled');
    else e.proc?.kill();
    return this.get(id)!;
  }

  /** Kills what runs and drops what waits (server shutdown). */
  shutdown(): void {
    for (const e of this.jobs.values()) if (!isFinished(e.info.state)) this.cancel(e.info.id);
  }

  private running(): number {
    return [...this.jobs.values()].filter((e) => e.info.state === 'running').length;
  }

  private positions(): void {
    let n = 0;
    for (const e of this.jobs.values()) {
      if (e.info.state === 'queued') e.info.position = ++n;
      else delete e.info.position;
    }
  }

  private pump(): void {
    for (const e of this.jobs.values()) {
      if (this.running() >= this.opts.limit) return;
      if (e.info.state !== 'queued') continue;
      e.info.state = 'running';
      e.info.startedAt = this.stamp();
      this.emit(e);
      try {
        e.proc = this.opts.start({
          args: e.launch.args,
          onLine: (line, stream) => this.line(e, line, stream),
          onExit: (code) => this.exited(e, code),
        });
      } catch (err) {
        e.info.error = err instanceof Error ? err.message : String(err);
        this.finish(e, 'failed');
      }
    }
  }

  private line(e: Entry, line: string, stream: 'stdout' | 'stderr'): void {
    if (!line.trim()) return;
    if (stream === 'stderr') {
      e.stderr.push(line.replace(/\r/g, '').trim());
      if (e.stderr.length > 12) e.stderr.shift();
      return;
    }
    if (e.info.kind === 'run') {
      let p: ProgressLine | undefined;
      try {
        p = JSON.parse(line) as ProgressLine;
      } catch {
        return;
      }
      if (p.type === 'progress') e.info.progress = p;
      else if (p.type === 'result') e.info.experimentId = p.id;
      else if (p.type === 'error') e.info.error = p.message;
      this.emit(e);
    } else e.stdout.push(line);
  }

  private exited(e: Entry, code: number | null): void {
    if (isFinished(e.info.state)) return;
    if (e.cancelled) return this.finish(e, 'cancelled');
    if (code === 0) return this.finish(e, 'done');
    e.info.error ??= e.stderr.filter((l) => !/^recorded \d+\/\d+/.test(l)).slice(-3).join(' ') || `the process ended with code ${code ?? 'null'}`;
    this.finish(e, 'failed');
  }

  private finish(e: Entry, state: 'done' | 'failed' | 'cancelled'): void {
    e.info.state = state;
    e.info.finishedAt = this.stamp();
    delete e.info.position;
    this.emit(e);
    for (const w of e.waiters.splice(0)) w({ ...e.info });
    this.pump();
  }

  private emit(e: Entry): void {
    this.positions();
    for (const l of e.listeners) l({ ...e.info });
  }

  private trim(): void {
    const keep = this.opts.keep ?? 30;
    const done = [...this.jobs.values()].filter((e) => isFinished(e.info.state));
    for (const e of done.slice(0, Math.max(0, done.length - keep))) this.jobs.delete(e.info.id);
  }
}
