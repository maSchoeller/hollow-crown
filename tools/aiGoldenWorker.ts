/** Worker thread of `pnpm ai:golden`: loads the content once, then plays the cases it is sent. */
import { parentPort, workerData } from 'node:worker_threads';
import { loadContentFromDisk, primeParsedContent, type ParsedContent } from '../src/content/node';
import { CASES_OF, runCase, type GoldenSet } from '../tests/fixtures/aiGolden';

primeParsedContent((workerData as { parsed: ParsedContent }).parsed);
const { data } = loadContentFromDisk();
parentPort!.on('message', ({ set, index }: { set: GoldenSet; index: number }) => {
  const t0 = performance.now();
  const entry = runCase(data, CASES_OF[set][index]!);
  parentPort!.postMessage({ set, index, entry, ms: performance.now() - t0 });
});
