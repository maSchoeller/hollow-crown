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
  lordDown: 'Lord-Fall: Anteil der gewonnenen Läufe, in denen ein Lord (eine Figur der Niederlage-Bedingung) auf 0 Lebenspunkte fiel und erst später gerettet wurde. Knapp gewonnen.',
  reference: 'Durchschnittsspieler: die Referenz der Ampel. Standard-Kampf-KI, in der Heimat zwischen Anfänger und Standard (Heimsuchungen, Heiltränke, Aufwertungen zum Teil). Anfänger und Optimierer werden daneben gezeigt, färben die Ampel aber nicht.',
  power: 'Stärke: Lebenspunkte plus alle Werte (Stärke, Magie, Geschick, Tempo, Glück, Abwehr, Resistenz) der effektiven Figur: eine einfache, vergleichbare Zahl.',
  runs: 'Läufe: so oft wurde der Kampf mit anderen Zufallszahlen (Seeds) gespielt. Alle Zellen eines Laufs nutzen dieselben Seeds.',
  arrived: 'Angekommen: Läufe, in denen die Armee die Mission erreicht hat (bei der Kampagnen-Armee kann ein Lauf davor scheitern). Nur diese zählen für die Quoten.',
} as const;

/** The status words, in one place; colours and icons are in status.ts. */
export const STATUS_WORDS = { ok: 'im Ziel', tooHard: 'zu schwer', tooEasy: 'zu leicht', unsure: 'unsicher', noData: 'keine Daten' } as const;

export const STATUS_HELP = {
  ok: 'Siegquote und Niedergestreckte liegen im Korridor.',
  tooHard: 'Die Siegquote liegt unter dem Korridor oder es fallen zu viele Figuren.',
  tooEasy: 'Die Siegquote liegt über dem Korridor oder es fällt kaum jemand.',
  unsure: 'Im Korridor, aber das Unsicherheitsintervall der Siegquote schneidet eine Grenze: mehr Läufe nötig.',
  noData: 'Kein Lauf hat die Mission erreicht.',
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

export const DEFEAT_REASON: Record<string, string> = {
  timeout: 'Zeitgrenze erreicht',
  lord_down: 'Lord gefallen',
  all_down: 'Alle Figuren gefallen',
};
