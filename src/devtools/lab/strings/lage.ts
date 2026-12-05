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
  noSelection: 'Wähle eine Zelle.',
  noSelectionHint: 'Mit den Pfeiltasten wechseln, mit Enter die Ursache öffnen.',
  missionColumn: 'Mission',
  ariaCell: (mission: string, difficulty: string, win: string, state: string): string => `${mission}, ${difficulty}: ${win} ${WORD.wins}, ${state}`,
  noRate: '–',
  perBattle: 'je Kampf',
  /** the quiet line under the answer when nothing is worth a look */
  quiet: 'Alles im Ziel.',
  // empty and error forms
  emptyPlayerTitle: 'Keine Daten für diesen Spieler',
  emptyPlayerText: 'Dieser Lauf enthält für den Spielertyp keine Zellen.',
  emptyPlayerAction: 'Zum Referenzspieler',
  emptyCampaignTitle: 'Keine Kampagnen-Läufe',
  emptyCampaignText: 'Dieser Lauf rechnet die Missionen einzeln, nicht als Weg durch die Kampagne.',
  missingCellTitle: 'Diese Zelle gibt es in diesem Lauf nicht.',
  clearSelection: 'Auswahl aufheben',
  // campaign mode
  campaignLegend: 'Je Zelle: Truppenstufe, Anteil der Läufe noch dabei, Tote bis dahin.',
  campaignLevel: (level: string): string => `Stufe ${level}`,
  campaignLevelOff: (level: string, expected: string): string => `Stufe ${level} statt ${expected}`,
  campaignAlive: (share: string): string => `${share} dabei`,
  campaignDeaths: (n: string): string => `${n} Tote bisher`,
  campaignAria: (mission: string, difficulty: string, level: string, share: string, deaths: string): string => `${mission}, ${difficulty}: Stufe ${level}, ${share} noch dabei, ${deaths} Tote bis dahin`,
  // inspector
  targetWord: (band: string): string => `Ziel ${band}`,
  ariaInspector: 'Zelle im Detail',
  findingsLabel: 'Auffälligkeiten',
  campaignLabel: 'Wie der Trupp ankommt, je Mission und Schwierigkeit',
} as const;

/** The reason of a cell in one or two sentences (inspector). Numbers come formatted. */
export const REASON = {
  passt: (win: string, band: string): string => `Siege im Ziel: ${win}, erlaubt ${band}.`,
  passtBleeds: (win: string, downs: string): string => `Die Siege passen (${win}), aber der Trupp zahlt viele Ausfälle: ${downs} je Kampf.`,
  tooEasy: (win: string, band: string): string => `Der Trupp gewinnt zu oft: ${win}, erlaubt ${band}`,
  tooHard: (win: string, band: string): string => `Der Trupp gewinnt zu selten: ${win}, erlaubt ${band}`,
  levelHigh: (level: string, expected: string): string => `; er hat Stufe ${level} statt der erwarteten ${expected}`,
  levelLow: (level: string, expected: string): string => `; er hat nur Stufe ${level} statt der erwarteten ${expected}`,
  downsHigh: (downs: string): string => `, dabei fallen ${downs} Figuren je Kampf aus`,
  unsureEasy: (win: string, band: string): string => `Die Siegquote ${win} liegt über dem Ziel (${band}), ist aber mit so wenigen Läufen nicht sicher. Mehr Läufe klären es.`,
  unsureHard: (win: string, band: string): string => `Die Siegquote ${win} liegt unter dem Ziel (${band}), ist aber mit so wenigen Läufen nicht sicher. Mehr Läufe klären es.`,
  hardlyReached: (arrived: number, n: number): string => `Nur ${arrived} von ${n} Läufen erreichen diese Mission, die Siegquote sagt darum wenig.`,
  noTarget: (difficulty: string): string => `Für diesen Spieler gibt es auf ${difficulty} kein Ziel.`,
  noneArrived: 'Kein Lauf hat diese Mission erreicht.',
} as const;

const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;

/** "Schwer: Prolog und Die Paktwacht" for cells of one difficulty, else "Prolog, Schwer und Steckbriefe, Normal". */
function cellNames(f: Finding, mission: (id: string) => string): string {
  const d = new Set(f.cells.map((c) => c.difficulty));
  if (d.size === 1) return `${DIFFICULTY_LABEL[f.cells[0]!.difficulty]}: ${f.cells.map((c) => mission(c.mission)).join(' und ')}`;
  return f.cells.map((c) => `${mission(c.mission)}, ${DIFFICULTY_LABEL[c.difficulty]}`).join(' und ');
}

/** The two texts of a findings row: the short sentence and the number with its unit. */
export function findingText(f: Finding, mission: (id: string) => string): { sentence: string; value: string } {
  const first = f.cells[0];
  const value =
    f.value.unit === 'winRate' ? `${Math.round(f.value.amount * 100)} % ${WORD.wins}` : f.value.unit === 'days' ? plural(f.value.amount, 'Tag', 'Tage') : plural(f.value.amount, 'Mission', 'Missionen');
  switch (f.kind) {
    case 'offTarget':
      if (f.group) return { sentence: `${DIFFICULTY_LABEL[f.group.difficulty]}: ${STATE_WORD[f.glyph.state]} in ${f.group.count} Missionen`, value };
      return { sentence: `${first ? mission(first.mission) : ''}, ${first ? DIFFICULTY_LABEL[first.difficulty] : ''}: ${STATE_WORD[f.glyph.state]}`, value };
    case 'attrition':
      return { sentence: f.cells.length <= 2 ? `${cellNames(f, mission)}: Siege passen, aber viele Ausfälle` : 'Die Siege passen, aber der Trupp zahlt viele Ausfälle', value };
    case 'uncertain': {
      const lean = f.glyph.lean === 'easy' ? 'vielleicht zu leicht' : f.glyph.lean === 'hard' ? 'vielleicht zu schwer' : 'unsicher';
      return { sentence: f.cells.length <= 2 ? `${cellNames(f, mission)}: ${lean}` : `Außerhalb des Ziels, aber unsicher: ${lean}`, value };
    }
    case 'hardlyReached':
      return { sentence: 'Diese Missionen erreichen zu wenige Läufe', value };
    case 'stale':
      return { sentence: 'Der Lauf ist veraltet: Inhalt oder Regeln haben sich geändert', value };
  }
}
