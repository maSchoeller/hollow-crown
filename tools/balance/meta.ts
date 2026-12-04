/**
 * Balancing lab: what the UI needs to know about the content (`pnpm balance meta`, the dev API's `GET meta`): the missions, the player
 * profiles, the style sliders, the presets, the army sources. Reads the content once; the hashes are added by the caller.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';
import { loadedActs, nodeLevel, STANDARD_STYLE, type Difficulty, type GameData, type SimBattleStyle } from '../../src/core';
import type { ArmyKindInfo, LabMeta, MetaNode, MetaProfile, PatchOpInfo, PresetInfo, StyleKnob } from '../../src/lab/balanceApi';
import { parseExperiment, resolveExperiment } from '../../src/lab/balanceSpec';
import { loadContentWithOverrides } from '../simOverrides';

export const PRESET_DIR = join(dirname(fileURLToPath(import.meta.url)), 'presets');

/** What the content decides, without the hashes and limits (those belong to the server). */
export type ContentMeta = Omit<LabMeta, 'hashes' | 'limits'>;

const PROFILE_LABELS: Record<string, string> = {
  standard: 'Standard-KI',
  average: 'Durchschnittsspieler',
  novice: 'Anfänger',
  optimizer: 'Optimierer',
  cautious: 'Vorsichtig',
  aggressive: 'Draufgänger',
  collector: 'Sammler',
};

/** Sliders of a custom player: the fields of `SimBattleStyle` with ranges (the schema's bounds) and a German explanation. */
export const STYLE_KNOBS: Array<Omit<StyleKnob, 'default'>> = [
  { key: 'healBelow', label: 'Heiltrank ab', hint: 'Trinkt einen Heiltrank, sobald die Lebenspunkte unter diesen Anteil fallen.', type: 'number', min: 0, max: 100, step: 5 },
  { key: 'lowHp', label: 'Vorsicht ab', hint: 'Unter diesem Anteil der Lebenspunkte spielt die Figur sicher: keine bedrohten Felder, Angriffe nur mit Rückendeckung.', type: 'number', min: 0, max: 100, step: 5 },
  { key: 'dangerWeight', label: 'Gewicht der Bedrohung', hint: 'Faktor auf den Abzug für bedrohte Felder beim Angriff (1 = Standard, größer = ängstlicher).', type: 'number', min: 0, max: 4, step: 0.25 },
  { key: 'dangerShift', label: 'Bedrohung beim Ziehen', hint: 'Wie viel Bedrohung eine ziehende Figur annimmt (+ mutiger, − vorsichtiger).', type: 'number', min: -3, max: 4, step: 1 },
  { key: 'errandDanger', label: 'Bedrohung für Besorgungen', hint: 'Wie viel Bedrohung eine Figur für Dörfer, Gespräche und Truhen annimmt.', type: 'number', min: 0, max: 6, step: 1 },
  { key: 'chests', label: 'Alle Truhen jagen', hint: 'Sammelt jede Truhe der Karte, nicht nur die der Schatz-Missionen.', type: 'boolean', min: 0, max: 1, step: 1 },
  { key: 'mistakes', label: 'Fehlzüge', hint: 'Anteil der Züge, in denen eine schlechtere Wahl getroffen wird (0 = nie).', type: 'number', min: 0, max: 1, step: 0.05 },
  // Realismus-Schalter (Arbeit 2026-12-04): alle aus = die bisherige KI. Die Hinweise tragen den Satz "Noch ohne Wirkung", bis der Schalter eingebaut ist; wer ihn einbaut, streicht ihn.
  {
    key: 'finishDowned',
    label: 'Niedergestreckte',
    hint: 'Wie der Spieler mit gefallenen Gegnern umgeht. Ohne Wahl gilt die Einstellung der Schwierigkeit (Schwer: bevorzugt, Leicht: nie).',
    type: 'choice',
    min: 0,
    max: 0,
    step: 1,
    inherit: 'wie die Schwierigkeit',
    options: [
      { value: 'never', label: 'nie erledigen' },
      { value: 'fallback', label: 'nur wenn nichts Besseres da ist' },
      { value: 'prefer', label: 'bevorzugt erledigen' },
    ],
  },
  {
    key: 'dangerAware',
    label: 'Zusatzabzug für bedrohte Felder',
    hint: 'Zieht beim Angriff je bedrohendem Gegner zusätzlich Punkte ab. Ohne Wahl gilt die Einstellung der Schwierigkeit (nur Schwer: an).',
    type: 'choice',
    min: 0,
    max: 0,
    step: 1,
    inherit: 'wie die Schwierigkeit',
    options: [
      { value: true, label: 'an' },
      { value: false, label: 'aus' },
    ],
  },
  { key: 'staves', label: 'Stäbe heilen', hint: 'Eine Figur mit Heilstab heilt verletzte Gefährten. Noch ohne Wirkung: wird in den nächsten Arbeitsschritten eingebaut.', type: 'boolean', min: 0, max: 1, step: 1 },
  { key: 'staffHealBelow', label: 'Stab heilt unter', hint: 'Der Stab heilt nur Gefährten unter diesem Anteil der Lebenspunkte. Noch ohne Wirkung: wird in den nächsten Arbeitsschritten eingebaut.', type: 'number', min: 0, max: 100, step: 5 },
  { key: 'spells', label: 'Feuerzauber', hint: 'Elementaristen wirken Feuer, wenn mehr Gegner als Gefährten im Brandbereich stehen. Noch ohne Wirkung: wird in den nächsten Arbeitsschritten eingebaut.', type: 'boolean', min: 0, max: 1, step: 1 },
  { key: 'aim', label: 'Zielen', hint: 'Schützen zielen aus dem Stand: mehr Reichweite und Trefferchance. Noch ohne Wirkung: wird in den nächsten Arbeitsschritten eingebaut.', type: 'boolean', min: 0, max: 1, step: 1 },
  { key: 'support', label: 'Sammeln, Befehl, Anfeuern', hint: 'Hauptmann, Taktiker und Spielmann setzen ihre Unterstützung ein. Noch ohne Wirkung: wird in den nächsten Arbeitsschritten eingebaut.', type: 'boolean', min: 0, max: 1, step: 1 },
  { key: 'hitAndRun', label: 'Nachsetzen', hint: 'Nach einem Angriff, der es erlaubt, zieht die Figur auf ein sichereres Feld. Noch ohne Wirkung: wird in den nächsten Arbeitsschritten eingebaut.', type: 'boolean', min: 0, max: 1, step: 1 },
  { key: 'items', label: 'Gegenstände einsetzen', hint: 'Wirft Bomben, wenn sie sicher töten, und trinkt Heilsalbe gegen Brand und Verlangsamung. Noch ohne Wirkung: wird in den nächsten Arbeitsschritten eingebaut.', type: 'boolean', min: 0, max: 1, step: 1 },
  { key: 'allyHeal', label: 'Heiltrank weitergeben', hint: 'Gibt einem verletzten Nachbarn per Tausch einen Heiltrank. Noch ohne Wirkung: wird in den nächsten Arbeitsschritten eingebaut.', type: 'boolean', min: 0, max: 1, step: 1 },
  { key: 'focusFire', label: 'Gemeinsames Ziel', hint: 'Wie stark die Gruppe ihre Reihenfolge und ihren Schaden auf ein Ziel pro Phase abstimmt (0 = jede Figur für sich). Noch ohne Wirkung: wird in den nächsten Arbeitsschritten eingebaut.', type: 'number', min: 0, max: 1, step: 0.1 },
  {
    key: 'dangerModel',
    label: 'Gefahr bemessen nach',
    hint: 'Ob ein Feld nach der Zahl der Gegner, die es bedrohen, oder nach deren erwartetem Schaden als gefährlich gilt. Noch ohne Wirkung: wird in den nächsten Arbeitsschritten eingebaut.',
    type: 'choice',
    min: 0,
    max: 0,
    step: 1,
    options: [
      { value: 'count', label: 'Zahl der Gegner' },
      { value: 'damage', label: 'erwartetem Schaden' },
    ],
  },
  { key: 'terrain', label: 'Geländewahl', hint: 'Wie stark die Figur beim Ziehen unter gleich nahen Feldern das mit gutem Gelände und enger Stelle wählt. Noch ohne Wirkung: wird in den nächsten Arbeitsschritten eingebaut.', type: 'number', min: 0, max: 1, step: 0.1 },
  { key: 'sideObjectives', label: 'Nebenziele verfolgen', hint: 'Steuert Dörfer, Truhen, Gespräche und Bedingungen der Nebenziele an. Noch ohne Wirkung: wird in den nächsten Arbeitsschritten eingebaut.', type: 'boolean', min: 0, max: 1, step: 1 },
];

export const ARMY_KINDS: ArmyKindInfo[] = [
  { kind: 'campaign', label: 'Kampagne', description: 'Die Armee, die ein simulierter Spieler dieser Art vor der Mission wirklich hat (mit Heimat und Wiederholungen).' },
  { kind: 'chain', label: 'Kette', description: 'Die Missionen davor werden nacheinander mit dem Kampfstil gespielt; die Armee wächst nur durch Erfahrung.' },
  { kind: 'fresh', label: 'Frisch', description: 'Die Truppe am Knoten, ohne gespielt zu haben (Stufe 1 im ersten Akt).' },
  { kind: 'synthetic', label: 'Künstlich', description: 'Alle, die schon dabei sind, auf eine feste Stufe oder auf die erwartete Stufe plus Abstand (E+1) gebracht.' },
];

export const PATCH_OPS: PatchOpInfo[] = [
  { op: 'level', description: 'Hebt Einheiten auf eine Stufe (mit den Würfeln des Spiels).' },
  { op: 'promote', description: 'Befördert in die Profi-Klasse (Pfad a, b oder Klassen-Id).' },
  { op: 'secondPath', description: 'Zweiter Profi-Pfad aus der Akademie.' },
  { op: 'equip', description: 'Legt einen Gegenstand in einen Platz (mit Aufwertung, Eigenschaften, Runen).' },
  { op: 'upgrade', description: 'Schmiedestufe 0 bis 5 der Waffe oder Rüstung.' },
  { op: 'rune', description: 'Setzt Runen in die Runenplätze eines Gegenstands.' },
  { op: 'affix', description: 'Setzt die Eigenschaften eines Gegenstands.' },
  { op: 'skill', description: 'Meistert eine Fertigkeit und/oder legt sie in die Ausrüstung.' },
  { op: 'trait', description: 'Söldner-Eigenschaften aus traits.yaml.' },
  { op: 'heritage', description: 'Lehre der Gedenkhalle (Erbe-Fertigkeit).' },
  { op: 'support', description: 'Bindungsrang (C bis S) eines Paares.' },
  { op: 'room', description: 'Baut einen Heimat-Raum auf eine Stufe, ohne Kosten.' },
  { op: 'sparks', description: 'Glutfunken (Beförderungssiegel) im Tross.' },
  { op: 'consumable', description: 'Verbrauchsgegenstand im Beutel oder im Tross.' },
  { op: 'gold', description: 'Gold der Truppe.' },
  { op: 'material', description: 'Material (Erz usw.) im Tross.' },
  { op: 'scar', description: 'Eine Narbe der Akt-Liste auf Einheiten.' },
  { op: 'grudge', description: 'Groll (0 bis 3) eines Leutnants: er wird entsprechend stärker.' },
  { op: 'deploy', description: 'Wer in den Kampf zieht: Reihenfolge, Stärkste/Schwächste, feste Liste, Obergrenze.' },
];

/** Presets: `tools/balance/presets/*.yaml` with their cell and run counts (a `$node` preset is counted for one mission). */
export function readPresets(dir = PRESET_DIR): PresetInfo[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => f.endsWith('.yaml'))
    .sort()
    .map((f): PresetInfo => {
      const text = readFileSync(join(dir, f), 'utf8');
      const needsNode = /\$node\b/.test(text.replace(/^\s*#.*$/gm, ''));
      const doc = parse(needsNode ? text.replaceAll('$node', 'm1_1') : text) as unknown;
      const spec = resolveExperiment(parseExperiment(doc));
      const rawTitle = needsNode ? (parse(text) as { title?: string }).title : undefined;
      return { id: f.replace(/\.yaml$/, ''), title: rawTitle ?? spec.title, ...(spec.note ? { note: spec.note } : {}), cells: spec.cells.length, runs: spec.runs, needsNode };
    });
}

export function nodesOf(data: GameData, de: Record<string, string>): MetaNode[] {
  return loadedActs(data).flatMap((act) =>
    data.acts[act]!.nodes.map((n): MetaNode => ({
      id: n.id,
      name: de[n.titleKey] ?? n.id,
      map: n.map,
      act,
      expectedLevel: nodeLevel(data, { completed: [] }, n),
      kind: n.kind,
    })),
  );
}

/** Reads the content and describes it for the UI. */
export function contentMeta(data?: GameData, de?: Record<string, string>): ContentMeta {
  const loaded = data ? undefined : loadContentWithOverrides([]);
  const d = data ?? loaded!.data;
  const locale = de ?? loaded?.locales.de ?? {};
  const sim = d.balance.simulation;
  const std = sim.profiles.standard?.battle;
  const standardStyle: Partial<SimBattleStyle> = { ...STANDARD_STYLE, ...std };
  const profiles = Object.entries(sim.profiles).map(([id, p]): MetaProfile => ({ id, label: PROFILE_LABELS[id] ?? id, battle: p.battle, home: p.home, reference: id === sim.referenceProfile }));
  return {
    nodes: nodesOf(d, locale),
    difficulties: [
      { id: 'easy' as Difficulty, label: 'Leicht' },
      { id: 'normal' as Difficulty, label: 'Normal' },
      { id: 'hard' as Difficulty, label: 'Schwer' },
    ],
    profiles,
    referenceProfile: sim.referenceProfile,
    styleKnobs: STYLE_KNOBS.map((k) => ({ ...k, default: standardStyle[k.key] ?? null })),
    presets: readPresets(),
    armyKinds: ARMY_KINDS,
    patchOps: PATCH_OPS,
    corridors: sim.corridors,
    winOnly: sim.winOnly,
    levelTolerance: sim.levelTolerance,
    lordDownMax: sim.lordDownMax,
    arrivalMin: sim.arrivalMin,
  };
}
