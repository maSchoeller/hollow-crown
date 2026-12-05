/** The answer sentence of the Lage view, from the cells of the reference player. Pure. */
import type { Difficulty } from '../../../core';
import { ANSWER, DIFFICULTY_LABEL, STATE_WORD } from '../strings/shared';
import type { CellState, StateKey } from './state';

export const DIFFICULTY_ORDER: readonly Difficulty[] = ['easy', 'normal', 'hard'];
/** The states that count as "off", in the order the sentence names them. */
const OFF_ORDER: readonly StateKey[] = ['zuSchwer', 'zuLeicht', 'unsicher', 'kaumErreicht'];

export const NO_DATA_ANSWER = ANSWER.noData;
export const ALL_FINE_ANSWER = ANSWER.allFine;

const joinWords = (xs: string[]): string => (xs.length <= 1 ? (xs[0] ?? '') : `${xs.slice(0, -1).join(', ')} ${ANSWER.and} ${xs[xs.length - 1]}`);

/**
 * "Leicht und Normal passen. Schwer: 2 zu leicht, 2 unsicher."
 * A difficulty passes when none of its cells with data is off; cells without data are ignored. Uncertain cells are counted apart from the sure ones.
 */
export function answerSentence(rows: Array<{ difficulty: Difficulty; state: CellState }>): string {
  const passing: string[] = [];
  const off: string[] = [];
  for (const d of DIFFICULTY_ORDER) {
    const cells = rows.filter((r) => r.difficulty === d && r.state.key !== 'keineDaten');
    if (!cells.length) continue;
    const parts = OFF_ORDER.map((k) => ({ k, n: cells.filter((r) => r.state.key === k).length })).filter((p) => p.n > 0);
    if (!parts.length) passing.push(DIFFICULTY_LABEL[d]);
    else off.push(`${DIFFICULTY_LABEL[d]}: ${parts.map((p) => `${p.n} ${STATE_WORD[p.k]}`).join(', ')}.`);
  }
  if (!passing.length && !off.length) return NO_DATA_ANSWER;
  if (!off.length) return ALL_FINE_ANSWER;
  const head = passing.length ? `${joinWords(passing)} ${passing.length === 1 ? ANSWER.passes : ANSWER.pass}.` : '';
  return [head, ...off].filter(Boolean).join(' ');
}
