/** Text of the Lage view: toolbar, findings, inspector. Shared words are in `shared.ts`. */
import type { Finding } from '../model/findings';
import { DIFFICULTY_LABEL, STATE_WORD, WORD } from './shared';

export const LAGE = {
  modeLabel: 'Darstellung',
  modeMatrix: 'Matrix',
  modeCampaign: 'Kampagne',
  playerLabel: 'Spielertyp',
  allFine: 'Alles im Ziel.',
  matrixLabel: 'Siege je Mission und Schwierigkeit',
  openCause: 'Ursache ansehen',
  playerTypes: 'Spielertypen',
  neighbours: 'Nachbarn',
} as const;

const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;

/** The two texts of a findings row: the short sentence and the number with its unit. */
export function findingText(f: Finding, mission: (id: string) => string): { sentence: string; value: string } {
  const first = f.cells[0];
  const value =
    f.value.unit === 'winRate' ? `${Math.round(f.value.amount * 100)} % ${WORD.wins}` : f.value.unit === 'days' ? plural(f.value.amount, 'Tag', 'Tage') : f.group ? plural(f.value.amount, 'Mission', 'Missionen') : plural(f.value.amount, 'Zelle', 'Zellen');
  switch (f.kind) {
    case 'offTarget':
      if (f.group) return { sentence: `${DIFFICULTY_LABEL[f.group.difficulty]}: ${STATE_WORD[f.glyph.state]} in ${f.group.count} Missionen`, value };
      return { sentence: `${first ? mission(first.mission) : ''}, ${first ? DIFFICULTY_LABEL[first.difficulty] : ''}: ${STATE_WORD[f.glyph.state]}`, value };
    case 'attrition':
      return { sentence: 'Die Siege passen, aber der Trupp zahlt viele Ausfälle', value };
    case 'uncertain':
      return { sentence: 'Außerhalb des Ziels, aber unsicher: mehr Läufe nötig', value };
    case 'hardlyReached':
      return { sentence: 'Diese Missionen erreichen zu wenige Läufe', value };
    case 'stale':
      return { sentence: 'Der Lauf ist veraltet: Inhalt oder Regeln haben sich geändert', value };
  }
}
