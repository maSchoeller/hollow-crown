import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { loadContentFromDisk } from '../../src/content/node';
import type { GameData } from '../../src/core';
import { GOLDEN_CASES, GOLDEN_VERSION, UNIT_CASES, runCase, type GoldenFile } from '../fixtures/aiGolden';

// The simulated player is pinned by a fixture written from the code before the AI realism work (tools/aiGolden.ts, `pnpm ai:golden`
// checks all cases). Never regenerate the fixture to make this pass: a difference means the change altered the old behaviour.
const fixture = JSON.parse(readFileSync('tests/fixtures/ai-golden/golden.json', 'utf8')) as GoldenFile;
let data: GameData;

beforeAll(() => {
  data = loadContentFromDisk().data;
});

describe('golden fixture of the simulated player', () => {
  it('lists exactly the cases of the case module', () => {
    expect(fixture.version).toBe(GOLDEN_VERSION);
    expect(Object.keys(fixture.cases).sort()).toEqual(GOLDEN_CASES.map((c) => c.id).sort());
    expect(UNIT_CASES).toHaveLength(6);
  });

  for (const c of UNIT_CASES)
    // whole battle, about 2.5 s alone; coverage and CI load
    it(`${c.id} reproduces the pinned command log and final state`, { timeout: 40_000 }, () => {
      const want = fixture.cases[c.id]!;
      const got = runCase(data, c);
      expect({ log: got.log, state: got.state, outcome: got.outcome, turn: got.turn }).toEqual({ log: want.log, state: want.state, outcome: want.outcome, turn: want.turn });
    });

  // whole battle with a trace sink, about 2.5 s alone; coverage and CI load
  it('explaining a battle does not change it', { timeout: 40_000 }, () => {
    const c = UNIT_CASES[0]!;
    let steps = 0;
    const got = runCase(data, c, { onStep: () => void steps++ });
    expect(steps).toBeGreaterThan(0);
    expect(got.log).toBe(fixture.cases[c.id]!.log);
    expect(got.state).toBe(fixture.cases[c.id]!.state);
  });
});
