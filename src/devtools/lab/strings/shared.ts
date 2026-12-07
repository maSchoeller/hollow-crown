/**
 * Visible text shared by several views and by the shell. German, sentence case, the owner's words
 * (Siege, Ausfälle, Tote, Runden, Lauf). A view's own text lives in `strings/<view>.ts`.
 */
import type { Difficulty } from '../../../core';
import type { StateKey } from '../model/state';

export { dateTime, num, pct, pctRange, plural } from '../format';

/** German name of an army label (`armyLabel` in src/lab/balanceSpec.ts): `campaign`, `campaign:<profile>`, `chain`, `fresh`; `E+1` / `L5` stay. */
export function armyName(id: string): string {
  // `campaign(t12)`, `campaign(h)`, `campaign(t12,h)`: up to 12 tries per mission (default 4, then no mark), haunts played
  const marks = /^(campaign(?::[^(]*)?)\(((?:t\d+|h)(?:,(?:t\d+|h))*)\)$/.exec(id);
  if (marks) {
    const parts = marks[2]!.split(',').map((m) => (m === 'h' ? 'spielt die Heimsuchungen' : `bis zu ${m.slice(1)} Versuche je Mission`));
    return `${armyName(marks[1]!)}, ${parts.join(', ')}`;
  }
  if (id === 'campaign') return 'Kampagnen-Armee';
  if (id.startsWith('campaign:')) return `Kampagnen-Armee (${id.slice(9)})`;
  if (id.startsWith('chain')) return `Kettenarmee${id.slice(5)}`;
  if (id === 'fresh') return 'frische Truppe';
  return id;
}

/** The sentences of the Lage answer line that are no state words. */
export const ANSWER = { noData: 'Keine Daten für diesen Spieler.', allFine: 'Alles im Ziel.', and: 'und', passes: 'passt', pass: 'passen' } as const;

/** Text of the data layer and the reader of old files. */
export const DATA = {
  serverDown: 'Der Dev-Server antwortet nicht. Läuft „pnpm dev“?',
  oldFormat: 'Altes Datenformat',
  oldFormatText: 'dieser Lauf stammt aus einer früheren Version des Labors und lässt sich nicht lesen. Bitte neu rechnen.',
} as const;

/** The words of a style knob's default. */
export const KNOB_WORDS = { unset: 'ungesetzt', yes: 'ja', no: 'nein' } as const;

export const PRODUCT = 'Balancing-Labor';

export const VIEW_LABEL = { lage: 'Lage', ursache: 'Ursache', versuch: 'Versuch', kampf: 'Kampf', laeufe: 'Läufe' } as const;
export const VIEW_NAV_LABEL = 'Bereiche';

export const DIFFICULTY_LABEL: Record<Difficulty, string> = { easy: 'Leicht', normal: 'Normal', hard: 'Schwer' };

/** The word of a state (cell tooltip, inspector, findings). */
export const STATE_WORD: Record<StateKey, string> = {
  passt: 'passt',
  zuLeicht: 'zu leicht',
  zuSchwer: 'zu schwer',
  unsicher: 'unsicher',
  kaumErreicht: 'kaum erreicht',
  keineDaten: 'keine Daten',
};

/** One line per state for the help popover. */
export const STATE_HELP: Record<StateKey, string> = {
  passt: 'Die Siegquote liegt im Ziel.',
  zuLeicht: 'Der Trupp gewinnt öfter als das Ziel erlaubt.',
  zuSchwer: 'Der Trupp gewinnt seltener als das Ziel verlangt.',
  unsicher: 'Außerhalb des Ziels, aber mit so wenigen Läufen, dass es auch passen könnte.',
  kaumErreicht: 'Zu wenige Läufe sind bis zu dieser Mission gekommen.',
  keineDaten: 'Kein Lauf oder kein Ziel für diesen Spieler.',
};

export const ATTRITION_WORD = 'viele Ausfälle';
export const ATTRITION_HELP = 'Der kleine Punkt: Die Siegquote passt, aber der Trupp zahlt viele Ausfälle oder Tote dafür.';

export const WORD = {
  wins: 'Siege',
  downs: 'Ausfälle',
  deaths: 'Tote',
  rounds: 'Runden',
  run: 'Lauf',
  runs: 'Läufe',
  squadLevel: 'Truppenstufe',
  startRun: 'Lauf starten',
  recompute: 'Neu rechnen',
  cancel: 'Abbrechen',
  close: 'Schließen',
  retry: 'Erneut versuchen',
  loading: 'Lade …',
  help: 'Hilfe',
  inspectorShow: 'Details einblenden',
  inspectorHide: 'Details ausblenden',
  noSelection: 'Wähle eine Zelle.',
} as const;

export const GLOSSARY = {
  title: 'Zeichen und Begriffe',
  states: 'Zustand einer Zelle',
  terms: 'Begriffe',
  leanEasy: 'eher zu leicht',
  leanHard: 'eher zu schwer',
  downs: ['Ausfälle', 'Wie oft eine Figur des Trupps im Kampf auf 0 Lebenspunkte fällt, auch wenn sie später gerettet wird.'],
  deaths: ['Tote', 'Figuren, die im Kampf endgültig sterben.'],
  wins: ['Siege', 'Anteil der Kämpfe, die der Trupp gewinnt, gemessen am Ziel der Schwierigkeit.'],
} as const;

export const STATUS_CHIP = {
  current: 'Stand aktuell',
  stale: 'Veraltet',
  running: (percent: number): string => `Läuft ${percent} %`,
  queued: 'Wartet',
  none: 'Kein Lauf',
  open: 'Läufe öffnen',
} as const;

export const SHELL = {
  noRunTitle: 'Noch kein Lauf gespeichert',
  noRunText: 'Der erste Lauf rechnet alle Missionen des ersten Akts auf allen Schwierigkeiten.',
  runNotFound: (id: string): string => `Lauf „${id}“ nicht gefunden`,
  runNotFoundText: 'Wähle in Läufe einen gespeicherten Lauf.',
  failTitle: 'Das hat nicht geklappt',
  oldFormatTitle: 'Altes Datenformat',
  loadingRun: (id: string): string => `Lade ${id} …`,
  viewCrashed: 'Diese Ansicht ist abgestürzt',
} as const;

/** Accessible names of the shell regions. */
export const SHELL_LABEL = { content: 'Inhalt', inspector: 'Details' } as const;
