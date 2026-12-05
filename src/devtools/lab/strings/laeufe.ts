/** Text of the Läufe view and the "Lauf starten" sheet. Shared words are in `shared.ts`. German, sentence case, the owner's words. */
import { plural } from './shared';

export const LAEUFE = {
  title: 'Läufe',
  current: 'aktuell',
  stale: 'veraltet',
  running: 'läuft',
  queued: 'wartet',
  recompute: 'Neu rechnen',
  recomputing: 'Rechnet …',
  cancel: 'Abbrechen',
  shown: 'Angezeigt',
  show: 'Anzeigen',
  presets: 'Voreinstellungen',
  customScope: 'Eigener Umfang',

  // list
  listRunning: 'Läuft gerade',
  listSaved: 'Gespeicherte Läufe',
  listLabel: 'Gespeicherte Läufe',
  jobsLabel: 'Laufende Läufe',
  noneShown: 'Es ist kein Lauf ausgewählt.',
  shownRun: (title: string): string => `Angezeigt wird: ${title}`,
  selectRun: (title: string): string => `${title} anzeigen`,
  recomputeRun: (title: string): string => `${title} neu rechnen`,
  cancelRun: (title: string): string => `${title} abbrechen`,
  cellsAndRuns: (cells: number, runs: number): string => `${plural(cells, 'Zelle', 'Zellen')} mit je ${plural(runs, 'Lauf', 'Läufen')}`,

  // states
  emptyTitle: 'Noch kein Lauf gespeichert',
  emptyText: 'Der erste Lauf rechnet alle Missionen des ersten Akts auf allen Schwierigkeiten.',
  loadingJobs: 'Lade den Stand der Läufe …',
  jobsErrorTitle: 'Der Stand der Läufe ist nicht erreichbar',
  failedTitle: 'Der letzte Lauf ist fehlgeschlagen',
  actionFailed: 'Das hat nicht geklappt',
  recomputeNeedsSpec: 'Dieser Lauf lässt sich nicht neu rechnen, weil seine Beschreibung fehlt. Starte einen neuen Lauf.',

  // jobs
  jobStarting: 'startet',
  jobQueue: (position: number): string => `wartet, Platz ${position} in der Schlange`,
  jobCells: (done: number, total: number): string => `Zelle ${done} von ${total}`,
  jobPercent: (percent: number): string => `${percent} %`,
  progressLabel: 'Fortschritt',

  // inspector
  inspectorTitle: 'Angezeigter Lauf',
  inspectorEmpty: 'Wähle links einen Lauf, damit alle Ansichten ihn zeigen.',
  inspectorCurrent: 'Der Lauf ist aktuell.',
  inspectorStale: 'Seit diesem Lauf haben sich Inhalt oder Spielregeln geändert. Die Zahlen passen nicht mehr zum Spiel.',
  metricCells: 'Zellen',
  metricRuns: 'Läufe je Zelle',
  metricBattles: 'Kämpfe',
  metricDuration: 'Dauer',
  openLage: 'Lage ansehen',
  openKampf: 'Kampf ansehen',
  scopeMissions: 'Missionen',
  scopeDifficulties: 'Schwierigkeiten',
  scopePlayers: 'Spielertypen',
  scopeArmies: 'Armee',

  // answer sentence
  answerNone: 'Noch kein Lauf gespeichert.',
  answerAllCurrent: (n: number): string => (n === 1 ? 'Der Lauf ist aktuell.' : 'Alle Läufe sind aktuell.'),
  answerStale: (stale: number, total: number): string => (total === 1 ? 'Der Lauf ist veraltet.' : stale === total ? 'Alle Läufe sind veraltet.' : `${stale} von ${total} Läufen sind veraltet.`),
  answerShownCurrent: 'Der angezeigte Lauf ist aktuell.',
  answerShownStale: 'Der angezeigte Lauf ist veraltet.',
  answerRunning: (count: number): string => (count === 1 ? 'Ein Lauf läuft.' : `${count} Läufe laufen.`),
  answerOnlyQueued: (count: number): string => (count === 1 ? 'Ein Lauf wartet.' : `${count} Läufe warten.`),
  answerQueued: (count: number): string => (count === 1 ? 'Ein weiterer wartet.' : `${count} weitere warten.`),

  // time
  justNow: 'gerade eben',
  today: (time: string): string => `heute, ${time}`,
  yesterday: (time: string): string => `gestern, ${time}`,
  daysAgo: (days: number): string => `vor ${days} Tagen`,
  durationUnderMinute: 'unter 1 Min.',
  durationMinutes: (min: number): string => `${min} Min.`,
  durationHours: (h: number, min: number): string => (min ? `${h} Std. ${min} Min.` : `${h} Std.`),
  scopeMissionRange: (count: number, first: string, last: string): string => `${count} Missionen, ${first} bis ${last}`,
} as const;

/** The sheet "Lauf starten". */
export const SHEET = {
  title: 'Lauf starten',
  start: 'Lauf starten',
  starting: 'Startet …',
  cancel: 'Abbrechen',
  presetsLabel: 'Voreinstellung wählen',
  presetsHint: 'Was soll gemessen werden?',
  missionFor: 'Für welche Mission?',
  startFailed: (message: string): string => `Der Lauf konnte nicht gestartet werden: ${message}`,
  customHint: 'Missionen, Schwierigkeiten, Spielertypen und Armee selbst wählen.',
  customActive: 'Der Lauf nutzt deine Auswahl, nicht die Voreinstellung.',
  missions: 'Missionen',
  allStory: 'Alle Hauptmissionen',
  none: 'Keine',
  difficulties: 'Schwierigkeiten',
  players: 'Spielertypen',
  referenceMark: 'Referenz',
  armies: 'Armee',
  armyCampaign: 'Truppe aus der Kampagne des jeweiligen Spielertyps',
  armyFresh: 'Frische Truppe',
  armyChain: 'Truppe aus der Kette der vorigen Missionen',
  runsPerCell: 'Läufe je Zelle',
  runsLabel: 'Anzahl der Läufe je Zelle',
  startValue: 'Startwert',
  startValueHint: 'Gleicher Startwert, gleiche Kämpfe: so lassen sich Läufe vergleichen.',
  sideMission: 'Nebenmission',
  size: (cells: number, runs: number, battles: number): string => `${plural(cells, 'Zelle', 'Zellen')}, ${plural(runs, 'Lauf', 'Läufe')} je Zelle, ${plural(battles, 'Kampf', 'Kämpfe')}`,
  tooBig: (max: number): string => `Das sind zu viele Kämpfe. Erlaubt sind höchstens ${max}.`,
  runsOutOfRange: (max: number): string => `Wähle zwischen 1 und ${max} Läufen je Zelle.`,
  cached:'Bereits berechnete Zellen kommen aus dem Zwischenspeicher.',
  needNodes: 'Wähle mindestens eine Mission.',
  needDifficulties: 'Wähle mindestens eine Schwierigkeit.',
  needPlayers: 'Wähle mindestens einen Spielertyp.',
  needArmies: 'Wähle mindestens eine Armee.',
  customTitle: (missions: number, difficulties: number): string => `Eigener Lauf: ${plural(missions, 'Mission', 'Missionen')}, ${plural(difficulties, 'Schwierigkeit', 'Schwierigkeiten')}`,
} as const;

/** The presets in the owner's words. Unknown presets keep the title the dev server sends. */
export const PRESET_WORDS: Record<string, { title: string; text: string }> = {
  overview: { title: 'Übersicht', text: 'Alle Missionen auf allen Schwierigkeiten, mit drei Spielertypen.' },
  profiles: { title: 'Spielertypen', text: 'Alle Spielertypen im Vergleich auf Normal.' },
  'level-sweep': { title: 'Stufen-Kurve', text: 'Eine Mission mit Trupps verschiedener Stufen. Zeigt, welche Stufe sie verlangt.' },
  early: { title: 'Frühspiel', text: 'Die ersten Missionen auf allen Schwierigkeiten.' },
  act1: { title: 'Akt 1', text: 'Alle Hauptmissionen mit dem Standardspieler.' },
  abilities: { title: 'Fähigkeiten', text: 'Was einzelne Fähigkeiten des Spielers wert sind.' },
};
/** The four the owner asked for come first, in this order. */
export const PRESET_ORDER = ['overview', 'profiles', 'level-sweep', 'early'] as const;
