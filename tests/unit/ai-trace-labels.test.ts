import { beforeAll, describe, expect, it } from 'vitest';
import { loadContentFromDisk } from '../../src/content/node';
import { isMistake, type AiDecision, type AutoStep, type GameData } from '../../src/core';
import { describeDecision, type DescribeContext } from '../../src/lab/describe';
import { FROZEN_CASES, runCase, type BattleCase } from '../fixtures/aiGolden';

let data: GameData;
beforeAll(() => {
  data = loadContentFromDisk().data;
});

const ctx: DescribeContext = { unit: () => undefined, maxHp: () => 1, text: () => undefined, itemDef: () => undefined };
const decisionsOf = (c: BattleCase): AiDecision[] => {
  const steps: AutoStep[] = [];
  runCase(data, c, { onStep: (st) => void steps.push(st) });
  return steps.flatMap((st) => (st.decision ? [st.decision] : []));
};

describe('trace labels of the simulated player', () => {
  // whole battle with a trace sink, about 1 s alone; coverage and CI load
  it('a novice mistake is tagged on attacks and on moves, and an attack lists the better plans it passed over', { timeout: 40_000 }, () => {
    const novice = FROZEN_CASES.find((c) => c.profile === 'novice')!;
    const decisions = decisionsOf(novice);
    expect(decisions.some((d) => d.note === 'mistake')).toBe(false); // the old free-text label is gone
    const mistakes = decisions.filter(isMistake);
    expect(mistakes.every((d) => d.tags?.includes('mistake'))).toBe(true);
    const attacks = mistakes.filter((d) => d.kind === 'attack');
    const moves = mistakes.filter((d) => d.kind === 'approach');
    expect(attacks.length).toBeGreaterThan(0);
    expect(moves.length).toBeGreaterThan(0);
    for (const d of attacks) {
      // the plan it took scores below at least one it passed over
      expect(d.rejected!.some((r) => r.score >= d.score!)).toBe(true);
      const lines = describeDecision(d, ctx);
      expect(lines.join('\n')).toContain('Fehlgriff');
      expect(lines.some((l) => l.startsWith('Bessere Pläne, die die Figur übergangen hat:'))).toBe(true);
    }
    for (const d of moves) expect(describeDecision(d, ctx).join('\n')).toContain('Fehlgriff');
    // a decision of the older record format (note instead of tag) is still a mistake
    expect(isMistake({ note: 'mistake' })).toBe(true);
    expect(isMistake({ note: 'towards enemies' })).toBe(false);
  });

  it('players without mistakes never tag one, and the other labels read in German', { timeout: 40_000 }, () => {
    const standard = FROZEN_CASES.find((c) => c.profile === 'standard')!;
    const decisions = decisionsOf(standard);
    expect(decisions.length).toBeGreaterThan(0);
    expect(decisions.some(isMistake)).toBe(false);
    const line = (d: AiDecision) => describeDecision(d, ctx).join('\n');
    expect(line({ kind: 'attack', target: 'x', score: 3, tags: ['focus'] })).toContain('Gemeinsames Ziel');
    expect(line({ kind: 'approach', note: 'towards enemies, maxDanger 1', tags: ['terrain'] })).toContain('Gelände');
    expect(line({ kind: 'approach', note: 'x', tags: ['danger:damage'] })).toContain('erwartetem Schaden');
    expect(line({ kind: 'side', note: 'visit', tags: ['side:visit_villages'] })).toContain('visit_villages');
  });
});
