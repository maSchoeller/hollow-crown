/** Worker thread of the balancing lab (tools/balance/pool.ts): executes tasks one at a time and keeps the content of each override set. */
import { parentPort, workerData } from 'node:worker_threads';
import { primeParsedContent, type ParsedContent } from '../../src/content/node';
import { ContentCache, executeTask, type Task } from './exec';

primeParsedContent((workerData as { parsed: ParsedContent }).parsed);
const cache = new ContentCache();
parentPort!.on('message', ({ id, task }: { id: number; task: Task }) => {
  try {
    parentPort!.postMessage({ id, result: executeTask(cache, task) });
  } catch (e) {
    parentPort!.postMessage({ id, error: e instanceof Error ? e.message : String(e) });
  }
});
