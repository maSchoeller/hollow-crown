/**
 * Balancing lab: the protocol text. Pure functions that turn commands, events and AI decisions into short German lines for the
 * developer ("Rhen (Stufe 2) trifft Bandit h3: 7 Schaden ..."). A dev tool, so the sentences live here and not in the locale
 * files; names of units, classes, items, skills and terrain come from the content's German locale through the context.
 * Browser-safe: imports only core types.
 *
 * Every event type, command type and action kind has a case in an exhaustive switch: a new one fails the typecheck here.
 */
import { isMistake, type Action, type AiDecision, BattleUnit, Command, DefeatDef, GameEvent, ObjectiveDef, Pos, SideObjectiveDef } from '../core';

export { isMistake };

// ---------------------------------------------------------------------------------------------------------------------------------
// The sentence table. `{name}` is replaced by the variable of that name.
// ---------------------------------------------------------------------------------------------------------------------------------

export const SENTENCES = {
  // events
  moved: '{u} zieht nach {to} ({n} {fields})',
  movedStay: '{u} bleibt auf {to}',
  ambush: '{u} läuft bei {at} in einen Hinterhalt von {by}; der Zug ist vorbei',
  combat: '{a} greift {d} an{weapon}',
  strikeHit: '{a} trifft {d}: {dmg} Schaden{notes}, {d} hat {hp}/{max} LP',
  strikeMiss: '{a} verfehlt {d}{notes}',
  status: '{u} ist jetzt {status}',
  statusOff: '{u} ist nicht mehr {status}',
  knockback: '{u} wird von {from} nach {to} zurückgestoßen',
  knockbackBlocked: '{u} wird bei {from} zurückgestoßen, der Weg ist versperrt',
  terrain: '{at}: {terrain} ({cause})',
  damage: '{u} erleidet {amount} Schaden durch {cause}, {hp}/{max} LP',
  trapSet: '{u} legt eine Falle auf {at}',
  trapRemoved: '{u} nimmt die Falle auf {at} zurück',
  trapTriggered: '{u} löst eine Falle auf {at} aus: {damage} Schaden',
  heal: '{u} wird um {amount} geheilt{by}, {hp}/{max} LP',
  downed: '{u} geht zu Boden',
  lastStand: '{u} bäumt sich auf (1 TP, der nächste tödliche Treffer verliert)',
  bleed: '{u} blutet aus ({turns}/{max})',
  died: '{u} stirbt',
  fled: '{u} flieht vom Feld{by}',
  retreated: '{u} zieht sich zurück',
  rescued: '{u} wird von {by} getragen',
  escaped: '{u} entkommt vom Feld',
  chronicle: '{u} erschlägt mit seiner Waffe den {kills}. Feind{epithet}',
  exp: '{u} erhält {amount} EP ({before} → {after}){capped}',
  levelUp: '{u} steigt auf Stufe {level} auf ({gains})',
  mastered: '{u} beherrscht jetzt {skill}',
  loot: '{u} erbeutet {item}{where}',
  lootDropped: 'Auf {at} bleibt {item} liegen',
  gold: 'Die Kompanie erhält {amount} Gold',
  material: 'Die Kompanie erhält {amount}x {id}',
  visited: '{u} besucht {object}',
  opened: '{u} öffnet {object}',
  stolen: '{u} stiehlt {item} von {target}',
  razed: '{u} reißt {object} nieder',
  recruited: '{u} schließt sich an{by}',
  dialogue: 'Gespräch: {id}',
  quote: '{u} ruft: {id}',
  spawned: '{u} erscheint{kind}{at}',
  phase: 'Runde {turn}: {team} am Zug',
  exhausted: '{u} ist erschöpft',
  refreshed: '{u} wird von {by} erfrischt',
  rally: '{u} sammelt {n} Verbündete',
  aim: '{u} zielt auf {target}',
  farRescue: '{u} rettet {target} aus der Ferne',
  cheer: '{u} feuert {target} an',
  cast: '{u} wirkt {element} auf {at}',
  support: 'Bindung {a} / {b}: +{points}',
  itemUsed: '{u} benutzt {item}{target}',
  equipped: '{u} rüstet {item} aus',
  seized: '{u} nimmt den Ort ein',
  objectiveDone: 'Nebenziel {id}: erfüllt',
  objectiveLost: 'Nebenziel {id}: verloren',
  objectiveChanged: 'Das Siegesziel wechselt in Phase {phase}',
  battleEnd: 'Kampfende: {outcome}{reason}',
  aiTurn: '{u} ist am Zug',
  aiIdle: '{u} ist am Zug und wartet',
  promoted: '{u} wird befördert zu {class}',

  // commands
  cmdMove: '{u} bewegt sich nach {to}',
  cmdPursue: '{u} setzt nach auf {to}',
  cmdTrade: '{u} tauscht mit {with}: {n} Gegenstände',
  cmdEquip: '{u} rüstet {item} in {slot} aus',
  cmdConvoy: '{u} am Tross{take}{put}',
  cmdEndPhase: 'Zug beendet, die Gegner sind dran',
  // act: `{u}` acts on `{to}`
  actWait: '{u} wartet auf {to}',
  actAttack: '{u} greift {t} von {to} aus an{weapon}',
  actStaff: '{u} heilt {t} von {to} aus',
  actItem: '{u} benutzt {item} auf {to}{t}',
  actVisit: '{u} besucht den Ort auf {to}',
  actChest: '{u} öffnet die Truhe auf {to}',
  actDoor: '{u} öffnet die Tür {object} von {to} aus',
  actLever: '{u} zieht den Hebel {object} von {to} aus',
  actRescue: '{u} trägt {t} von {to} aus fort',
  actTalk: '{u} spricht auf {to} mit {t}',
  actCommand: '{u} gibt {t} auf {to} ein Kommando',
  actRally: '{u} sammelt auf {to} die Truppe',
  actAim: '{u} zielt von {to} aus auf {t}',
  actFarRescue: '{u} rettet {t} von {to} aus der Ferne',
  actCheer: '{u} feuert auf {to} {t} an',
  actCast: '{u} wirkt von {to} aus auf {at}',
  actOpen: '{u} öffnet {object} auf {to}',
  actSteal: '{u} stiehlt von {t} auf {to}: {item}',
  actTrap: '{u} legt von {to} aus eine Falle auf {at}',
  actDisarm: '{u} nimmt von {to} aus die Falle auf {at} zurück',
  actBallista: '{u} feuert auf {to} die Balliste {object} auf {t}',
  actSeize: '{u} nimmt auf {to} den Ort ein',
  actEscape: '{u} flieht auf {to} vom Feld',

  // decisions
  decGoal: 'Grund: steht auf dem Zielfeld',
  decRescue: 'Grund: trägt einen gefallenen Verbündeten fort ({t})',
  decErrand: 'Grund: Besorgung ({note})',
  decLever: 'Grund: Hebel ({note})',
  decDoor: 'Grund: Tür öffnen ({note})',
  decHeal: 'Grund: trinkt einen Heiltrank',
  decAttack: 'Grund: bester Angriff auf {t}, Wert {score}',
  decAttackParts: 'Wert {score} = {parts}',
  decRejected: 'Alternativen: {list}',
  decApproach: 'Grund: geht ohne Angriff weiter ({note})',
  decWait: 'Grund: hält die Stellung ({note})',
  decTrap: 'Grund: legt eine Falle ({note})',
  decEndPhase: 'Grund: niemand ist mehr am Zug',
  decRejectedMistake: 'Bessere Pläne, die die Figur übergangen hat: {list}',
  decMistakeAttack: 'Fehlgriff: der Anfänger wählt einen schlechteren Plan als den besten',
  decMistakeMove: 'Fehlgriff: der Anfänger zieht auf ein beliebiges erreichbares Feld statt auf das beste',
  // decisions of the support track
  decStaff: 'Grund: heilt {t} mit dem Stab ({note})',
  decCast: 'Grund: wirkt Feuer auf eine Gruppe ({note})',
  decAim: 'Grund: zielt auf {t} aus dem Stand ({note})',
  decRally: 'Grund: sammelt die Gefährten, ein Kampf steht bevor ({note})',
  decCommand: 'Grund: gibt {t} einen weiteren Zug ({note})',
  decCheer: 'Grund: feuert {t} an ({note})',
  decPursue: 'Grund: setzt nach dem Angriff auf ein sichereres Feld nach ({note})',
  decGive: 'Grund: gibt {t} einen Heiltrank ({note})',
  decItem: 'Grund: setzt einen Gegenstand ein ({note})',
  // decisions and tags of the tactics track
  decPhase: 'Gemeinsamer Plan der Phase: {note}',
  tagFocus: 'Gemeinsames Ziel: die Gruppe konzentriert ihren Schaden auf {t}',
  tagFocusBy: 'Gemeinsames Ziel: Die Gruppe kann {t} in dieser Phase erledigen ({n} Figuren), den letzten Schlag führt {f}',
  tagFocusFirst: 'Handelt zuerst: kann {t} allein erledigen',
  tagFocusHurt: 'Zieht den Schaden auf einen bereits verletzten Gegner (kein Streuen)',
  tagDangerValue: 'Gefahr auf dem Feld: {v} (nach erwartetem Schaden)',
  tagDangerTop: 'Größte Gefahr dort: {f}',
  tagLethal: 'Auf diesem Feld könnten die Gegner die Figur zusammen töten: sie sucht das sicherste erreichbare Feld',
  tagTerrain: 'Gelände: wählt unter gleich nahen Feldern das mit dem besseren Gelände',
  tagDangerDamage: 'Gefahr: nach erwartetem Schaden bewertet statt nach der Zahl der Gegner',
  // tags of the guard track (knob guardWard)
  tagGuardKill: 'Wache: schlägt mit den anderen einen Gegner nieder, der einen Schützling treffen kann',
  tagGuardWeaken: 'Wache: schwächt einen Gegner, der einen Schützling treffen kann',
  tagGuardBlock: 'Wache: besetzt ein freies Angriffsfeld auf einen Schützling',
  tagGuardPost: 'Wache: bleibt auf dem Feld, das einen Gegner vom Schützling fernhält',
  // decisions and tags of the side-objective track
  decSide: 'Nebenziel: {note}',
  tagSide: 'Nebenziel „{id}“ bestimmt diesen Zug',
  tagSideVillage: 'Nebenziel „{id}“: geht zum Dorf, um es zu besuchen',
  tagSideChest: 'Nebenziel „{id}“: geht zur Truhe für das Nebenziel',
  tagSideRecruit: 'Nebenziel „{id}“: sucht das Gespräch, um den Gegner anzuwerben',
  tagSideCareful: 'Nebenziel „{id}“: spielt vorsichtiger (früher Rückzug und Heiltrank), damit niemand zu Boden geht',
  tagSideRush: 'Nebenziel „{id}“: drängt auf Tempo, weil das Rundenlimit näher rückt (riskiert mehr, lässt Besorgungen liegen)',
  tagSideWard: 'Nebenziel „{id}“: bleibt beim Schützling und stellt sich den Gegnern in seiner Nähe',
  tagSideKill: 'Nebenziel „{id}“: greift den Boss mit der geforderten Waffe an',
  tagSideHold: 'Nebenziel „{id}“: spart den letzten Schlag auf den Boss für die geforderte Waffe auf',
  tagSideLost: 'Nebenziel „{id}“ ist verloren oder aufgegeben, ab hier spielt die Figur ohne Rücksicht darauf',

  // objectives (the map's goals)
  goalRout: 'Besiege alle Gegner',
  goalBoss: 'Besiege {u}',
  goalReach: 'Erreiche {area}',
  goalSeize: 'Nimm {area} ein',
  goalDefend: 'Beschütze {u} {turns} Runden lang',
  goalSurvive: 'Überlebe {turns} Runden{then}',
  goalSurviveThen: ', danach: {goal}',
  goalEscape: 'Fliehe über {area} ({min} Einheit{pl})',
  goalEscort: 'Geleite {u} nach {area}',
  goalTreasure: 'Öffne alle Truhen ({chests}) in {turns} Runden',
  defeatUnit: 'Niederlage, wenn {u} fällt',
  defeatTurns: 'Niederlage nach {turns} Runden',
  sideVillages: 'Besuche alle Dörfer',
  sideNoDowns: 'Niemand geht zu Boden',
  sideTurns: 'Gewinne in {turns} Runden',
  sideKillWith: 'Besiege mit {weapon} (Boss)',
  sideRecruit: 'Wirb {u} an',
  sideChests: 'Öffne alle Truhen',
  sideProtect: 'Beschütze {u}',
} as const;

type SentenceKey = keyof typeof SENTENCES;

/** Words the sentences use for fixed ids. */
const WORDS = {
  status: { burning: 'in Brand', wet: 'nass', slowed: 'verlangsamt', knockback: 'zurückgestoßen' } as Record<string, string>,
  element: { fire: 'Feuer', wind: 'Wind', earth: 'Erde', water: 'Wasser', light: 'Licht', dark: 'Dunkel' } as Record<string, string>,
  team: { player: 'Spieler', enemy: 'Gegner', other: 'Dritte' } as Record<string, string>,
  terrainCause: {
    ignite: 'entzündet',
    spread: 'Feuer breitet sich aus',
    burnout: 'ausgebrannt',
    extinguish: 'gelöscht',
    rockwall: 'Felswand',
    raze: 'niedergerissen',
    event: 'Ereignis',
  } as Record<string, string>,
  damageCause: { burn: 'Brand', fire: 'Feuer', item: 'einen Gegenstand', trap: 'eine Falle' } as Record<string, string>,
  healCause: { staff: 'Stab', item: 'Gegenstand', terrain: 'Gelände', skill: 'Fähigkeit' } as Record<string, string>,
  stat: { hp: 'LP', str: 'Str', mag: 'Mag', skl: 'Ges', spd: 'Tmp', lck: 'Glk', def: 'Abw', res: 'Res' } as Record<string, string>,
  outcome: { victory: 'Sieg', defeat: 'Niederlage' } as Record<string, string>,
  part: {
    dealt: 'Schaden',
    kill: 'Abschuss',
    counter: 'Gegenschlag',
    healer: 'Heiler',
    lowestHp: 'wenig LP',
    objective: 'Ziel',
    grudge: 'Groll',
    downed: 'am Boden',
    terrain: 'Gelände',
    highGround: 'Höhe',
    dangerAware: 'Vorsicht',
    threat: 'Gefahr',
  } as Record<string, string>,
} as const;

// ---------------------------------------------------------------------------------------------------------------------------------
// Context
// ---------------------------------------------------------------------------------------------------------------------------------

/** What the protocol needs to know about a unit at the moment of the line. */
export type UnitView = Pick<BattleUnit, 'uid' | 'id' | 'nameKey' | 'classId' | 'level' | 'team' | 'generic' | 'hp'> & { name?: string };

/** Who is who, and the German texts. The recorder builds one from the battle states and the content's locale. */
export interface DescribeContext {
  /** the unit of a uid at the moment of the line (undefined = unknown) */
  unit(uid: string): UnitView | undefined;
  /** max HP of the unit (undefined = unknown, the line then shows the HP alone) */
  maxHp(uid: string): number | undefined;
  /** a German text by locale key (`class.soldier.name`), undefined = no such key */
  text(key: string): string | undefined;
  /** the item definition id of an item uid (events and commands name items by uid); undefined = unknown, the id is shown as it is */
  itemDef?(uid: string): string | undefined;
  /** what the map object of an id is (`village` at (14,2)); undefined = unknown, the id is shown as it is */
  object?(id: string): { type: string; at: Pos } | undefined;
  /** the first line of a scene, German (undefined = unknown, the scene id is shown as it is) */
  scene?(id: string): string | undefined;
}

function fill(key: SentenceKey, vars: Record<string, string | number>): string {
  return SENTENCES[key].replace(/\{(\w+)\}/g, (_m, k: string) => String(vars[k] ?? ''));
}

const pos = (p: Pos): string => `(${p[0]},${p[1]})`;

const OBJECT_WORDS: Record<string, string> = { village: 'das Dorf', chest: 'die Truhe', door: 'die Tür', lever: 'der Hebel', gate: 'das Tor', house: 'das Haus', shrine: 'der Schrein' };

/** A map object as the protocol writes it: `das Dorf (14,2)`; the id when the context does not know it. */
export function objectLabel(ctx: DescribeContext, id: string): string {
  const o = ctx.object?.(id);
  return o ? `${OBJECT_WORDS[o.type] ?? o.type} ${pos(o.at)}` : id;
}

/** `scn.m1_1.tutorial_triangle` → its first line in quotes, cut short; the id when the scene is unknown. */
export function sceneLabel(ctx: DescribeContext, id: string): string {
  const t = ctx.scene?.(id);
  return t ? `„${t.length > 70 ? `${t.slice(0, 67)}...` : t}“` : id;
}

/** Notes of the support track (`autoSupport.ts`) in German; `undefined` for any other note. */
const STATUS_DE: Record<string, string> = { burning: 'brennend', slowed: 'verlangsamt' };
const SUPPORT_NOTES: Array<[RegExp, (m: RegExpExecArray) => string]> = [
  [/^hp (\d+)% < (\d+)%, heals (\d+)$/, (m) => `LP ${m[1]} % unter der Schwelle von ${m[2]} %, stellt ${m[3]} LP her`],
  [/^fire net=(\d+) at (\d+),(\d+)$/, (m) => `auf (${m[2]},${m[3]}): ${m[1]} Gegner mehr als Gefährten im Brandbereich`],
  [/^better hit$/, () => 'das Ziel wäre auch so erreichbar, Zielen erhöht die Trefferchance'],
  [/^beyond range$/, () => 'das Ziel liegt jenseits der normalen Reichweite, Zielen reicht weiter'],
  [/^allies (\d+)$/, (m) => `${m[1]} Gefährten in Reichweite, Schadens- und Trefferbonus bis zum Ende der Gegnerphase`],
  [/^ally score (\d+)$/, (m) => `sein nächster Angriff hat den Wert ${m[1]}`],
  [/^score (\d+)(?:, second (.+))?$/, (m) => `bester kommender Angriff hat den Wert ${m[1]}${m[2] ? `, als Zweiter ${m[2]}` : ''}`],
  [/^danger (\d+) -> (\d+)$/, (m) => `Gefahr ${m[1]} auf ${m[2]}`],
  [/^bomb kills hp (\d+)$/, (m) => `Brandbombe tötet sicher (Gegner hat ${m[1]} LP)`],
  [/^cure (\w+)$/, (m) => `heilt den Zustand ${STATUS_DE[m[1]!] ?? m[1]}`],
];
function supportNote(note: string): string | undefined {
  for (const [re, f] of SUPPORT_NOTES) {
    const m = re.exec(note);
    if (m) return f(m);
  }
  return undefined;
}

/** Known AI notes (`AiDecision.note`) in German; any other note stays as the AI wrote it. */
export function germanNote(note: string): string {
  const why: Record<string, string> = { goal: 'dem Ziel', errands: 'den Besorgungen', locks: 'den Schlössern', ward: 'dem Schützling', 'downed ally': 'dem gefallenen Gefährten', treasure: 'dem Schatz', enemies: 'den Feinden' };
  const rules: Array<[RegExp, (m: RegExpExecArray) => string]> = [
    [/^towards (.+?), maxDanger (\w+)((?:, siege)?)(?:, trap at (\d+),(\d+))?$/, (m) => `auf dem Weg zu ${why[m[1]!] ?? m[1]}, Gefahrengrenze ${m[2] === 'inf' ? 'unbegrenzt' : m[2]}${m[3] ? ', Belagerung' : ''}${m[4] ? `, Falle auf (${m[4]},${m[5]})` : ''}`],
    [/^hp (\d+)% < (\d+)%$/, (m) => `LP ${m[1]} % unter der Schwelle von ${m[2]} %`],
    [/^gate (.+)$/, (m) => `Tor ${m[1]}`],
    [/^opens door (.+)$/, (m) => `öffnet die Tür ${m[1]}`],
    [/^hold line post$/, () => 'Posten an der Linie'],
    [/^behind the line$/, () => 'hinter der Linie'],
    [/^escort leads to exit$/, () => 'führt den Schützling zum Ausgang'],
    [/^escort returns to the npc$/, () => 'kehrt zum Schützling zurück'],
    [/^(\w+) danger=(\d+)$/, (m) => `${m[1]}, Gefahr ${m[2]}`],
  ];
  for (const [re, f] of rules) {
    const m = re.exec(note);
    if (m) return f(m);
  }
  return supportNote(note) ?? note;
}

/** The name of a unit as the protocol writes it: its own name, generic units with their id (`Bandit h3`). */
export function unitLabel(ctx: DescribeContext, uid: string | undefined): string {
  if (!uid) return '?';
  const u = ctx.unit(uid);
  if (!u) return uid;
  const base = u.name ?? ctx.text(u.nameKey) ?? ctx.text(`class.${u.classId}.name`) ?? u.classId;
  // generic map units share their name: a short id (h3, r54) tells them apart
  return u.generic && /^[a-z]{1,2}\d+$/.test(u.id) && !base.endsWith(u.id) ? `${base} ${u.id}` : base;
}

/** The header line of a foe's frame: it is at turn, and waits when nothing happened. */
export const describeTurnHeader = (ctx: DescribeContext, uid: string, idle: boolean): string => fill(idle ? 'aiIdle' : 'aiTurn', { u: unitLabel(ctx, uid) });

const withLevel = (ctx: DescribeContext, uid: string): string => {
  const u = ctx.unit(uid);
  return u && u.team === 'player' ? `${unitLabel(ctx, uid)} (Stufe ${u.level})` : unitLabel(ctx, uid);
};

const itemLabel = (ctx: DescribeContext, ref: string | undefined): string => {
  if (!ref) return '?';
  const def = ctx.itemDef?.(ref) ?? ref;
  return ctx.text(`item.${def}.name`) ?? def;
};
const skillLabel = (ctx: DescribeContext, id: string): string => ctx.text(`skill.${id}.name`) ?? id;
const terrainLabel = (ctx: DescribeContext, id: string): string => ctx.text(`terrain.${id}`) ?? id;
const hpOf = (ctx: DescribeContext, uid: string, hp: number): { hp: number; max: string } => ({ hp, max: String(ctx.maxHp(uid) ?? '?') });

const exhaustive = (x: never): never => {
  throw new Error(`describe: unhandled ${JSON.stringify(x)}`);
};

// ---------------------------------------------------------------------------------------------------------------------------------
// Events
// ---------------------------------------------------------------------------------------------------------------------------------

/** One line for an event; `null` for events that carry no line of their own (`combatEnd`). Strikes are not indented here, see `describeEvents`. */
export function describeEvent(e: GameEvent, ctx: DescribeContext): string | null {
  const u = (id: string) => unitLabel(ctx, id);
  switch (e.t) {
    case 'moved': {
      const to = e.path[e.path.length - 1];
      return !to || e.path.length < 2 ? fill('movedStay', { u: u(e.unit), to: to ? pos(to) : '?' }) : fill('moved', { u: u(e.unit), to: pos(to), n: e.path.length - 1, fields: e.path.length === 2 ? 'Feld' : 'Felder' });
    }
    case 'ambush':
      return fill('ambush', { u: u(e.unit), at: pos(e.at), by: u(e.by) });
    case 'combat':
      return fill('combat', { a: withLevel(ctx, e.attacker), d: u(e.defender), weapon: e.weapon ? ` (${itemLabel(ctx, e.weapon)})` : '' });
    case 'strike': {
      const notes = [
        e.crit && e.hit ? 'Krit' : '',
        e.tandem ? 'Tandem' : '',
        e.guarded ? `gedeckt von ${u(e.guarded)}` : '',
        e.skill ? skillLabel(ctx, e.skill) : '',
        e.element ? (WORDS.element[e.element] ?? e.element) : '',
        e.magic ? 'Magie' : e.ranged ? 'Fernkampf' : '',
      ].filter(Boolean);
      const tail = notes.length ? ` (${notes.join(', ')})` : '';
      if (!e.hit) return fill('strikeMiss', { a: u(e.attacker), d: u(e.defender), notes: tail });
      return fill('strikeHit', { a: u(e.attacker), d: u(e.defender), dmg: e.dmg, notes: tail, ...hpOf(ctx, e.defender, e.hpAfter) });
    }
    case 'combatEnd':
      return null;
    case 'status':
      return fill(e.on ? 'status' : 'statusOff', { u: u(e.unit), status: WORDS.status[e.status] ?? e.status });
    case 'knockback':
      return fill(e.blocked ? 'knockbackBlocked' : 'knockback', { u: u(e.unit), from: pos(e.from), to: pos(e.to) });
    case 'terrain':
      return fill('terrain', { at: pos(e.at), terrain: terrainLabel(ctx, e.terrain), cause: WORDS.terrainCause[e.cause] ?? e.cause });
    case 'damage':
      return fill('damage', { u: u(e.unit), amount: e.amount, cause: WORDS.damageCause[e.cause] ?? e.cause, ...hpOf(ctx, e.unit, e.hpAfter) });
    case 'trapSet':
      return fill('trapSet', { u: u(e.unit), at: pos(e.at) });
    case 'trapRemoved':
      return fill('trapRemoved', { u: u(e.unit), at: pos(e.at) });
    case 'trapTriggered':
      return fill('trapTriggered', { u: u(e.unit), at: pos(e.at), damage: e.damage });
    case 'heal':
      return fill('heal', { u: u(e.unit), amount: e.amount, by: e.by ? ` von ${u(e.by)} (${WORDS.healCause[e.cause] ?? e.cause})` : ` (${WORDS.healCause[e.cause] ?? e.cause})`, ...hpOf(ctx, e.unit, e.hpAfter) });
    case 'downed':
      return fill('downed', { u: u(e.unit) });
    case 'lastStand':
      return fill('lastStand', { u: u(e.unit) });
    case 'bleed':
      return fill('bleed', { u: u(e.unit), turns: e.turns, max: e.max });
    case 'died':
      return fill('died', { u: u(e.unit) });
    case 'fled':
      return fill('fled', { u: u(e.unit), by: e.by ? `, vertrieben von ${u(e.by)}` : '' });
    case 'retreated':
      return fill('retreated', { u: u(e.unit) });
    case 'rescued':
      return fill('rescued', { u: u(e.unit), by: u(e.by) });
    case 'escaped':
      return fill('escaped', { u: u(e.unit) });
    case 'chronicle':
      return fill('chronicle', { u: u(e.unit), kills: e.kills, epithet: e.epithet ? ' (verdient einen Beinamen)' : '' });
    case 'exp':
      return fill('exp', { u: u(e.unit), amount: e.amount, before: e.before, after: e.after, capped: e.capped ? ', Stufengrenze' : '' });
    case 'levelUp': {
      const gains = Object.entries(e.gains)
        .filter(([, v]) => v)
        .map(([k, v]) => `${WORDS.stat[k] ?? k} +${v}`)
        .join(', ');
      return fill('levelUp', { u: u(e.unit), level: e.level, gains: gains || 'ohne Zuwachs' });
    }
    case 'mastered':
      return fill('mastered', { u: u(e.unit), skill: skillLabel(ctx, e.skill) });
    case 'loot':
      return fill('loot', { u: u(e.unit), item: itemLabel(ctx, e.item.def), where: e.toConvoy ? ' (in den Tross)' : '' });
    case 'lootDropped':
      return fill('lootDropped', { at: pos(e.at), item: itemLabel(ctx, e.item.def) });
    case 'gold':
      return fill('gold', { amount: e.amount });
    case 'material':
      return fill('material', { amount: e.amount, id: e.id });
    case 'visited':
      return fill('visited', { u: u(e.unit), object: objectLabel(ctx, e.object) });
    case 'opened':
      return fill('opened', { u: u(e.unit), object: objectLabel(ctx, e.object) });
    case 'stolen':
      return fill('stolen', { u: u(e.unit), item: itemLabel(ctx, e.item.def), target: u(e.target) });
    case 'razed':
      return fill('razed', { u: u(e.unit), object: objectLabel(ctx, e.object) });
    case 'recruited':
      return fill('recruited', { u: u(e.unit), by: e.by ? ` (durch ${u(e.by)})` : '' });
    case 'dialogue':
      return fill('dialogue', { id: sceneLabel(ctx, e.id) });
    case 'quote':
      return fill('quote', { u: u(e.unit), id: e.id });
    case 'spawned':
      return fill('spawned', { u: u(e.unit), kind: e.reinforcement ? ' (Verstärkung)' : '', at: e.at ? ` auf ${pos(e.at)}` : '' });
    case 'phase':
      return fill('phase', { turn: e.turn, team: WORDS.team[e.phase] ?? e.phase });
    case 'exhausted':
      return fill('exhausted', { u: u(e.unit) });
    case 'refreshed':
      return fill('refreshed', { u: u(e.unit), by: u(e.by) });
    case 'rally':
      return fill('rally', { u: u(e.unit), n: e.affected.length });
    case 'classAction':
      return e.action === 'cast'
        ? fill('cast', { u: u(e.unit), element: WORDS.element[e.element] ?? e.element, at: pos(e.at) })
        : fill(e.action, { u: u(e.unit), target: u(e.target) });
    case 'support':
      return fill('support', { a: u(e.a), b: u(e.b), points: e.points });
    case 'itemUsed':
      return fill('itemUsed', { u: u(e.unit), item: itemLabel(ctx, e.item), target: e.target ? ` auf ${u(e.target)}` : '' });
    case 'equipped':
      return fill('equipped', { u: u(e.unit), item: itemLabel(ctx, e.item) });
    case 'seized':
      return fill('seized', { u: u(e.unit) });
    case 'objective':
      return fill(e.done ? 'objectiveDone' : 'objectiveLost', { id: e.id });
    case 'objectiveChanged':
      return fill('objectiveChanged', { phase: e.phase });
    case 'battleEnd':
      return fill('battleEnd', { outcome: WORDS.outcome[e.outcome] ?? e.outcome, reason: e.reason ? ` (${defeatReasonLabel(ctx, e.reason)})` : '' });
    case 'aiTurn':
      return fill('aiTurn', { u: u(e.unit) });
    case 'promoted':
      return fill('promoted', { u: u(e.unit), class: ctx.text(`class.${e.classId}.name`) ?? e.classId });
    default:
      return exhaustive(e);
  }
}

/**
 * The lines of a list of events in order. Blows between `combat` and `combatEnd` are indented by two spaces; events without a line
 * (`combatEnd`) are left out. `aiTurn` is left out too when `skipAiTurn` (the recorder writes it as the frame's header); `skip` leaves
 * out more types (the recorder drops `exhausted`, which follows every action).
 */
export function describeEvents(events: readonly GameEvent[], ctx: DescribeContext, opts: { skipAiTurn?: boolean; skip?: ReadonlySet<GameEvent['t']> } = {}): string[] {
  const out: string[] = [];
  let depth = 0;
  for (const e of events) {
    if (e.t === 'aiTurn' && opts.skipAiTurn) continue;
    if (opts.skip?.has(e.t)) continue;
    if (e.t === 'combatEnd') {
      depth = 0;
      continue;
    }
    const line = describeEvent(e, ctx);
    if (line === null) continue;
    out.push(`${'  '.repeat(depth)}${line}`);
    if (e.t === 'combat') depth = 1;
  }
  return out;
}

// ---------------------------------------------------------------------------------------------------------------------------------
// Commands
// ---------------------------------------------------------------------------------------------------------------------------------

function describeAction(a: Action, unit: string, to: Pos, ctx: DescribeContext): string {
  const base = { u: unitLabel(ctx, unit), to: pos(to) };
  const t = (id: string | undefined) => unitLabel(ctx, id);
  switch (a.kind) {
    case 'wait':
      return fill('actWait', base);
    case 'attack':
      return fill('actAttack', { ...base, t: t(a.target), weapon: a.weapon ? ` mit ${itemLabel(ctx, a.weapon)}` : '' });
    case 'staff':
      return fill('actStaff', { ...base, t: t(a.target) });
    case 'item':
      return fill('actItem', { ...base, item: itemLabel(ctx, a.item), t: a.target ? ` (${t(a.target)})` : a.at ? ` (${pos(a.at)})` : '', to: a.at ? pos(a.at) : base.to });
    case 'visit':
      return fill('actVisit', base);
    case 'chest':
      return fill('actChest', base);
    case 'door':
      return fill('actDoor', { ...base, object: objectLabel(ctx, a.object) });
    case 'lever':
      return fill('actLever', { ...base, object: objectLabel(ctx, a.object) });
    case 'rescue':
      return fill('actRescue', { ...base, t: t(a.target) });
    case 'talk':
      return fill('actTalk', { ...base, t: t(a.target) });
    case 'command':
      return fill('actCommand', { ...base, t: t(a.target) });
    case 'rally':
      return fill('actRally', base);
    case 'aim':
      return fill('actAim', { ...base, t: t(a.target) });
    case 'farRescue':
      return fill('actFarRescue', { ...base, t: t(a.target) });
    case 'cheer':
      return fill('actCheer', { ...base, t: a.second ? `${t(a.target)} und ${t(a.second)}` : t(a.target) });
    case 'cast':
      return fill('actCast', { ...base, at: pos(a.at) });
    case 'open':
      return fill('actOpen', { ...base, object: a.object });
    case 'steal':
      return fill('actSteal', { ...base, t: t(a.target), item: itemLabel(ctx, a.item) });
    case 'trap':
      return fill('actTrap', { ...base, at: pos(a.at) });
    case 'disarm':
      return fill('actDisarm', { ...base, at: pos(a.at) });
    case 'ballista':
      return fill('actBallista', { ...base, object: a.object, t: t(a.target) });
    case 'seize':
      return fill('actSeize', base);
    case 'escape':
      return fill('actEscape', base);
    default:
      return exhaustive(a);
  }
}

/** One line for a command, e.g. "Rhen greift Bandit h3 von (4,5) aus an". */
export function describeCommand(c: Command, ctx: DescribeContext): string {
  switch (c.type) {
    case 'move':
      return fill('cmdMove', { u: unitLabel(ctx, c.unit), to: pos(c.to) });
    case 'pursue':
      return fill('cmdPursue', { u: unitLabel(ctx, c.unit), to: pos(c.to) });
    case 'act':
      return describeAction(c.action, c.unit, c.to, ctx);
    case 'trade':
      return fill('cmdTrade', { u: unitLabel(ctx, c.unit), with: unitLabel(ctx, c.with), n: c.ops.length });
    case 'equip':
      return fill('cmdEquip', { u: unitLabel(ctx, c.unit), item: c.item, slot: c.slot });
    case 'convoy':
      return fill('cmdConvoy', { u: unitLabel(ctx, c.unit), take: c.take ? `, nimmt ${c.take}` : '', put: c.put ? `, legt ${c.put} ab` : '' });
    case 'endPhase':
      return fill('cmdEndPhase', {});
    default:
      return exhaustive(c);
  }
}

// ---------------------------------------------------------------------------------------------------------------------------------
// Decisions of the player AI
// ---------------------------------------------------------------------------------------------------------------------------------

/** Lines for why the player AI chose a command: the reason, and for an attack the score broken down and the next-best plans. */
export function describeDecision(d: AiDecision, ctx: DescribeContext): string[] {
  const t = d.target ? unitLabel(ctx, d.target) : '?';
  const raw = d.note ?? '';
  const note = germanNote(raw);
  const score = d.score !== undefined ? Math.round(d.score * 10) / 10 : '?';
  const out: string[] = [];
  const mistake = isMistake(d);
  switch (d.kind) {
    case 'goal':
      out.push(fill('decGoal', {}));
      break;
    case 'rescue':
      out.push(fill('decRescue', { t }));
      break;
    case 'errand':
      out.push(fill('decErrand', { note }));
      break;
    case 'lever':
      out.push(fill('decLever', { note }));
      break;
    case 'door':
      out.push(fill('decDoor', { note }));
      break;
    case 'heal':
      out.push(fill('decHeal', {}));
      break;
    case 'attack':
      out.push(fill('decAttack', { t, score }));
      if (d.parts) {
        const parts = Object.entries(d.parts)
          .filter(([, v]) => Math.abs(v) >= 0.05)
          .sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))
          .map(([k, v]) => `${WORDS.part[k] ?? k} ${v >= 0 ? '+' : ''}${Math.round(v * 10) / 10}`)
          .join(', ');
        if (parts) out.push(fill('decAttackParts', { score, parts }));
      }
      if (d.rejected?.length)
        out.push(
          fill(mistake ? 'decRejectedMistake' : 'decRejected', {
            list: d.rejected
              .map((r) => {
                const a = r.action;
                const who = 'target' in a ? unitLabel(ctx, a.target) : a.kind;
                return `${who} von ${pos(r.to)} (${Math.round(r.score * 10) / 10})`;
              })
              .join('; '),
          }),
        );
      if (mistake) out.push(fill('decMistakeAttack', {}));
      else if (note) out.push(note);
      break;
    case 'approach':
      out.push(fill('decApproach', { note }));
      if (mistake) out.push(fill('decMistakeMove', {}));
      break;
    case 'wait':
      out.push(fill('decWait', { note }));
      break;
    case 'trap':
      out.push(fill('decTrap', { note }));
      break;
    case 'endPhase':
      out.push(fill('decEndPhase', {}));
      break;
    // support track
    case 'staff':
      out.push(fill('decStaff', { t, note }));
      break;
    case 'cast':
      out.push(fill('decCast', { note }));
      break;
    case 'aim':
      out.push(fill('decAim', { t, note }));
      if (d.parts) {
        const parts = Object.entries(d.parts)
          .filter(([, v]) => Math.abs(v) >= 0.05)
          .sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))
          .map(([k, v]) => `${WORDS.part[k] ?? k} ${v >= 0 ? '+' : ''}${Math.round(v * 10) / 10}`)
          .join(', ');
        if (parts) out.push(fill('decAttackParts', { score, parts }));
      }
      break;
    case 'rally':
      out.push(fill('decRally', { note }));
      break;
    case 'command':
      out.push(fill('decCommand', { t, note }));
      break;
    case 'cheer':
      out.push(fill('decCheer', { t, note }));
      break;
    case 'pursue':
      out.push(fill('decPursue', { note }));
      break;
    case 'give':
      out.push(fill('decGive', { t, note }));
      break;
    case 'item':
      out.push(fill('decItem', { note }));
      break;
    // tactics track
    case 'phase':
      out.push(fill('decPhase', { note }));
      break;
    // side-objective track
    case 'side':
      out.push(fill('decSide', { note }));
      break;
    default:
      return exhaustive(d.kind);
  }
  // labels that ride on a decision (the tracks add theirs here); `mistake` is written by the kind above
  for (const tag of d.tags ?? []) {
    if (tag === 'focus') {
      // with `focus-by:<finisher>:<n>` the longer sentence says who finishes the target
      const by = (d.tags ?? []).find((x) => x.startsWith('focus-by:'));
      const [, fin, n] = by ? by.split(':') : [];
      out.push(by ? fill('tagFocusBy', { t, n: n ?? '?', f: fin === d.unit ? 'sie selbst' : unitLabel(ctx, fin) }) : fill('tagFocus', { t }));
    } else if (tag === 'focus-first') out.push(fill('tagFocusFirst', { t }));
    else if (tag === 'focus-hurt') out.push(fill('tagFocusHurt', {}));
    else if (tag.startsWith('danger:') && tag !== 'danger:damage') out.push(fill('tagDangerValue', { v: tag.slice(7) }));
    else if (tag.startsWith('danger-top:')) out.push(fill('tagDangerTop', { f: unitLabel(ctx, tag.slice(11)) }));
    else if (tag === 'guard:kill') out.push(fill('tagGuardKill', {}));
    else if (tag === 'guard:weaken') out.push(fill('tagGuardWeaken', {}));
    else if (tag === 'guard:block') out.push(fill('tagGuardBlock', {}));
    else if (tag === 'guard:post') out.push(fill('tagGuardPost', {}));
    else if (tag === 'lethal') out.push(fill('tagLethal', {}));
    else if (tag === 'terrain') out.push(fill('tagTerrain', {}));
    else if (tag === 'danger:damage') out.push(fill('tagDangerDamage', {}));
    else if (tag.startsWith('side:')) {
      // `side:<objective id>` or `side:<objective id>:<what>`
      const [id = '', what = ''] = tag.slice(5).split(':');
      const keys: Record<string, keyof typeof SENTENCES> = { village: 'tagSideVillage', chest: 'tagSideChest', recruit: 'tagSideRecruit', careful: 'tagSideCareful', rush: 'tagSideRush', ward: 'tagSideWard', kill: 'tagSideKill', hold: 'tagSideHold', lost: 'tagSideLost' };
      out.push(fill(keys[what] ?? 'tagSide', { id }));
    }
  }
  return out;
}

// ---------------------------------------------------------------------------------------------------------------------------------
// Goals of a map
// ---------------------------------------------------------------------------------------------------------------------------------

const area = (a: { rect: [number, number, number, number] } | { tiles: Pos[] }): string =>
  'rect' in a ? `${pos([a.rect[0], a.rect[1]])}-${pos([a.rect[2], a.rect[3]])}` : a.tiles.map(pos).join(' ');

/** The victory goal as a line. */
export function describeVictory(o: ObjectiveDef, ctx: DescribeContext): string {
  const u = (id: string) => unitLabel(ctx, id);
  switch (o.type) {
    case 'rout':
      return fill('goalRout', {});
    case 'boss':
      return fill('goalBoss', { u: u(o.unit) });
    case 'reach':
      return fill('goalReach', { area: area(o.area) });
    case 'seize':
      return fill('goalSeize', { area: area(o.area) });
    case 'defend':
      return fill('goalDefend', { u: u(o.unit), turns: o.turns });
    case 'survive':
      return fill('goalSurvive', { turns: o.turns, then: o.then ? fill('goalSurviveThen', { goal: describeVictory(o.then, ctx) }) : '' });
    case 'escape':
      return fill('goalEscape', { area: area(o.area), min: o.min ?? 1, pl: (o.min ?? 1) === 1 ? '' : 'en' });
    case 'escort':
      return fill('goalEscort', { u: u(o.unit), area: area(o.area) });
    case 'treasure':
      return fill('goalTreasure', { chests: o.chests.join(', '), turns: o.turns });
    default:
      return exhaustive(o);
  }
}

/** The reason of a lost battle (`avatar`, `unit_dies:avatar`, a unit id): the unit's name when the context knows it. */
export function defeatReasonLabel(ctx: DescribeContext, reason: string): string {
  const id = reason.replace(/^unit_dies:/, '');
  const u = ctx.unit(id);
  return u ? unitLabel(ctx, id) : reason;
}

export function describeDefeat(d: DefeatDef, ctx: DescribeContext): string {
  return d.type === 'unit_dies' ? fill('defeatUnit', { u: unitLabel(ctx, d.unit) }) : fill('defeatTurns', { turns: d.turns });
}

export function describeSide(s: SideObjectiveDef, ctx: DescribeContext): string {
  switch (s.type) {
    case 'visit_villages':
      return fill('sideVillages', {});
    case 'no_downs':
      return fill('sideNoDowns', {});
    case 'turn_limit':
      return fill('sideTurns', { turns: s.turns ?? '?' });
    case 'kill_with':
      return fill('sideKillWith', { weapon: s.weaponType ?? '?' });
    case 'recruit':
      return fill('sideRecruit', { u: s.unit ? unitLabel(ctx, s.unit) : '?' });
    case 'open_chests':
      return fill('sideChests', {});
    case 'protect_npc':
      return fill('sideProtect', { u: s.unit ? unitLabel(ctx, s.unit) : '?' });
    default:
      return exhaustive(s.type);
  }
}
