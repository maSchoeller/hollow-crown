import { describe, expect, it } from 'vitest';
import { wrapTarget } from '../../src/devtools/lab/ui/Sheet';
import { logRows } from '../../src/devtools/lab/model/kampfReading';
import { parseRoute } from '../../src/devtools/lab/model/route';
import type { Frame } from '../../src/lab/balanceTypes';

// The repository has no DOM environment for Vitest, so the overlays' keyboard rules are tested through their pure parts.
describe('sheet focus trap', () => {
  const items = ['a', 'b', 'c'];
  it('wraps Tab from the last item and Shift+Tab from the first', () => {
    expect(wrapTarget(items, 'c', false)).toBe('a');
    expect(wrapTarget(items, 'a', true)).toBe('c');
  });
  it('leaves Tab inside the list to the browser', () => {
    expect(wrapTarget(items, 'b', false)).toBeUndefined();
    expect(wrapTarget(items, 'b', true)).toBeUndefined();
    expect(wrapTarget([], null, false)).toBeUndefined();
  });
});

describe('old routes keep their selection', () => {
  it('the old level curve address carries mission and difficulty', () => {
    const { route, redirect } = parseRoute('#/stufen-kurve/overview?node=m1_5&diff=hard');
    expect(route).toMatchObject({ view: 'ursache', run: 'overview', mission: 'm1_5', difficulty: 'hard', extra: {} });
    expect(redirect).toBe('#/ursache/overview?mission=m1_5&difficulty=hard');
  });
});

describe('the Kampf log folds waiting units', () => {
  const f = (index: number, team: 'player' | 'enemy', text: string[], turn = 1): Frame => ({ index, commandIndex: index, sub: 0, turn, team, text, events: [], units: [] }) as Frame;
  it('turns idle steps of one side and round into one row', () => {
    const frames = [f(0, 'player', ['Rhen zieht']), f(1, 'enemy', ['Bandit h1 ist am Zug und wartet']), f(2, 'enemy', ['Bandit h2 ist am Zug']), f(3, 'enemy', ['Bandit h3 schlägt zu', 'x'])];
    const rows = logRows(frames, '-', () => false, (n) => `${n} warten`);
    expect(rows.map((r) => r.head)).toEqual(['Rhen zieht', '2 warten', 'Bandit h3 schlägt zu']);
    expect(rows[1]).toMatchObject({ frame: 1, last: 2 });
    expect(logRows(frames, '-', () => false)).toHaveLength(4);
  });
});
