/** Text of the Ursache view. Shared words are in `shared.ts`. German, sentence case, the owner's words; no flag keys, no "Seed". */
import { num, pct } from '../format';

const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;

/** "zu schwer" -> "Zu schwer" */
export const upperFirst = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

export const URSACHE = {
  // toolbar
  previous: 'Vorherige Mission',
  next: 'Nächste Mission',
  missionLabel: 'Mission',
  difficultyLabel: 'Schwierigkeit',
  playerLabel: 'Spielertyp',

  // head
  mainFigure: 'die Hauptfigur',
  lostBattles: 'Verlorene Kämpfe',
  showLessLost: 'Weniger zeigen',
  showMoreLost: (n: number): string => `Weitere ${plural(n, 'Kampf', 'Kämpfe')} zeigen`,
  openBattle: 'Kampf ansehen',

  // inspector
  neighbours: 'Nachbarn',
  playerTypes: 'Spielertypen',
  neighbourHint: 'Dieselbe Mission auf den anderen Schwierigkeiten.',
  playerHint: 'Dieselbe Zelle mit anderen Spielertypen.',
  downsPerBattle: (n: number): string => `${num(n, 1)} Ausfälle je Kampf`,
  stateLine: (difficulty: string, player: string): string => `${difficulty}, ${player}`,

  // no cell
  noCellAnyTitle: 'Dieser Lauf hat keine Zellen',
  noCellAnyText: 'Wähle in Läufe einen Lauf mit Missionen und Schwierigkeiten.',
  toRuns: 'Zu den Läufen',
  detailsLabel: 'Einzelheiten',

  // closed disclosure rows (level 3)
  whoFalls: 'Wer fällt und wann',
  rounds: 'Runden',
  sideGoals: 'Nebenziele',
  levelCurve: 'Stufen-Kurve',
  armyAndEnemy: 'Armee und Gegner',
  allRuns: 'Alle Läufe',
  allNumbers: 'Alle Zahlen',
  lostSummary: (n: number): string => `${n} verloren`,
  roundsSummary: (mid: number): string => `Mitte ${mid}`,
  runsSummary: (n: number): string => `${n}`,
} as const;

// ---------------------------------------------------------------------------------------------------------------------------------
// The sentence of the head
// ---------------------------------------------------------------------------------------------------------------------------------

export const HEAD = {
  passt: (win: string, target: string): string => `Der Trupp gewinnt ${win} der Kämpfe, das liegt im Ziel (${target}).`,
  passtAttrition: (win: string): string => `Die Siege passen (${win}), aber der Trupp zahlt viele Ausfälle dafür.`,
  zuLeicht: (win: string, max: string): string => `Der Trupp gewinnt ${win} der Kämpfe, das Ziel erlaubt höchstens ${max}.`,
  zuSchwer: (win: string, min: string): string => `Der Trupp gewinnt nur ${win} der Kämpfe, das Ziel verlangt mindestens ${min}.`,
  unsicherEasy: (win: string, target: string): string => `Mit ${win} liegt der Trupp über dem Ziel (${target}), aber das ist nicht sicher: Es könnte noch passen.`,
  unsicherHard: (win: string, target: string): string => `Mit ${win} liegt der Trupp unter dem Ziel (${target}), aber das ist nicht sicher: Es könnte noch passen.`,
  kaumErreicht: (arrived: number, n: number): string => `Nur ${arrived} von ${n} Läufen kamen bis zu dieser Mission, die Siegquote sagt darum wenig.`,
  noTarget: 'Für diesen Spielertyp gibt es hier kein Ziel.',
  nothingArrived: 'Kein Lauf hat diese Mission erreicht.',
  levelHigh: 'Der Trupp ist stärker als erwartet.',
  levelLow: 'Der Trupp ist schwächer als erwartet.',
  targetWord: (range: string): string => `Ziel ${range}`,
  none: '–',
} as const;

/** Metric notes. */
export const METRIC = {
  perBattle: 'je Kampf',
  expected: (level: number): string => `erwartet ${num(level, Number.isInteger(level) ? 0 : 1)}`,
} as const;

// ---------------------------------------------------------------------------------------------------------------------------------
// The line on the losses
// ---------------------------------------------------------------------------------------------------------------------------------

export const LOSS = {
  none: (arrived: number): string => (arrived > 0 ? `Kein Kampf verloren (${arrived} gespielt).` : 'Es wurde kein Kampf gespielt.'),
  lost: (lost: number, arrived: number): string => `${lost} von ${arrived} Kämpfen verloren`,
  /** "9 Mal fiel die Hauptfigur", "3 Mal fiel Lucan" */
  fell: (times: number, who: string): string => `${times} Mal fiel ${who}`,
  timeout: (times: number): string => `${times} Mal lief die Zeit ab`,
  company: (times: number): string => `${times} Mal fiel die ganze Truppe`,
  every: (who: string): string => `jedes Mal fiel ${who}`,
  notArrived: (n: number): string => `${plural(n, 'Lauf kam', 'Läufe kamen')} gar nicht erst bis hierher`,
} as const;

/** The reason of a lost run, short, for the row subtitle. */
export const REASON = {
  mainFigure: 'Die Hauptfigur fiel',
  fell: (who: string): string => `${who} fiel`,
  timeout: 'Die Zeit lief ab',
  company: 'Die ganze Truppe fiel',
  defeat: 'Besiegt',
} as const;

export const BATTLE = {
  lostIn: (run: number, round: number): string => `Lauf ${run}, verloren in Runde ${round}`,
  timeoutIn: (run: number, round: number): string => `Lauf ${run}, Zeitgrenze in Runde ${round}`,
  won: 'Sieg',
  lost: 'Niederlage',
  timeout: 'Zeitgrenze',
  notArrived: 'nicht angekommen',
} as const;

// ---------------------------------------------------------------------------------------------------------------------------------
// Level 3
// ---------------------------------------------------------------------------------------------------------------------------------

export const WHY = {
  loading: 'Die verlorenen Kämpfe werden neu gespielt und ausgewertet. Das dauert einige Sekunden.',
  errorTitle: 'Die Auswertung hat nicht geklappt',
  emptyTitle: 'Kein verlorener Kampf',
  emptyText: (arrived: number): string => `Alle ${arrived} Kämpfe dieser Zelle wurden gewonnen, es gibt nichts zu erklären.`,
  recorded: (recorded: number, lost: number): string => `Ausgewertet sind ${recorded} von ${lost} verlorenen Kämpfen${recorded < lost ? ' (die ersten 20)' : ''}.`,
  whoFalls: 'Wer fällt',
  byRound: 'In welcher Runde',
  byFoe: 'Durch wen',
  byUnit: 'Schaden der Figuren',
  unit: 'Figur',
  damage: 'Schaden je Kampf',
  kills: 'Abschüsse je Kampf',
  outIn: 'Ausgefallen in',
  outInRuns: (out: number, runs: number): string => `${out} von ${runs}`,
  times: (n: number): string => `${n}×`,
  roundUnit: 'Runden',
  roundSubject: 'der Ausfälle',
  roundEmpty: 'Keine Ausfälle aufgezeichnet.',
  weak: 'schwach',
  weakNote: 'Unter der Hälfte des Durchschnitts der Truppe.',
  noFoe: 'ohne Gegner (Feuer, Falle …)',
  who: (name: string, n: number, total: number): string => `Am häufigsten fällt ${name} (${n} von ${total} Ausfällen).`,
  round: (r: string): string => `Die meisten Ausfälle kommen in Runde ${r}.`,
  foe: (cls: string, n: number, total: number, clear: boolean): string => (clear ? `Meist ist ein Gegner der Klasse „${cls}“ schuld (${n} von ${total}).` : `Am häufigsten ist ein Gegner der Klasse „${cls}“ schuld (${n} von ${total}).`),
  foesLeft: (n: number): string => `Als eine Figur fiel, standen im Schnitt noch ${num(n, 1)} Gegner.`,
  noLosses: 'In den ausgewerteten Kämpfen ist keine Figur gefallen.',
} as const;

export const ROUNDS = {
  none: 'Kein Sieg, also keine Rundenzahl.',
  same: (p: number): string => `Siege dauern ${p} Runden.`,
  typical: (lo: number, mid: number, hi: number): string => `Siege dauern meist ${lo} bis ${hi} Runden, in der Mitte ${mid}.`,
  unit: 'Runden',
  axis: 'Unter dem Balken die Runde, darüber die Zahl der Siege in dieser Runde.',
  subject: 'der gewonnenen Kämpfe',
  empty: 'Kein gewonnener Kampf, also keine Verteilung.',
} as const;

export const SIDE = {
  none: 'Diese Mission hat keine Nebenziele.',
  names: { s_villages: 'Dörfer besucht', villages: 'Dörfer besucht', s_fast: 'schnell fertig', fast: 'schnell fertig', s_clean: 'ohne Ausfälle', s_nodowns: 'ohne Ausfälle', s_chests: 'Truhen geöffnet', chests: 'Truhen geöffnet' } as Record<string, string>,
  fallback: (id: string): string => upperFirst(id.replace(/^s_/, '').replace(/_/g, ' ')),
  explain: 'Anteil der Kämpfe, die das Nebenziel erfüllt haben.',
  tried: (name: string, done: string, gaveUp: string): string => `${upperFirst(name)}: in ${done} der Kämpfe geschafft, in ${gaveUp} früh aufgegeben oder verloren.`,
} as const;

export const ARMY = {
  unitsRow: 'Figuren',
  levelRow: 'Ø Stufe',
  powerRow: 'Kampfkraft',
  army: 'Armee',
  enemy: 'Gegner',
  deployed: (n: number): string => `${num(n, n % 1 ? 1 : 0)} eingesetzt`,
  enemyCount: (n: number, reinforcements: number): string => (reinforcements ? `${n} + ${reinforcements} Verstärkung` : `${n}`),
  level: (avg: number, expected: number): string => `${num(avg, 1)} (erwartet ${expected})`,
  enemyPower: (p: number, reinforcements: number, rp: number): string => (reinforcements ? `${p} (+${rp})` : `${p}`),
  powerNote: 'Kampfkraft: ein Vergleichswert des Spiels für die Gesamtstärke einer Seite, nur zum Vergleichen von Armee und Gegner.',
  note: 'Die Gegnerzahlen sind gegen eine frische Truppe gerechnet. Leutnants wachsen mit der Armee, die echte Stufe steht links.',
} as const;

export const RUNS = {
  run: 'Lauf',
  result: 'Ergebnis',
  rounds: 'Runden',
  downs: 'Ausfälle',
  open: 'Kampf ansehen',
  none: 'Diese Zelle hat keine Läufe.',
  openLabel: (run: number): string => `Lauf ${run} im Kampf ansehen`,
} as const;

export const NUMBERS = {
  wins: 'Siege',
  winsValue: (wins: number, arrived: number, rate: string): string => `${wins} von ${arrived} Kämpfen (${rate})`,
  target: 'Ziel',
  interval: 'Siegquote',
  intervalValue: (lo: number, hi: number): string => `sicher zwischen ${Math.round(lo * 100)} und ${Math.round(hi * 100)} %`,
  downs: 'Ausfälle',
  downsValue: (avg: number, target: string | undefined): string => `${num(avg, 1)} je Kampf${target ? ` (Ziel ${target})` : ''}`,
  deaths: 'Tote',
  deathsValue: (avg: number): string => `${num(avg, 1)} je Kampf`,
  mainFigureDown: 'Hauptfigur zwischendurch gefallen',
  mainFigureDownValue: (rate: number, max: number): string => `${pct(rate)} der Siege (Grenze ${pct(max)})`,
  lastStand: 'Letztes Aufbäumen',
  lastStandValue: (rate: number): string => `${pct(rate)} der Kämpfe`,
  rounds: 'Runden der Siege',
  roundsValue: (lo: number, mid: number, hi: number): string => (lo === hi ? `immer ${mid}` : `Mitte ${mid}, meist ${lo} bis ${hi}`),
  arrived: 'Bis hierher gekommen',
  arrivedValue: (arrived: number, n: number): string => `${arrived} von ${n} Läufen`,
  timeouts: 'Zeitgrenze erreicht',
  timeoutsValue: (rate: number): string => `${pct(rate)} der Kämpfe`,
  hints: 'Hinweise',
  noHints: 'Keine Auffälligkeiten.',
  bandWord: 'Ziel',
  intervalAxis: (rate: string, lo: number, hi: number, target?: string): string => `Siegquote ${rate}, sicher zwischen ${Math.round(lo * 100)} und ${Math.round(hi * 100)} %${target ? `, Ziel ${target}` : ''}`,
} as const;

/** The flags of a verdict as sentences. Unknown flags are left out: no raw keys on screen. */
export const FLAG_SENTENCE: Record<string, string> = {
  'win:low': 'Die Siegquote liegt unter dem Ziel.',
  'win:high': 'Die Siegquote liegt über dem Ziel.',
  'win:uncertain': 'Die Zielgrenze liegt im sicheren Bereich der Siegquote: Mit mehr Läufen wäre das Urteil klar.',
  'downs:low': 'Zu wenige Ausfälle: Die Mission fordert den Trupp kaum.',
  'downs:high': 'Zu viele Ausfälle je Kampf.',
  'lordDown:high': 'Die Hauptfigur fällt in zu vielen gewonnenen Kämpfen zwischendurch: Die Siege sind knapp.',
  timeouts: 'Manche Kämpfe enden an der Zeitgrenze, ohne Sieger.',
  'arrival:low': 'Zu wenige Läufe haben diese Mission erreicht.',
  'level:low': 'Der Trupp liegt deutlich unter der erwarteten Stufe.',
  'level:high': 'Der Trupp liegt deutlich über der erwarteten Stufe.',
  'level:aboveCap': 'Die künstliche Armee wurde auf die Stufengrenze des Akts begrenzt.',
  'level:belowUnit': 'Eine Figur des Trupps hat schon mehr Stufen als verlangt.',
};

export const LEVEL = {
  loading: 'Die Stufen-Kurve wird geladen …',
  missingTitle: 'Noch keine Stufen-Kurve für diese Mission',
  missingText: (from: number, to: number): string => `Sie spielt die Mission mit künstlichen Truppen von Stufe ${from} bis ${to} und zeigt, ab wann sie im Ziel liegt. Das dauert etwa eine Minute.`,
  start: 'Stufen-Kurve messen',
  starting: 'Startet …',
  waiting: (place: number): string => `Wartet in der Schlange (Platz ${place})`,
  progress: (percent: number): string => `Läuft ${percent} %`,
  failed: (message: string): string => `Das Messen hat nicht geklappt: ${message}`,
  errorTitle: 'Die Stufen-Kurve konnte nicht geladen werden',
  noPointsTitle: 'Keine künstliche Truppe in diesem Lauf',
  noPointsText: 'Die Stufen-Kurve liest Läufe mit künstlicher Truppe. Miss sie neu.',
  chartTitle: (mission: string, difficulty: string): string => `Siegquote über der Truppenstufe, ${mission}, ${difficulty}`,
  xAxis: 'Truppenstufe',
  yAxis: 'Siege',
  expectedMark: (level: string): string => `erwartet ${level}`,
  bandLabel: (range: string): string => `Ziel ${range}`,
  limited: 'begrenzt',
  limitedNote: 'Der Trupp ließ sich nicht auf die gewünschte Stufe bringen und steht auf seiner tatsächlichen Stufe.',
  tableLevel: 'Stufe',
  tableWins: 'Siege',
  tableInterval: 'sicher zwischen',
  tableState: 'Urteil',
  levelName: (l: string): string => `Stufe ${l}`,
  pointLabel: (level: string, win: string, lo: number, hi: number, state: string): string => `Stufe ${level}: ${win}, sicher zwischen ${Math.round(lo * 100)} und ${Math.round(hi * 100)} %, ${state}`,
  noData: (difficulty: string): string => `${difficulty}: keine Daten, kein Lauf hat die Mission erreicht.`,
  nothingInTarget: (difficulty: string, level: string, win: string): string => `${difficulty} liegt bis Stufe ${level} nicht im Ziel, selbst dort gewinnt der Trupp nur ${win}.`,
  onlyEasy: (difficulty: string, level: string, state: string): string => `${difficulty} ist ab Stufe ${level} ${state}, darunter liegt nichts im Ziel.`,
  fromLevel: (difficulty: string, level: string, lowest: boolean): string => `${difficulty} liegt ab Stufe ${level} im Ziel${lowest ? ', das ist die niedrigste gemessene Stufe' : ''}.`,
  tooEasyFrom: (level: string): string => `Ab Stufe ${level} wird es zu leicht.`,
  dips: (levels: string): string => `Bei Stufe ${levels} fällt es wieder unter das Ziel.`,
  atExpected: (state: string): string => `Bei der erwarteten Stufe: ${state}.`,
} as const;
