/** All German UI text of the balancing lab (a dev tool: not part of the game's locale files). Views with a lot of text keep their own `text` object. */
import type { Difficulty } from '../../core';

export const T = {
  appTitle: 'Balancing-Labor',
  tabs: { uebersicht: 'Übersicht', 'stufen-kurve': 'Stufen-Kurve', strategien: 'Strategien', stellschrauben: 'Stellschrauben A/B', protokolle: 'Protokolle', kampagne: 'Kampagne' },
  tabHint: {
    uebersicht: 'Ampel: Siegquote je Mission und Schwierigkeit',
    'stufen-kurve': 'Wie viel Armee-Stufe braucht eine Mission?',
    strategien: 'Wie schneiden Spielertypen ab?',
    stellschrauben: 'Zwei Läufe mit anderen Werten vergleichen',
    protokolle: 'Einen Kampf Zug für Zug nachlesen',
    kampagne: 'Der Weg durch den Akt',
  },
  difficulty: { easy: 'Leicht', normal: 'Normal', hard: 'Schwer' } satisfies Record<Difficulty, string>,
  experiment: 'Lauf',
  noExperiments: 'Noch kein Lauf gespeichert',
  newRun: 'Neuer Lauf',
  stale: 'veraltet',
  staleLong: 'Inhalt oder Spielregeln haben sich seit diesem Lauf geändert; die Zahlen zeigen den damaligen Stand.',
  staleAction: 'Neu rechnen',
  loading: 'Lade …',
  retry: 'Erneut versuchen',
  cancel: 'Abbrechen',
  close: 'Schließen',
  placeholder: (what: string) => `${what} folgt in einer späteren Ausbaustufe.`,
} as const;

/** Terms the tooltips explain. */
export const GLOSSARY = {
  corridor: 'Korridor: der Zielbereich einer Schwierigkeit für die Siegquote und die Niedergestreckten je Lauf (balance.yaml, simulation.corridors). Liegt ein Wert außerhalb, ist die Mission zu schwer oder zu leicht.',
  downs: 'Niedergestreckte: wie oft eine Figur der Spielerseite im Schnitt je Lauf auf 0 Lebenspunkte fällt (auch wenn sie später gerettet wird).',
  armyLevel: 'Armee-Stufe: Durchschnitt der effektiven Stufe der 6 stärksten Figuren vor dem Kampf. Verglichen wird sie mit der erwarteten Stufe der Mission.',
  eplus: 'E+1: die erwartete Stufe der Mission plus 1. „E−1“ ist eine Stufe darunter. So lässt sich eine künstliche Armee unabhängig von der Mission angeben.',
  wilson: 'Unsicherheit: 95-%-Wilson-Intervall der Siegquote. Je weniger Läufe, desto breiter. Schneidet es eine Korridor-Grenze, ist das Urteil unsicher.',
  lastStand: 'Letztes Aufbäumen: Anteil der Läufe, in denen ein Fürst (Rhen, Lucan) den ersten tödlichen Treffer mit 1 Lebenspunkt überstand (nur Leicht und Normal). Diese Läufe zählen nicht als Lord-Fall; wer die Zahlen mit dem Spielgefühl vergleicht, rechnet beide zusammen.',
  lordDown: 'Lord-Fall: Anteil der gewonnenen Läufe, in denen ein Lord (eine Figur der Niederlage-Bedingung) auf 0 Lebenspunkte fiel und erst später gerettet wurde. Knapp gewonnen.',
  reference: 'Durchschnittsspieler: die Referenz der Ampel. Standard-Kampf-KI, in der Heimat zwischen Anfänger und Standard (Heimsuchungen, Heiltränke, Aufwertungen zum Teil). Anfänger und Optimierer werden daneben gezeigt, färben die Ampel aber nicht.',
  power: 'Stärke: Lebenspunkte plus alle Werte (Stärke, Magie, Geschick, Tempo, Glück, Abwehr, Resistenz) der effektiven Figur: eine einfache, vergleichbare Zahl.',
  runs: 'Läufe: so oft wurde der Kampf mit anderen Zufallszahlen (Seeds) gespielt. Alle Zellen eines Laufs nutzen dieselben Seeds.',
  arrived: 'Angekommen: Läufe, in denen die Armee die Mission erreicht hat (bei der Kampagnen-Armee kann ein Lauf davor scheitern). Nur diese zählen für die Quoten.',
} as const;

/** The status words, in one place; colours and icons are in status.ts. */
export const STATUS_WORDS = { ok: 'im Ziel', tooHard: 'zu schwer', tooEasy: 'zu leicht', unsure: 'unsicher', fewArrived: 'zu wenige angekommen', noData: 'keine Daten' } as const;

export const STATUS_HELP = {
  ok: 'Siegquote und Niedergestreckte liegen im Korridor.',
  tooHard: 'Die Siegquote liegt unter dem Korridor oder es fallen zu viele Figuren.',
  tooEasy: 'Die Siegquote liegt über dem Korridor oder es fällt kaum jemand.',
  unsure: 'Im Korridor, aber das Unsicherheitsintervall der Siegquote schneidet eine Grenze: mehr Läufe nötig.',
  fewArrived: 'Zu wenige Läufe haben die Mission erreicht (die Armee scheiterte vorher). Die Quote zählt nur die Überlebenden und sagt wenig über die Mission: keine Ampel.',
  noData: 'Kein Lauf hat die Mission erreicht.',
} as const;

/** The criterion that decided a too hard / too easy verdict, in short words (appended to the status word). */
export const REASON_WORDS = {
  'win:low': 'niedrige Siegquote',
  'downs:high': 'viele Niedergestreckte',
  'win:high': 'hohe Siegquote',
  'downs:low': 'kaum Niedergestreckte',
} as const;

/** Finding flags of a cell verdict in words. */
export const FLAG_TEXT: Record<string, string> = {
  'win:low': 'Siegquote unter dem Korridor',
  'win:high': 'Siegquote über dem Korridor',
  'downs:low': 'Zu wenige Niedergestreckte (die Mission fordert die Truppe kaum)',
  'downs:high': 'Zu viele Niedergestreckte je Lauf',
  'lordDown:high': 'Ein Lord fällt in zu vielen gewonnenen Läufen (knapp gewonnen)',
  timeouts: 'Läufe ohne Ergebnis (Rundengrenze oder Befehlsgrenze erreicht)',
  'arrival:low': 'Zu wenige Läufe haben die Mission erreicht',
  'win:uncertain': 'Unsicher: das Intervall der Siegquote schneidet eine Korridor-Grenze',
  'level:low': 'Armee-Stufe deutlich unter der erwarteten Stufe',
  'level:high': 'Armee-Stufe deutlich über der erwarteten Stufe',
  'level:aboveCap': 'Die künstliche Armee wurde auf die Stufengrenze des Akts begrenzt',
  'level:belowUnit': 'Eine Figur der Truppe hat schon mehr als die verlangte Stufe',
};

export const OUTCOME_WORDS = { victory: 'Sieg', defeat: 'Niederlage', timeout: 'Zeitgrenze', notArrived: 'nicht angekommen' } as const;

/** The engine's `defeatReason`: a unit id (a must-survive unit fell), `turns` / `timeout` or `company`. Shared by the cell drawer and the why view. */
const KNOWN_UNIT_NAMES: Record<string, string> = { avatar: 'Rhen' };
export function defeatReasonText(reason: string, unitName?: (id: string) => string | undefined): string {
  if (reason === 'turns' || reason === 'timeout') return 'Rundengrenze erreicht';
  if (reason === 'company') return 'ganze Truppe gefallen';
  if (reason === 'defeat') return 'Niederlage';
  const id = reason.replace(/^unit_dies:/, '');
  return `${unitName?.(id) ?? KNOWN_UNIT_NAMES[id] ?? id} gefallen (muss überleben)`;
}

export const SIDE_NAMES: Record<string, string> = {
  s_villages: 'Dörfer besucht',
  villages: 'Dörfer besucht',
  s_fast: 'schnell fertig',
  fast: 'schnell fertig',
  s_clean: 'ohne Niedergestreckte',
  s_nodowns: 'ohne Niedergestreckte',
  s_chests: 'Truhen geöffnet',
};

/** German word for a side-objective id (falls back to the id without the `s_` prefix). */
export const sideName = (id: string): string => SIDE_NAMES[id] ?? id.replace(/^s_/, '');

/** German name of an army label (`armyLabel` in src/lab/balanceSpec.ts): `campaign`, `campaign:<profile>`, `chain`, `fresh`; `E+1` / `L5` stay. */
export function armyName(id: string): string {
  if (id === 'campaign') return 'Kampagnen-Armee';
  if (id.startsWith('campaign:')) return `Kampagnen-Armee (${id.slice(9)})`;
  if (id.startsWith('chain')) return `Kettenarmee${id.slice(5)}`;
  if (id === 'fresh') return 'frische Truppe';
  return id;
}

export const OBJECT_STATES: Record<string, string> = { closed: 'geschlossen', open: 'offen', opened: 'geöffnet', visited: 'besucht', unvisited: 'nicht besucht', intact: 'unversehrt', burning: 'brennt', destroyed: 'zerstört' };
