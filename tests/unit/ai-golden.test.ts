import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { loadContentFromDisk } from '../../src/content/node';
import type { GameData } from '../../src/core';
import { FIXTURE_FILES, FROZEN_CASES, GOLDEN_VERSION, runCase, type GoldenFile } from '../fixtures/aiGolden';

// The simulated player is pinned by fixtures written from the code before the AI realism work (tools/aiGolden.ts, `pnpm ai:golden`).
// This suite plays only the FROZEN set (frozen map copies + scenario files under tests/fixtures), so it does not break when act-1 maps
// or movement rules change on other branches. The live-map set is a transition check run by hand (`pnpm ai:golden`).
// Never regenerate a fixture to make this pass: a difference means the change altered the old behaviour.
const fixture = JSON.parse(readFileSync(FIXTURE_FILES.frozen, 'utf8')) as GoldenFile;
let data: GameData;

beforeAll(() => {
  data = loadContentFromDisk().data;
});

describe('golden fixture of the simulated player (frozen set)', () => {
  it('lists exactly the cases of the case module', () => {
    expect(fixture.version).toBe(GOLDEN_VERSION);
    expect(Object.keys(fixture.cases).sort()).toEqual(FROZEN_CASES.map((c) => c.id).sort());
  });

  for (const c of FROZEN_CASES)
    // whole battle, about 0.5-3 s alone; coverage and CI load
    it(`${c.id} reproduces the pinned command log and final state`, { timeout: 40_000 }, () => {
      const want = fixture.cases[c.id]!;
      const got = runCase(data, c);
      expect({ log: got.log, state: got.state, outcome: got.outcome, turn: got.turn }).toEqual({ log: want.log, state: want.state, outcome: want.outcome, turn: want.turn });
    });

  // explaining must never change play: every profile and difficulty of the set, played again with a trace sink
  for (const c of FROZEN_CASES)
    // whole battle with a trace sink, about 0.5-3 s alone; coverage and CI load
    it(`${c.id} plays the same with a trace sink`, { timeout: 40_000 }, () => {
      let steps = 0;
      const got = runCase(data, c, { onStep: () => void steps++ });
      expect(steps).toBeGreaterThan(0);
      expect(got.log).toBe(fixture.cases[c.id]!.log);
      expect(got.state).toBe(fixture.cases[c.id]!.state);
    });
});
