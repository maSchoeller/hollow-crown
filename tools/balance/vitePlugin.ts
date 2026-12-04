/**
 * Balancing lab dev API: a Vite plugin that exists only while the dev server runs (`apply: 'serve'`; a build never contains it, nor the
 * page lab.html it serves). Answers `/__lab/api/*` (the wire format is documented in src/lab/balanceApi.ts) and runs `pnpm balance`
 * as a child process WITHOUT a shell: `node --import tsx tools/balance/cli.ts <args>`, args as an array, nothing of a request is ever
 * text in a command line (tools/balance/api.ts validates). Runs go through a queue, one at a time; the short commands (record, why,
 * enemy, meta) have a lane of their own so that a protocol can be read while a long experiment runs. The plugin only reads `.sim/lab/`
 * and writes the spec files of custom runs to `.sim/lab/specs/`; it never touches content files.
 */
import { spawn } from 'node:child_process';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Plugin } from 'vite';
import { API_BASE, type ContentView, type EnemyResponse, type ExperimentListEntry, type JobInfo, type LabMeta, type WhyResponse } from '../../src/lab/balanceApi';
import type { BattleRecord, ExperimentResult } from '../../src/lab/balanceTypes';
import { ApiError, idOf, intOf, isId, isLocalHost, isLoopbackAddress, isSameOrigin, JobQueue, planRun, runArgs, type Launch } from './api';
import { readBalanceView, readMapView } from './ui/contentView';
import { contentHash, engineHash, recorderHash, resetHashMemo } from './store';

const LIMITS = { maxRuns: 500, maxCells: 400, maxBattles: 60_000 };
const BODY_LIMIT = 256 * 1024;

type Json = Record<string, unknown> | unknown[];

function send(res: ServerResponse, status: number, body: unknown): void {
  res.statusCode = status;
  res.setHeader('content-type', 'application/json; charset=utf-8');
  res.setHeader('cache-control', 'no-store');
  res.end(JSON.stringify(body));
}

function readBody(req: IncomingMessage): Promise<unknown> {
  return new Promise((resolve, reject) => {
    if (!/^application\/json\b/i.test(req.headers['content-type'] ?? '')) return reject(new ApiError('content-type must be application/json', 415));
    const chunks: Buffer[] = [];
    let size = 0;
    req.on('data', (c: Buffer) => {
      size += c.length;
      if (size > BODY_LIMIT) {
        reject(new ApiError('request body too large', 413));
        req.destroy();
      } else chunks.push(c);
    });
    req.on('end', () => {
      try {
        resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {});
      } catch {
        reject(new ApiError('body is not valid JSON'));
      }
    });
    req.on('error', reject);
  });
}

export function labPlugin(): Plugin {
  return {
    name: 'hc-balance-lab-api',
    apply: 'serve',
    configureServer(server) {
      const root = server.config.root;
      const lab = join(root, '.sim', 'lab');
      const cli = join(root, 'tools', 'balance', 'cli.ts');

      // ---- child processes -------------------------------------------------------------------------------------------------
      const start = (l: Launch) => {
        const child = spawn(process.execPath, ['--import', 'tsx', cli, ...l.args], { cwd: root, shell: false, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
        const pipe = (stream: NodeJS.ReadableStream, name: 'stdout' | 'stderr') => {
          let rest = '';
          stream.setEncoding('utf8');
          stream.on('data', (t: string) => {
            const parts = (rest + t).split('\n');
            rest = parts.pop() ?? '';
            for (const p of parts) l.onLine(p, name);
          });
          stream.on('end', () => rest && l.onLine(rest, name));
        };
        pipe(child.stdout, 'stdout');
        pipe(child.stderr, 'stderr');
        child.on('error', (e) => {
          l.onLine(e.message, 'stderr');
          l.onExit(1);
        });
        child.on('close', (code) => l.onExit(code));
        return { kill: () => void child.kill() };
      };
      const runs = new JobQueue({ limit: 1, start, prefix: 'r' });
      const quick = new JobQueue({ limit: 1, start, keep: 10, prefix: 'q' });
      server.httpServer?.once('close', () => {
        runs.shutdown();
        quick.shutdown();
      });

      /** Runs a short CLI command and returns its stdout lines; a failure is an ApiError with the CLI's message. */
      const exec = async (kind: 'record' | 'why' | 'enemy' | 'meta', title: string, args: string[]): Promise<string[]> => {
        const job = quick.enqueue(kind, title, args);
        const done = await quick.wait(job.id);
        if (done.state !== 'done') throw new ApiError(done.error ?? `${kind} failed`, 409);
        return quick.output(job.id);
      };

      // ---- content meta (cached until a hash changes) ---------------------------------------------------------------------
      let metaMemo: { key: string; at: number; meta: LabMeta } | undefined;
      const hashes = () => {
        resetHashMemo();
        return { content: contentHash(root), engine: engineHash(root) };
      };
      const getMeta = async (): Promise<LabMeta> => {
        if (metaMemo && Date.now() - metaMemo.at < 3000) return metaMemo.meta;
        const h = hashes();
        const key = `${h.content}|${h.engine}`;
        if (metaMemo?.key === key) {
          metaMemo.at = Date.now();
          return { ...metaMemo.meta, hashes: h };
        }
        const lines = await exec('meta', 'Inhalt lesen', ['meta']);
        const meta: LabMeta = { ...(JSON.parse(lines.join('')) as Omit<LabMeta, 'hashes' | 'limits'>), hashes: h, limits: LIMITS };
        metaMemo = { key, at: Date.now(), meta };
        return meta;
      };

      // ---- stored files -----------------------------------------------------------------------------------------------------
      const experimentsDir = join(lab, 'experiments');
      const experimentFile = (id: string) => join(experimentsDir, `${id}.json`);
      const listMemo = new Map<string, { mtime: number; entry: ExperimentListEntry }>();
      const listExperiments = (): ExperimentListEntry[] => {
        if (!existsSync(experimentsDir)) return [];
        const out: ExperimentListEntry[] = [];
        for (const f of readdirSync(experimentsDir)) {
          if (!f.endsWith('.json') || f === 'index.json') continue;
          const file = join(experimentsDir, f);
          const mtime = statSync(file).mtimeMs;
          let hit = listMemo.get(file);
          if (!hit || hit.mtime !== mtime) {
            try {
              const r = JSON.parse(readFileSync(file, 'utf8')) as ExperimentResult;
              if (!r.spec?.id) continue;
              hit = {
                mtime,
                entry: { id: r.spec.id, title: r.spec.title, cells: r.cells.length, runs: r.spec.runs, startedAt: r.startedAt, finishedAt: r.finishedAt, file: `.sim/lab/experiments/${f}`, contentHash: r.contentHash, engineHash: r.engineHash },
              };
              listMemo.set(file, hit);
            } catch {
              continue;
            }
          }
          out.push(hit.entry);
        }
        return out.sort((a, b) => (a.finishedAt < b.finishedAt ? 1 : -1));
      };
      const readExperiment = (id: string): ExperimentResult => {
        const file = experimentFile(id);
        if (!existsSync(file)) throw new ApiError(`no experiment "${id}"`, 404);
        return JSON.parse(readFileSync(file, 'utf8')) as ExperimentResult;
      };
      /** The cell of an experiment by cache key or index, with its index (for the CLI's --cell). */
      const pickCell = (r: ExperimentResult, token: unknown): { index: number; key: string } => {
        const index = typeof token === 'number' || (typeof token === 'string' && /^\d+$/.test(token)) ? Number(token) : r.cells.findIndex((c) => c.key === token);
        const cell = r.cells[index];
        if (!cell) throw new ApiError('no such cell in the experiment', 404);
        return { index, key: cell.key };
      };

      // ---- routes ---------------------------------------------------------------------------------------------------------
      const handle = async (req: IncomingMessage, res: ServerResponse, path: string, query: URLSearchParams): Promise<void> => {
        const method = req.method ?? 'GET';
        const seg = path.split('/').filter(Boolean);
        const route = `${method} ${seg[0] ?? ''}`;

        if (route === 'GET meta') return send(res, 200, await getMeta());
        if (route === 'GET experiments' && seg.length === 1) return send(res, 200, listExperiments());
        if (route === 'GET experiments' && seg.length === 2) {
          const file = experimentFile(idOf(seg[1], 'experiment'));
          if (!existsSync(file)) throw new ApiError('no such experiment', 404);
          res.setHeader('content-type', 'application/json; charset=utf-8');
          res.setHeader('cache-control', 'no-store');
          return void res.end(readFileSync(file));
        }
        if (route === 'POST run') {
          const meta = await getMeta();
          const plan = planRun(await readBody(req), meta);
          let specFile: string | undefined;
          if (plan.doc) {
            mkdirSync(join(lab, 'specs'), { recursive: true });
            specFile = join(lab, 'specs', `${Date.now()}-${plan.doc.id}.json`);
            writeFileSync(specFile, JSON.stringify(plan.doc, null, 2));
          }
          return send(res, 202, runs.enqueue('run', plan.title, runArgs(plan, specFile)));
        }
        if (route === 'GET jobs' && seg.length === 1) return send(res, 200, [...runs.list(), ...quick.list()].sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1)).slice(0, 20) as JobInfo[]);
        if (seg[0] === 'jobs' && seg.length >= 2) {
          const id = idOf(seg[1], 'job');
          const q = runs.get(id) ? runs : quick;
          const job = q.get(id);
          if (!job) throw new ApiError('no such job', 404);
          if (method === 'GET' && seg.length === 2) return send(res, 200, job);
          if (method === 'POST' && seg[2] === 'cancel') return send(res, 200, q.cancel(id));
          if (method === 'GET' && seg[2] === 'events') {
            res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store', connection: 'keep-alive' });
            const push = (j: JobInfo) => res.write(`data: ${JSON.stringify(j)}\n\n`);
            push(job);
            if (job.state === 'done' || job.state === 'failed' || job.state === 'cancelled') return void res.end();
            const off = q.subscribe(id, (j) => {
              push(j);
              if (j.state === 'done' || j.state === 'failed' || j.state === 'cancelled') {
                off();
                res.end();
              }
            });
            req.on('close', off);
            return;
          }
        }
        if (route === 'POST record') {
          const body = (await readBody(req)) as { experiment?: unknown; cell?: unknown; seed?: unknown };
          const exp = idOf(body.experiment, 'experiment');
          const result = readExperiment(exp);
          const { index, key } = pickCell(result, body.cell);
          const seed = intOf(body.seed, 'seed', 0, 1_000_000);
          if (!result.cells[index]!.runs.some((r) => r.seed === seed && r.outcome !== 'notArrived')) throw new ApiError('this run has no battle (seed unknown or never arrived)', 404);
          const file = join(lab, 'records', `${key}-${seed}.json`);
          resetHashMemo();
          if (existsSync(file)) {
            const stored = JSON.parse(readFileSync(file, 'utf8')) as BattleRecord;
            if (stored.contentHash === contentHash(root) && stored.engineHash === engineHash(root) && stored.recorderHash === recorderHash(root)) return send(res, 200, stored as unknown as Json);
          }
          await exec('record', `Protokoll ${exp} #${index} Seed ${seed}`, ['record', exp, '--cell', String(index), '--seed', String(seed), '--json']);
          return send(res, 200, JSON.parse(readFileSync(file, 'utf8')) as Json);
        }
        if (route === 'GET why') {
          const exp = idOf(query.get('experiment'), 'experiment');
          const { index } = pickCell(readExperiment(exp), query.get('cell'));
          const limit = intOf(query.has('limit') ? Number(query.get('limit')) : undefined, 'limit', 1, 60, 20);
          const lines = await exec('why', `Warum verloren? ${exp} #${index}`, ['why', exp, '--cell', String(index), '--limit', String(limit), '--json']);
          return send(res, 200, JSON.parse(lines.join('')) as WhyResponse as unknown as Json);
        }
        if (route === 'GET content') {
          const nodeId = query.get('node');
          const meta = await getMeta();
          const n = nodeId ? meta.nodes.find((x) => x.id === nodeId) : undefined;
          if (nodeId && !n) throw new ApiError('unknown mission', 404);
          const map = n ? readMapView(root, n.id, n.map) : undefined;
          return send(res, 200, { balance: readBalanceView(root), ...(map ? { map } : {}) } satisfies ContentView as unknown as Json);
        }
        if (route === 'GET enemy') {
          const node = query.get('node');
          if (!isId(node) || !(await getMeta()).nodes.some((n) => n.id === node)) throw new ApiError('unknown mission', 404);
          const lines = await exec('enemy', `Gegner ${node}`, ['enemy', node, '--json']);
          return send(res, 200, JSON.parse(lines.join('')) as EnemyResponse as unknown as Json);
        }
        throw new ApiError(`no route ${method} /${seg.join('/')}`, 404);
      };

      server.middlewares.use(API_BASE, (req, res) => {
        const host = req.headers.host;
        if (!isLoopbackAddress(req.socket.remoteAddress) || !isLocalHost(host) || !isSameOrigin(req.headers.origin, host)) return send(res, 403, { error: 'the lab API answers on the local dev server only' });
        const url = new URL(req.url ?? '/', 'http://localhost');
        handle(req, res, url.pathname, url.searchParams).catch((e: unknown) => {
          if (res.headersSent) return void res.end();
          if (e instanceof ApiError) return send(res, e.status, { error: e.message });
          send(res, e instanceof Error && /spec|override|unknown|needs/i.test(e.message) ? 400 : 500, { error: e instanceof Error ? e.message : String(e) });
        });
      });
    },
  };
}
