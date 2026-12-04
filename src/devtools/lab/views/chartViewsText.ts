/** German text of the three chart views (Stufen-Kurve, Strategien, Kampagne). Dev tool: not part of the game's locale files. */
import { num, pct } from '../format';

export const LEVEL_TEXT = {
  emptyText: (expected: number) =>
    `Die Kurve zeigt, bei welcher Armee-Stufe die Mission im Ziel liegt: eine künstliche Armee von Stufe ${Math.max(1, expected - 2)} bis ${expected + 3} spielt sie auf allen Schwierigkeiten.`,
};

export const STRATEGY_TEXT = {
  limitsTitle: 'Was der simulierte Spieler heute nicht kann',
  limitsLead: 'Alle Quoten hier sind nur so gut wie die Spieler-KI. Sie spielt wie ein vorsichtiger Mensch mit diesen Einschränkungen (geprüft in src/core/ai/autoplay.ts):',
  limits: [
    'Keine Heilstäbe, Zauber und Klassenaktionen: Die KI greift mit Waffen an, nutzt die Ballista und trinkt Heiltränke. Stab, Zauber, Anfeuern, Sammeln, Befehlen, Zielen, Halten, Entschärfen, Stehlen und Tauschen setzt sie nie ein. Heiler können ihre Stärke dadurch nicht ausspielen.',
    'Kein abgestimmtes Fokussieren: Jede Figur wählt für sich das beste Ziel (Schaden, Todeschance, Gegenschlag, Gelände). Das ergibt oft, aber nicht planvoll, gemeinsamen Beschuss.',
    'Keine gezielten Nebenziele: Die KI jagt Truhen nur, wenn die Mission es verlangt (oder das Profil „Sammler“ es einstellt), und besucht Dörfer und Gespräche, weil sie ohnehin nützen. Alles andere (etwa schnell oder ohne Niedergestreckte siegen) gelingt nur nebenbei, die Quote ist eine Untergrenze.',
  ],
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
