/** Text of the Kampf view (watch one battle). Shared words (Siege, Ausfälle, Tote, Runden, Lauf, difficulties) are in `shared.ts`. */

const pluralOf = (n: number, one: string, many: string): string => (n === 1 ? one : many);

/** What a battle ended with, in the owner's words. */
export const KAMPF = {
  /** toolbar */
  toolbar: {
    back: (view: string): string => `Zurück zu ${view}`,
    mission: 'Mission',
    difficulty: 'Schwierigkeit',
    player: 'Spielertyp',
    run: 'Lauf',
  },

  /** the picker (empty state and toolbar) */
  picker: {
    title: 'Welchen Kampf möchtest du sehen?',
    text: 'Wähle Mission, Schwierigkeit und Spielertyp, dann einen Lauf. Verlorene Kämpfe stehen oben.',
    runs: 'Läufe',
    noRuns: 'In dieser Auswahl hat kein Lauf die Mission erreicht.',
    runTitle: (n: number): string => `Lauf ${n}`,
    downs: (n: number): string => (n === 1 ? '1 Ausfall' : `${n} Ausfälle`),
    runOption: (n: number, outcome: string): string => `Lauf ${n} · ${outcome}`,
    won: (turns: number): string => `gewonnen in Runde ${turns}`,
    lost: (turns: number): string => `verloren in Runde ${turns}`,
    timeout: (turns: number): string => `Zeitgrenze nach ${turns} Runden`,
    lostCount: (lost: number, all: number): string => `${lost} von ${all} ${pluralOf(all, 'Kampf', 'Kämpfen')} verloren`,
  },

  /** states */
  noRun: { title: 'Noch kein Lauf gespeichert', text: 'Ein Kampf wird aus einem gemessenen Lauf nachgespielt. Der erste Lauf rechnet die Missionen des ersten Akts.' },
  loadingRun: 'Lade den Lauf …',
  runMissing: (id: string): string => `Lauf „${id}“ nicht gefunden`,
  runMissingText: 'Wähle in Läufe einen gespeicherten Lauf.',
  noBattles: { title: 'Kein Kampf in diesem Lauf', text: 'In diesem Lauf hat keine Mission einen Kampf erreicht. Wähle in Läufe einen anderen Lauf.' },
  noBattle: { title: 'Diesen Kampf gibt es nicht', text: 'Für diese Auswahl hat kein Lauf die Mission erreicht. Wähle einen anderen Kampf.', action: 'Kampf wählen' },
  noBattleSeed: (run: number): string => `Lauf ${run} gibt es in dieser Auswahl nicht.`,
  recording: { title: 'Der Kampf wird nachgespielt …', text: 'Das dauert einige Sekunden.' },
  recordFailed: { title: 'Der Kampf konnte nicht nachgespielt werden', action: 'Anderen Kampf wählen' },

  /** the head */
  head: {
    won: (turns: number): string => `Gewonnen in Runde ${turns}`,
    lost: (turns: number): string => `Verloren in Runde ${turns}`,
    timeout: (turns: number): string => `Zeitgrenze nach ${turns} Runden`,
    /** under the sentence: which battle this is */
    where: (mission: string, difficulty: string, player: string, run: number): string => `${mission} · ${difficulty} · ${player} · Lauf ${run}`,
  },
  defeat: {
    turns: 'Die Rundengrenze war erreicht.',
    company: 'Die ganze Truppe ist gefallen.',
    unit: (name: string): string => `${name} ist gefallen.`,
  },

  /** the board */
  board: {
    label: (map: string, w: number, h: number): string => `Brett ${map}, ${w} mal ${h} Felder`,
    side: { player: 'Trupp', enemy: 'Gegner', other: 'Dritte' } as Record<string, string>,
    shape: { player: 'Kreis', enemy: 'Raute', other: 'Dreieck' } as Record<string, string>,
    unitLabel: (name: string, side: string, hp: number, max: number, state: string): string => `${name}, ${side}, ${hp} von ${max} Lebenspunkten${state ? `, ${state}` : ''}`,
    state: { ok: '', downed: 'am Boden', dead: 'gefallen', gone: 'nicht auf dem Brett' } as Record<string, string>,
    objects: { village: 'Dorf', chest: 'Truhe', door: 'Tür', lever: 'Hebel', ballista: 'Balliste' } as Record<string, string>,
    objectBadge: { village: 'D', chest: 'T', door: '|', lever: 'H', ballista: 'B' } as Record<string, string>,
    goal: 'Zielfeld',
  },

  /** the scrubber and its buttons */
  controls: {
    group: 'Abspielen',
    play: 'Abspielen',
    pause: 'Pause',
    back: 'Ein Schritt zurück',
    forward: 'Ein Schritt vor',
    scrubber: 'Verlauf des Kampfes',
    scrubberValue: (round: number, step: number, steps: number): string => `Runde ${round}, Schritt ${step} von ${steps}`,
    readout: (round: number, rounds: number): string => `Runde ${round} von ${rounds}`,
    keys: 'Pfeiltasten: ein Schritt · Umschalt: eine Runde · Leertaste: Abspielen',
    speed: 'Tempo',
    speedLabels: { 1: 'ruhig', 2: 'normal', 4: 'schnell' } as Record<number, string>,
  },

  /** the log */
  log: {
    title: 'Verlauf',
    round: 'Runde',
    event: 'Geschehen',
    noEvents: '(nichts passiert)',
    mistake: 'absichtlicher Fehlgriff',
    waiting: (n: number): string => (n === 1 ? 'Eine Figur wartet' : `${n} Figuren warten`),
  },

  /** the inspector */
  inspector: {
    battle: 'Der Kampf',
    metrics: { rounds: 'Runden', downs: 'Ausfälle', deaths: 'Tote', foes: 'Gegner am Ende' },
    nobody: 'Keine Figur gewählt. Wähle eine Figur auf dem Brett.',
    pickerHint: 'Wähle oben einen Lauf. Dann zeigt der Kampf seine Züge.',
    clear: 'Auswahl aufheben',
    unitLine: (cls: string, level: number, side: string): string => `${cls} · Stufe ${level} · ${side}`,
    hp: 'Lebenspunkte',
    at: 'Feld',
    state: 'Zustand',
    dealt: 'Schaden ausgeteilt',
    taken: 'Schaden erhalten',
    fine: 'steht',
    reasonTitle: 'Warum dieser Zug',
    reasonBy: (name: string): string => `${name} zieht so, weil:`,
    noReason: 'Gegner am Zug.',
    selectedNotActing: (name: string): string => `${name} ist in diesem Schritt nicht am Zug.`,
    showActor: 'Wer ist am Zug?',
  },

  /** disclosures (level three) */
  more: {
    howAi: 'Wie die KI gerechnet hat',
    howAiNone: 'Für diesen Schritt gibt es keine Rechnung.',
    parts: 'Bausteine der Wahl',
    lines: 'Was die KI noch abgewogen hat',
    who: 'Wer hat was getan',
    whoSummary: (n: number): string => `${n} Figuren`,
    losses: 'Wer ist gefallen',
    lossesSummary: (n: number): string => (n === 0 ? 'niemand' : n === 1 ? '1 Figur' : `${n} Figuren`),
    lossesNone: 'Niemand aus dem Trupp ist gefallen.',
    lossLine: (name: string, round: number, by: string | undefined, cause: string): string => `${name} in Runde ${round}${by ? ` durch ${by}` : ''} (${cause})`,
    lossDied: 'gestorben',
    lossDowned: 'am Boden',
    lossAfter: 'danach gestorben',
    legend: 'Zeichen',
    goals: 'Ziel und Nebenziele',
    sideDone: 'erfüllt',
    sideOpen: 'offen',
    goal: 'Ziel',
    sideTitle: 'Nebenziele',
  },
  causes: { strike: 'Schlag', burn: 'Brand', fire: 'Feuer', item: 'Gegenstand', trap: 'Falle', bleed: 'verblutet', unknown: 'unbekannt' } as Record<string, string>,
  fate: { downed: 'am Boden', died: 'gestorben', fled: 'geflohen', escaped: 'entkommen', retreated: 'zurückgezogen', rescued: 'gerettet' } as Record<string, string>,
  parts: {
    dealt: 'Schaden',
    kill: 'Abschuss',
    counter: 'Gegenschlag',
    healer: 'Heiler',
    lowestHp: 'wenig Lebenspunkte',
    objective: 'Ziel',
    grudge: 'Groll',
    downed: 'am Boden',
    terrain: 'Gelände',
    highGround: 'Höhe',
    dangerAware: 'Vorsicht',
    threat: 'Gefahr',
  } as Record<string, string>,
  legend: {
    player: 'Trupp: gefüllter Kreis',
    enemy: 'Gegner: Raute mit Rand',
    other: 'Dritte: Dreieck mit Rand',
    fallen: 'Kreuz: gefallen oder am Boden',
    acting: 'Ring: wer in diesem Schritt handelt',
    move: 'Pfeil: letzter Weg',
    attack: 'gestrichelt: Angriff, gepunktet: daneben',
    heal: 'dicke Linie: Heilung',
    goal: 'gestrichelter Rahmen: Zielfeld',
    blocked: 'schraffiert: unbetretbar',
  },
  terrain: { title: 'Gelände', blocked: 'unbetretbar', defence: 'Abwehr', avoid: 'Ausweichen', heal: 'Heilt' },
} as const;
