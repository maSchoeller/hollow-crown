/** German text of the three chart views (Stufen-Kurve, Strategien, Kampagne). Dev tool: not part of the game's locale files. */
import { num, pct } from '../format';

export const LEVEL_TEXT = {
  emptyText: (expected: number) =>
    `Die Kurve zeigt, bei welcher Armee-Stufe die Mission im Ziel liegt: eine künstliche Armee von Stufe ${Math.max(1, expected - 2)} bis ${expected + 3} spielt sie auf allen Schwierigkeiten.`,
};

export const STRATEGY_TEXT = {
  limitsTitle: 'Was der simulierte Spieler kann und was nicht',
  limitsLead: 'Alle Quoten hier sind nur so gut wie die Spieler-KI. Seit 2026-12-04 hat sie schaltbare Fähigkeiten (Reglerliste unter „Eigene Strategie“, Spalte „Durchschnitt“ zeigt die Stellung des Referenzspielers). Aus: die Standard-KI und „Durchschnitt ohne neue Fähigkeiten“, die nur mit Waffen angreifen, die Ballista nutzen, Heiltränke trinken, Truhen und Dörfer besorgen, Fallen legen und Gefallene bergen.',
  abilities: [
    'Stäbe heilen (Regler „Stäbe heilen“): eine Figur mit Heilstab heilt Gefährten unter der eingestellten Schwelle, vor dem Angriff. Anfänger und Durchschnitt tun das.',
    'Zauber, Zielen, Sammeln, Befehlen, Anfeuern (Regler „Feuerzauber“, „Zielen“, „Sammeln, Befehl, Anfeuern“): Elementaristen wirken Feuer, wenn mehr Gegner als Gefährten im Brandbereich stehen; Schützen zielen aus dem Stand; Hauptmann, Taktiker und Spielmann setzen ihre Unterstützung ein. Nur der Durchschnitt und der Optimierer.',
    'Nachsetzen, Gegenstände, Heiltrank weitergeben: nach einem Angriff auf ein sichereres Feld ziehen, Bomben nur bei sicherem Kill werfen, Heilsalbe gegen Brand und Verlangsamung, einem verletzten Nachbarn per Tausch einen Trank geben.',
    'Abgestimmtes Fokussieren (Regler „Gemeinsames Ziel“, 0 bis 1): pro Phase wird ein Plan gemacht, wer zuerst zieht und welches Ziel fällt; Durchschnitt 0,5, Optimierer 1.',
    'Gefahr nach erwartetem Schaden („Gefahr bemessen nach“) statt nach Zahl der Gegner, und Geländewahl beim Ziehen („Geländewahl“, 0 bis 1).',
    'Nebenziele („Nebenziele verfolgen“): Dörfer, Truhen, Rekrutierung, ohne Niedergestreckte, Zeitgrenze und Schutz-Aufträge werden gezielt angesteuert; ein verlorenes Nebenziel wird aufgegeben. „Töten mit“ ist eingebaut, aber ohne Karte nie geprüft.',
  ],
  limitsMissing: 'Weiterhin nicht abgebildet: Die KI sieht durch den Nebel (einzige bekannte Ausnahme, ein Mensch sieht weniger). Sie wählt nicht, wer in die Mission zieht und womit er ausgerüstet ist, das macht die Heimat-Heuristik. Stehlen, Entschärfen und der Tross (Waffen tauschen oder dem Tross entnehmen) bleiben ungenutzt; die Waffe für einen Angriff wählt sie aus dem, was sie trägt. Wasser-, Wind- und Erdzauber sowie Verbrauchsgegenstände wie Hastrolle bleiben ungenutzt; „Halten“ ist passiv. In der Kampagnen-Simulation darf der Spieler eine Mission mehrfach versuchen (bis zu 4), das macht sie leichter als für einen Menschen. Die Zahlen aller Regler sind Schätzwerte (balance.yaml, „simulation.player“), noch nicht an echten Spielern geeicht.',
  limitsFoot: 'Anfänger, Vorsichtig und Aggressiv sind keine echten Spielerprofile, sondern Reglerstellungen derselben KI (siehe „Eigene Strategie“). Ein echter Spieler kann mehr als jede dieser Strategien.',
  emptyText: 'Der Lauf enthält diese Mission nicht für alle Spieler. Wähle eine andere Mission oder Armee, oder rechne mehr Spieler.',
  summary: (ref: string, refWin: number, others: Array<{ name: string; win: number }>, diff: string, where: string) => {
    if (!others.length) return `${ref} gewinnt ${pct(refWin)} (${diff}, ${where}). Der Lauf enthält keinen weiteren Spieler zum Vergleichen.`;
    const best = others.reduce((a, b) => (b.win > a.win ? b : a));
    const worst = others.reduce((a, b) => (b.win < a.win ? b : a));
    return `${ref} gewinnt ${pct(refWin)} (${diff}, ${where}). Am besten schneidet ${best.name} ab (${pct(best.win)}), am schlechtesten ${worst.name} (${pct(worst.win)}). Der Abstand von ${num(Math.abs(best.win - worst.win) * 100, 0)} Prozentpunkten zeigt, wie stark das Spielergeschick die Mission bestimmt.`;
  },
  pairedHint:
    'Gepaarter Vergleich auf denselben Seeds: „+a / −b von n“ heißt, dieser Spieler gewann a Läufe, die die Referenz verlor, und verlor b Läufe, die die Referenz gewann (n = Läufe, die bei beiden ankamen). Weil die Zufallszahlen gleich sind, ist ein Unterschied mehr als Würfelglück; „besser“ oder „schlechter“ steht nur da, wenn a und b nach einem Vorzeichentest (p < 0,05) klar auseinanderliegen, sonst „kein klarer Unterschied“.',
  footnote:
    'Balken: Siegquote mit 95-%-Intervall vor dem Korridor der Schwierigkeit. Niedergestreckte, Lord gefallen, Runden (nur gewonnene Läufe), Zeitgrenze und Nebenziele sind Anteile oder Mittel über die angekommenen Läufe. Bei „alle Missionen zusammen“ sind die Läufe aller Missionen zusammengeworfen.',
  survivorNote: 'Siegquoten zählen nur Läufe, die die Mission erreicht haben. Bei der Kampagnen-Armee scheitern manche Läufe schon vorher; wer dort öfter scheitert (zum Beispiel ein Draufgänger), kommt mit einer ausgesuchten Auswahl an und wirkt dadurch besser. Darum steht der Anteil der nicht angekommenen Läufe neben jeder Quote.',
  customTitle: 'Eigene Strategie',
  customLead: 'Regler der Kampf-KI einstellen und neben den Profilen rechnen lassen (gleiche Seeds).',
  baseHint: 'Die Regler betreffen nur den Kampf. Wie der Spieler das Lager nutzt (Heimsuchungen, Heiltränke, Aufwertungen, Beförderung), kommt aus diesem Profil und bestimmt mit, welche Armee er mitbringt.',
  customCost: (nodes: number, players: number, runs: number) =>
    `${nodes * players} Zellen × ${runs} Läufe, jeder Spieler spielt die Kampagne bis zur Mission (mehrere Minuten; schon gerechnete Zellen kommen aus dem Zwischenspeicher).`,
};

export const CAMPAIGN_TEXT = {
  emptyTitle: 'Dieser Lauf zeigt keinen Weg durch einen Akt',
  noCampaign: (id: string) => `Der Lauf „${id}“ enthält keine Kampagnen-Armeen (Armee-Art „campaign“). Die Kampagnen-Ansicht braucht Zellen, in denen jeder Spieler seine eigene Armee mitbringt, über mehrere Story-Missionen.`,
  fewMissions: (n: number) => `Der Lauf deckt nur ${n} Story-Mission(en) mit Kampagnen-Armee ab; für einen Weg braucht es mindestens drei.`,
  runsNote: (runs: number, seed: number) => `${runs} Läufe je Mission, Seeds ${seed}–${seed + runs - 1}`,
  levelLead: (tol: number) => `Mittlere Stufe der stärksten Figuren, bevor der Kampf beginnt. Das grüne Band ist der erlaubte Bereich um die erwartete Stufe (±${num(tol)}); liegt eine Linie darüber oder darunter, ist die Armee für die Mission zu stark oder zu schwach.`,
  survivorNote: 'Alle Quoten zählen nur Läufe, die die Mission erreicht haben. Je weiter hinten die Mission liegt, desto mehr Läufe sind vorher gescheitert; die Überlebenden sind eine Auswahl. Wo viele fehlen, steht „zu wenige angekommen“ statt einer Ampel.',
  goldNote: 'Gold fehlt: Die Läufe zeichnen heute nur Stufe, Stärke und Ausrüstung der Armee auf, nicht das Gold vor der Mission. Es ist im Datenformat nicht vorgesehen.',
};
