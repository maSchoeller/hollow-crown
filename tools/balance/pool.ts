/**
 * Balancing lab: executes tasks, on worker threads or (workers = 1) in this process. Unlike `tools/simPool.ts` (one job per call, the
 * workers load their content once) the workers here live for a whole experiment and take tasks of any cell: they build the content
 * of each override set the first time a task needs it. Every task depends only on its own JSON, so the results do not depend on which
 * worker ran what.
 */
import { Worker } from 'node:worker_threads';
import { parsedContent } from '../../src/content/node';
import { ContentCache, executeTask, type EnemyTaskResult, type RunTaskResult, type SnapshotTaskResult, type Task } from './exec';

type Result<T extends Task> = T extends { kind: 'snapshot' } ? SnapshotTaskResult : T extends { kind: 'enemy' } ? EnemyTaskResult : RunTaskResult;

interface Pending {
  id: number;
  task: Task;
  resolve: (r: never) => void;
  reject: (e: Error) => void;
}

export class LabPool {
  private workers: Array<{ w: Worker; busy: Pending | null }> = [];
  private queue: Pending[] = [];
  private nextId = 0;
  private local?: ContentCache;

  /** `workers` ≤ 1 runs in this process, in submit order. */
  constructor(workers: number) {
    if (workers <= 1) {
      this.local = new ContentCache();
      return;
    }
    const parsed = parsedContent();
    for (let i = 0; i < workers; i++) {
      const w = new Worker(new URL('./worker.ts', import.meta.url), { workerData: { parsed } });
      const slot = { w, busy: null as Pending | null };
      w.on('message', (m: { id: number; result?: unknown; error?: string }) => {
        const p = slot.busy!;
        slot.busy = null;
        if (m.error !== undefined) p.reject(new Error(m.error));
        else p.resolve(m.result as never);
        this.pump();
      });
      w.on('error', (e) => {
        const p = slot.busy;
        slot.busy = null;
        p?.reject(e instanceof Error ? e : new Error(String(e)));
      });
      this.workers.push(slot);
    }
  }

  private pump(): void {
    for (const slot of this.workers) {
      if (slot.busy || !this.queue.length) continue;
      slot.busy = this.queue.shift()!;
      slot.w.postMessage({ id: slot.busy.id, task: slot.busy.task });
    }
  }

  submit<T extends Task>(task: T): Promise<Result<T>> {
    if (this.local) {
      const cache = this.local;
      return new Promise((resolve, reject) => {
        // queued behind the caller's await so progress and cache writes interleave like with workers
        setImmediate(() => {
          try {
            resolve(executeTask(cache, task) as Result<T>);
          } catch (e) {
            reject(e instanceof Error ? e : new Error(String(e)));
          }
        });
      });
    }
    return new Promise((resolve, reject) => {
      this.queue.push({ id: this.nextId++, task, resolve: resolve as (r: never) => void, reject });
      this.pump();
    });
  }

  async close(): Promise<void> {
    await Promise.all(this.workers.map((s) => s.w.terminate()));
  }
}
