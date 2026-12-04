/**
 * pnpm ai:golden [--write [--force-new-fixture]] [--only unit] [--time] [--workers n]
 * Checks the simulated player against the golden fixture (tests/fixtures/ai-golden/golden.json): every case must give the same
 * command log and final state as when the fixture was written. `--write` creates the fixture and refuses to overwrite an existing
 * one without `--force-new-fixture` (only a documented, product-approved behaviour change may do that). `--time` prints the time
 * per profile. Exit code 1 on any difference.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { dirname } from 'node:path';
import { Worker } from 'node:worker_threads';
import { loadContentFromDisk, parsedContent } from '../src/content/node';
import { GOLDEN_CASES, GOLDEN_VERSION, UNIT_CASES, type GoldenEntry, type GoldenFile } from '../tests/fixtures/aiGolden';

const FILE = 'tests/fixtures/ai-golden/golden.json';
const args = process.argv.slice(2);
const flag = (n: string) => args.includes(`--${n}`);
const opt = (n: string) => (args.includes(`--${n}`) ? args[args.indexOf(`--${n}`) + 1] : undefined);

const cases = opt('only') === 'unit' ? UNIT_CASES : GOLDEN_CASES;
const workers = Math.max(1, Math.min(Number(opt('workers') ?? availableParallelism() - 1), cases.length));
loadContentFromDisk(); // fail early on broken content, primes the parsed cache for the workers

async function play(): Promise<{ entries: Map<string, GoldenEntry>; ms: Map<string, number> }> {
  const entries = new Map<string, GoldenEntry>();
  const ms = new Map<string, number>();
  const parsed = parsedContent();
  const order = cases.map((c) => GOLDEN_CASES.indexOf(c));
  let next = 0;
  await Promise.all(
    Array.from({ length: workers }, async () => {
      const w = new Worker(new URL('./aiGoldenWorker.ts', import.meta.url), { workerData: { parsed } });
      try {
        await new Promise<void>((resolve, reject) => {
          const take = () => (next >= order.length ? resolve() : w.postMessage({ index: order[next++] }));
          w.on('message', (m: { index: number; entry: GoldenEntry; ms: number }) => {
            const c = GOLDEN_CASES[m.index]!;
            entries.set(c.id, m.entry);
            ms.set(c.id, m.ms);
            take();
          });
          w.on('error', reject);
          take();
        });
      } finally {
        await w.terminate();
      }
    }),
  );
  return { entries, ms };
}

const t0 = performance.now();
const { entries, ms } = await play();
const seconds = ((performance.now() - t0) / 1000).toFixed(1);

if (flag('write')) {
  if (existsSync(FILE) && !flag('force-new-fixture')) {
    console.error(`${FILE} exists; the golden fixture is never regenerated to make a check pass (--force-new-fixture only for a product-approved change).`);
    process.exit(1);
  }
  if (cases !== GOLDEN_CASES) {
    console.error('--write needs the full case list (no --only).');
    process.exit(1);
  }
  const file: GoldenFile = { version: GOLDEN_VERSION, cases: Object.fromEntries(cases.map((c) => [c.id, entries.get(c.id)!])) };
  mkdirSync(dirname(FILE), { recursive: true });
  writeFileSync(FILE, `${JSON.stringify(file, null, 1)}\n`);
  console.log(`wrote ${cases.length} cases to ${FILE} in ${seconds} s with ${workers} workers`);
} else {
  const fixture = JSON.parse(readFileSync(FILE, 'utf8')) as GoldenFile;
  const bad: string[] = [];
  for (const c of cases) {
    const want = fixture.cases[c.id];
    const got = entries.get(c.id)!;
    if (!want) bad.push(`${c.id}: not in the fixture`);
    else if (want.log !== got.log || want.state !== got.state)
      bad.push(`${c.id}: ${want.log !== got.log ? 'command log' : 'final state'} differs (fixture ${want.outcome} turn ${want.turn} ${want.commands} commands, now ${got.outcome} turn ${got.turn} ${got.commands} commands)`);
  }
  const extra = Object.keys(fixture.cases).filter((id) => !GOLDEN_CASES.some((c) => c.id === id));
  if (cases === GOLDEN_CASES) for (const id of extra) bad.push(`${id}: in the fixture, not in the case list`);
  console.log(`${cases.length} cases, ${bad.length ? `${bad.length} DIFFER` : 'all identical'}, ${seconds} s with ${workers} workers`);
  for (const b of bad) console.log(`  ${b}`);
  if (bad.length) process.exitCode = 1;
}

if (flag('time')) {
  const per = new Map<string, { n: number; ms: number }>();
  for (const c of cases) {
    const key = c.kind === 'battle' ? c.profile + (c.style ? '+off' : '') : `campaign:${c.profile}`;
    const p = per.get(key) ?? { n: 0, ms: 0 };
    per.set(key, { n: p.n + 1, ms: p.ms + (ms.get(c.id) ?? 0) });
  }
  console.log('time per case, by profile (ms, mean over cases; workers run in parallel so absolute numbers vary with load):');
  for (const [k, p] of per) console.log(`  ${k.padEnd(18)} ${String(p.n).padStart(3)} cases  ${(p.ms / p.n).toFixed(0)} ms`);
}
