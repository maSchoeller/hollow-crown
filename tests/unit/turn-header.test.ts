/** The first line of the battle turn pill: a round counter "n of N" when the mission has a round deadline. */
import { beforeAll, describe, expect, it } from 'vitest';
import { addTexts } from '../../src/i18n';
import { turnHeader, turnLimitOf } from '../../src/ui/goalText';

beforeAll(() => {
  addTexts('de', {
    'ui.hud.round': 'Runde {n}',
    'ui.hud.roundOf': 'Runde {n} von {turns}',
    'ui.phase.player': 'Spielerphase',
    'ui.phase.enemy': 'Gegnerphase',
  });
});

describe('turnHeader', () => {
  it('shows the plain round without a deadline', () => {
    expect(turnHeader(3, 'player')).toBe('Runde 3 · Spielerphase');
  });
  it('shows "n von N" with a deadline, in both phases', () => {
    expect(turnHeader(1, 'player', 14)).toBe('Runde 1 von 14 · Spielerphase');
    expect(turnHeader(1, 'enemy', 14)).toBe('Runde 1 von 14 · Gegnerphase');
  });
  it('reads the deadline from the turn_limit defeat', () => {
    expect(turnLimitOf({ defeat: [{ type: 'unit_dies' }, { type: 'turn_limit', turns: 14 }] })).toBe(14);
    expect(turnLimitOf({ defeat: [{ type: 'unit_dies' }] })).toBeUndefined();
  });
});
