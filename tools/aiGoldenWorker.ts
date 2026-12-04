/** Worker thread of `pnpm ai:golden`: loads the content once, then plays the cases it is sent. */
import { parentPort, workerData } from 'node:worker_threads';
import { loadContentFromDisk, primeParsedContent, type ParsedContent } from '../src/content/node';
import { GOLDEN_CASES, runCase } from '../tests/fixtures/aiGolden';

primeParsedContent((workerData as { parsed: ParsedContent }).parsed);
const { data } = loadContentFromDisk();
parentPort!.on('message', ({ index }: { index: number }) => {
  const t0 = performance.now();
  const entry = runCase(data, GOLDEN_CASES[index]!);
  parentPort!.postMessage({ index, entry, ms: performance.now() - t0 });
});
