/**
 * pnpm ai:golden [--set live|frozen|all] [--write [--force-new-fixture]] [--time] [--workers n]
 * Checks the simulated player against the golden fixtures (tests/fixtures/ai-golden/): every case must give the same command log
 * and final state as when the fixture was written. Two sets (see tests/fixtures/aiGolden.ts):
 *   live    real act-1 maps and campaign snapshots (golden.json); a TRANSITION CHECK run by hand by the gates of the AI realism work.
 *           It also changes when act-1 maps, movement rules or balance values change. After such a content change, rewrite it
 *           (--write --force-new-fixture) only from a commit whose AI code is proven unchanged; never to make an AI change pass.
 *   frozen  frozen map copies and scenario files (frozen.json); the part `pnpm test` plays (tests/unit/ai-golden.test.ts).
 * `--only unit` is a shortcut for `--set frozen`. `--write` creates a fixture and refuses to overwrite an existing one without
 * `--force-new-fixture`. `--time` prints the time per profile. Exit code 1 on any difference.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { dirname } from 'node:path';
import { Worker } from 'node:worker_threads';
import { loadContentFromDisk, parsedContent } from '../src/content/node';
import { CASES_OF, FIXTURE_FILES, GOLDEN_VERSION, type GoldenCase, type GoldenEntry, type GoldenFile, type GoldenSet } from '../tests/fixtures/aiGolden';

const args = process.argv.slice(2);
const flag = (n: string) => args.includes(`--${n}`);
const opt = (n: string) => (args.includes(`--${n}`) ? args[args.indexOf(`--${n}`) + 1] : undefined);

const setArg = opt('only') === 'unit' ? 'frozen' : (opt('set') ?? 'all');
if (!['live', 'frozen', 'all'].includes(setArg)) {
  console.error('--set must be live, frozen or all');
  process.exit(1);
}
const sets: GoldenSet[] = setArg === 'all' ? ['live', 'frozen'] : [setArg as GoldenSet];
const jobs = sets.flatMap((set) => CASES_OF[set].map((c, index) => ({ set, index, c })));
const workers = Math.max(1, Math.min(Number(opt('workers') ?? availableParallelism() - 1), jobs.length));
loadContentFromDisk(); // fail early on broken content, primes the parsed cache for the workers

const key = (set: GoldenSet, c: GoldenCase) => `${set}:${c.id}`;

async function play(): Promise<{ entries: Map<string, GoldenEntry>; ms: Map<string, number> }> {
  const entries = new Map<string, GoldenEntry>();
  const ms = new Map<string, number>();
  const parsed = parsedContent();
  let next = 0;
  await Promise.all(
    Array.from({ length: workers }, async () => {
      const w = new Worker(new URL('./aiGoldenWorker.ts', import.meta.url), { workerData: { parsed } });
      try {
        await new Promise<void>((resolve, reject) => {
          const take = () => {
            if (next >= jobs.length) return resolve();
            const j = jobs[next++]!;
            w.postMessage({ set: j.set, index: j.index });
          };
          w.on('message', (m: { set: GoldenSet; index: number; entry: GoldenEntry; ms: number }) => {
            const k = key(m.set, CASES_OF[m.set][m.index]!);
            entries.set(k, m.entry);
            ms.set(k, m.ms);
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
  for (const set of sets) {
    const file = FIXTURE_FILES[set];
    if (existsSync(file) && !flag('force-new-fixture')) {
      console.error(`${file} exists; a golden fixture is never regenerated to make a check pass (--force-new-fixture only for a product-approved change or a content change on proven-unchanged AI code).`);
      process.exitCode = 1;
      continue;
    }
    const out: GoldenFile = { version: GOLDEN_VERSION, cases: Object.fromEntries(CASES_OF[set].map((c) => [c.id, entries.get(key(set, c))!])) };
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, `${JSON.stringify(out, null, 1)}\n`);
    console.log(`wrote ${CASES_OF[set].length} ${set} cases to ${file}`);
  }
  console.log(`${seconds} s with ${workers} workers`);
} else {
  const bad: string[] = [];
  let total = 0;
  for (const set of sets) {
    const fixture = JSON.parse(readFileSync(FIXTURE_FILES[set], 'utf8')) as GoldenFile;
    for (const c of CASES_OF[set]) {
      total++;
      const want = fixture.cases[c.id];
      const got = entries.get(key(set, c))!;
      if (!want) bad.push(`${set}/${c.id}: not in the fixture`);
      else if (want.log !== got.log || want.state !== got.state)
        bad.push(`${set}/${c.id}: ${want.log !== got.log ? 'command log' : 'final state'} differs (fixture ${want.outcome} turn ${want.turn} ${want.commands} commands, now ${got.outcome} turn ${got.turn} ${got.commands} commands)`);
    }
    for (const id of Object.keys(fixture.cases).filter((id) => !CASES_OF[set].some((c) => c.id === id))) bad.push(`${set}/${id}: in the fixture, not in the case list`);
  }
  console.log(`${total} cases (${sets.join(' + ')}), ${bad.length ? `${bad.length} DIFFER` : 'all identical'}, ${seconds} s with ${workers} workers`);
  for (const b of bad) console.log(`  ${b}`);
  if (bad.length) process.exitCode = 1;
}

if (flag('time')) {
  const per = new Map<string, { n: number; ms: number }>();
  for (const j of jobs) {
    const k = j.c.kind === 'battle' ? j.c.profile + (j.c.style ? '+off' : '') : `campaign:${j.c.profile}`;
    const p = per.get(k) ?? { n: 0, ms: 0 };
    per.set(k, { n: p.n + 1, ms: p.ms + (ms.get(key(j.set, j.c)) ?? 0) });
  }
  console.log('time per case, by profile (ms, mean over cases; workers run in parallel so absolute numbers vary with load):');
  for (const [k, p] of per) console.log(`  ${k.padEnd(18)} ${String(p.n).padStart(3)} cases  ${(p.ms / p.n).toFixed(0)} ms`);
}
