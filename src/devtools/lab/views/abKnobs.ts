/**
 * "Stellschrauben A/B": the catalogue of knobs, the state of a variant and the pure functions that turn it into override lines
 * (`file#path=value`, the syntax of src/lab/balanceOverrides.ts), an army change and a variant experiment input. No DOM, no fetch.
 */
import type { ContentUnit, ContentView, PatchOpInfo } from '../../../lab/balanceApi';
import { overrideToString, parseOverride } from '../../../lab/balanceOverrides';
import { cellLabel } from '../../../lab/balanceSpec';
import type { ArmyPatch, ArmySource, CellSpec, ExperimentInput } from '../../../lab/balanceTypes';

export const DIFFS = ['easy', 'normal', 'hard'] as const;
export type DiffId = (typeof DIFFS)[number];
export const BALANCE = 'core/balance';

export interface DiffKnob {
  key: string;
  label: string;
  hint: string;
  type: 'number' | 'list' | 'choice' | 'bool';
  options?: Array<{ value: string; label: string }>;
}

export const DIFF_KNOBS: DiffKnob[] = [
  { key: 'enemyStatPercent', label: 'Gegner-Werte in Prozent', hint: 'Alle Werte der Gegner werden um diesen Prozentsatz verändert (−15 = schwächer, +15 = stärker).', type: 'number' },
  { key: 'enemyLevelBonus', label: 'Gegner-Stufenbonus je Akt', hint: 'Zahlen mit Komma getrennt, eine je Akt: die erste gilt in Akt 1, die zweite in Akt 2. Der Bonus wird auf die Stufe der Gegner gerechnet.', type: 'list' },
  {
    key: 'aiFinishDowned',
    label: 'Gegner erledigen Niedergestreckte',
    hint: 'Ob Gegner eine am Boden liegende Figur angreifen: nie, nur wenn nichts anderes möglich ist (Rückfall) oder bevorzugt.',
    type: 'choice',
    options: [
      { value: 'never', label: 'nie' },
      { value: 'fallback', label: 'nur im Notfall' },
      { value: 'prefer', label: 'bevorzugt' },
    ],
  },
  { key: 'aiDangerAware', label: 'Gegner-KI meidet Gefahr', hint: 'Die Gegner-KI zieht bedrohte Felder ab, wenn sie Angriffe wählt (vorsichtiger, schwerer zu fangen).', type: 'bool' },
  { key: 'aiSpreadTargets', label: 'Gegner verteilen Angriffe', hint: 'Ein Ziel, das in dieser Gegnerphase schon angegriffen wurde, wird für die Gegner-KI unattraktiver (aus = Fokusfeuer); ein sicherer Kill bleibt erlaubt.', type: 'bool' },
  { key: 'ambushReinforcements', label: 'Hinterhalt-Verstärkung', hint: 'Verstärkungswellen können als Überraschung erscheinen statt angekündigt zu werden.', type: 'bool' },
  { key: 'enemyAffixes', label: 'Gegner mit Eigenschaften', hint: 'Gegner tragen zufällige Zusatzeigenschaften (Affixe).', type: 'bool' },
];

export const EXP_LABELS: Record<string, { label: string; hint: string }> = {
  combatBase: { label: 'EP je Kampf (Grundwert)', hint: 'Erfahrungspunkte, die jede Figur für die Teilnahme an einem Kampf bekommt.' },
  combatMin: { label: 'EP je Kampf (Minimum)', hint: 'Untergrenze der EP je Kampf.' },
  combatMax: { label: 'EP je Kampf (Maximum)', hint: 'Obergrenze der EP je Kampf.' },
  killBase: { label: 'EP je Abschuss (Grundwert)', hint: 'Erfahrungspunkte für das Niederstrecken eines Gegners.' },
  killPerLevelDiff: { label: 'EP-Abzug je Stufe darunter', hint: 'Abschlag je Stufe, die der Gegner unter der Figur steht (0 = kein Abschlag).' },
  killPerLevelAbove: { label: 'EP-Zuschlag je Stufe darüber', hint: 'Zuschlag je Stufe, die der Gegner über der Figur steht.' },
  killMin: { label: 'EP je Abschuss (Minimum)', hint: 'Untergrenze der EP je Abschuss.' },
  killMax: { label: 'EP je Abschuss (Maximum)', hint: 'Obergrenze der EP je Abschuss.' },
  bossBonus: { label: 'EP-Bonus für Bosse', hint: 'Zusätzliche EP für einen besiegten Boss.' },
  heal: { label: 'EP für Heilen', hint: 'EP, wenn eine Figur heilt.' },
  healExtraTarget: { label: 'EP je weiteres Heilziel', hint: 'EP für jede weitere geheilte Figur.' },
  rescueOrTalk: { label: 'EP für Retten oder Sprechen', hint: 'EP, wenn eine Figur eine andere rettet oder mit ihr spricht.' },
  advancedLevelOffset: { label: 'Stufen-Versatz der Profi-Klassen', hint: 'Profi-Klassen zählen so viele Stufen mehr als ihre Anzeige (für die effektive Armee-Stufe).' },
};

export const LEVEL_LABELS: Record<string, { label: string; hint: string }> = {
  max: { label: 'Höchste Stufe', hint: 'Mehr Stufen gibt es nicht.' },
  promoteFrom: { label: 'Beförderung ab Stufe', hint: 'Ab dieser Stufe darf eine Figur in eine Profi-Klasse wechseln.' },
};

export interface UnitEdit {
  levelDelta: number;
  difficulty?: string[];
}
export interface MapEdit {
  units: Record<string, UnitEdit>;
  waveTurn: Record<number, number>;
  /** keep only the first n deploy slots */
  deploySlots?: number;
}
export interface ArmyVariant {
  mode: 'keep' | 'synthetic';
  /** `5` (a level), `E+1` (expected level + offset); only for `synthetic` */
  level: string;
  weaponUpgrade: string;
  armorUpgrade: string;
  promote: '' | 'a' | 'b';
  /** one ArmyPatch as JSON per line */
  patch: string;
}
export interface VariantState {
  /** difficulty → key → the value as typed (number as text, list as `0, 3`, choice, bool) */
  difficulty: Record<string, Record<string, string | boolean>>;
  experience: Record<string, string>;
  levels: Record<string, string>;
  armySize: string;
  /** percent: `100` = unchanged */
  curveFactor: string;
  curveLevel: { level: string; value: string };
  maps: Record<string, MapEdit>;
  army: ArmyVariant;
  free: string;
}

export const emptyArmy = (): ArmyVariant => ({ mode: 'keep', level: '', weaponUpgrade: '', armorUpgrade: '', promote: '', patch: '' });
export const emptyVariant = (): VariantState => ({ difficulty: {}, experience: {}, levels: {}, armySize: '', curveFactor: '', curveLevel: { level: '', value: '' }, maps: {}, army: emptyArmy(), free: '' });

export interface Lines {
  lines: string[];
  errors: string[];
}

const num = (s: string): number | undefined => (s.trim() !== '' && Number.isFinite(Number(s.replace(',', '.'))) ? Number(s.replace(',', '.')) : undefined);
const json = (x: unknown) => JSON.stringify(x);

/** The override lines of the content knobs (the army side is `applyArmy`). `maps` = the content view of each edited mission. */
export function variantLines(v: VariantState, balance: ContentView['balance'] | undefined, maps: Record<string, NonNullable<ContentView['map']>>): Lines {
  const lines: string[] = [];
  const errors: string[] = [];
  const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

  for (const d of DIFFS) {
    const edits = v.difficulty[d] ?? {};
    const cur = balance?.difficulty[d] ?? {};
    const changed: Record<string, unknown> = {};
    for (const knob of DIFF_KNOBS) {
      const raw = edits[knob.key];
      if (raw === undefined || raw === '') continue;
      let value: unknown;
      if (knob.type === 'number') {
        value = num(String(raw));
        if (value === undefined) {
          errors.push(`${knob.label} (${d}): „${String(raw)}“ ist keine Zahl.`);
          continue;
        }
      } else if (knob.type === 'list') {
        const parts = String(raw).split(/[,;\s]+/).filter(Boolean).map((x) => num(x));
        if (!parts.length || parts.some((x) => x === undefined)) {
          errors.push(`${knob.label} (${d}): Zahlen mit Komma getrennt eingeben, z. B. 0, 3.`);
          continue;
        }
        value = parts;
      } else value = raw;
      if (!same(value, cur[knob.key])) changed[knob.key] = value;
    }
    const keys = Object.keys(changed);
    if (!keys.length) continue;
    if (keys.every((k) => k in cur)) for (const k of keys) lines.push(`${BALANCE}#difficulty.${d}.${k}=${json(changed[k])}`);
    else lines.push(`${BALANCE}#difficulty.${d}=${json({ ...cur, ...changed })}`);
  }
  const scalar = (group: Record<string, string>, base: string, cur: Record<string, unknown> | undefined) => {
    for (const [k, raw] of Object.entries(group)) {
      if (raw === '') continue;
      const n = num(raw);
      if (n === undefined) errors.push(`${base}.${k}: „${raw}“ ist keine Zahl.`);
      else if (n !== cur?.[k]) lines.push(`${BALANCE}#${base}.${k}=${n}`);
    }
  };
  scalar(v.experience, 'experience', balance?.experience);
  scalar(v.levels, 'levels', balance?.levels);
  if (v.armySize !== '') {
    const n = num(v.armySize);
    if (n === undefined || n < 1) errors.push('Truppengröße: eine ganze Zahl ab 1 eingeben.');
    else if (n !== balance?.armySize) lines.push(`${BALANCE}#simulation.armySize=${Math.round(n)}`);
  }
  if (v.curveFactor !== '' && balance) {
    const f = num(v.curveFactor);
    if (f === undefined || f <= 0) errors.push('Faktor der Stufenkurve: eine Prozentzahl über 0 eingeben (100 = unverändert).');
    else if (f !== 100) lines.push(`${BALANCE}#levelCurve=${json(balance.levelCurve.map((x) => Math.round((x * f) / 100)))}`);
  }
  if (v.curveLevel.level !== '' || v.curveLevel.value !== '') {
    const lv = num(v.curveLevel.level);
    const val = num(v.curveLevel.value);
    if (lv === undefined || val === undefined || lv < 1 || (balance && lv > balance.levelCurve.length)) errors.push(`EP einer Stufe: Stufe zwischen 1 und ${balance?.levelCurve.length ?? 25} und einen Wert eingeben.`);
    else lines.push(`${BALANCE}#levelCurve[${Math.round(lv) - 1}]=${Math.round(val)}`);
  }

  for (const [node, edit] of Object.entries(v.maps)) {
    const m = maps[node];
    if (!m) continue;
    const all: ContentUnit[] = [...m.units, ...m.reinforcements.flatMap((w) => w.units)];
    for (const [path, ue] of Object.entries(edit.units)) {
      const u = all.find((x) => x.path === path);
      if (!u) continue;
      const curTags = u.difficulty ?? [...DIFFS];
      const tags = ue.difficulty && !same([...ue.difficulty].sort(), [...curTags].sort()) ? DIFFS.filter((d) => ue.difficulty!.includes(d)) : undefined;
      if (tags && !tags.length) {
        errors.push(`${u.id ?? path}: mindestens eine Schwierigkeit muss bleiben (Gegner ganz entfernen: Zeile „${m.file}#${path}$remove“ unter „Eigene Zeilen“).`);
        continue;
      }
      if (tags && !u.difficulty) lines.push(`${m.file}#${path}=${json({ ...u.raw, level: u.level + ue.levelDelta, difficulty: tags })}`);
      else {
        if (ue.levelDelta) lines.push(`${m.file}#${path}.level${ue.levelDelta > 0 ? '+=' : '-='}${Math.abs(ue.levelDelta)}`);
        if (tags) lines.push(`${m.file}#${path}.difficulty=${json(tags)}`);
      }
    }
    for (const [i, turn] of Object.entries(edit.waveTurn)) {
      const w = m.reinforcements.find((x) => x.index === Number(i));
      if (w && Number.isFinite(turn) && turn !== w.turn) lines.push(`${m.file}#reinforcements[${i}].turn=${Math.round(turn)}`);
    }
    if (edit.deploySlots !== undefined && m.deploySlots && edit.deploySlots < m.deploySlots.length) lines.push(`${m.file}#deploy.slots=${json(m.deploySlots.slice(0, Math.max(1, edit.deploySlots)))}`);
  }

  v.free.split('\n').forEach((raw, i) => {
    const t = raw.trim();
    if (!t || t.startsWith('//')) return;
    try {
      parseOverride(t);
      lines.push(t);
    } catch (e) {
      errors.push(`Eigene Zeile ${i + 1}: ${e instanceof Error ? e.message : String(e)}`);
    }
  });
  // every generated line must parse with the engine's own parser
  for (const l of lines)
    try {
      parseOverride(l);
    } catch (e) {
      errors.push(e instanceof Error ? e.message : String(e));
    }
  return { lines, errors };
}

/** `5` → level 5; `E+1` / `E-2` / `e1` → the expected level plus the offset. */
export function parseLevel(s: string): number | { expectedOffset: number } | undefined {
  const t = s.trim().replace('−', '-');
  const m = /^e\s*([+-]?\d+)?$/i.exec(t);
  if (m) return { expectedOffset: Number(m[1] ?? 0) };
  const n = num(t);
  return n === undefined ? undefined : Math.max(1, Math.round(n));
}

export const armyChanged = (a: ArmyVariant): boolean => a.mode === 'synthetic' || a.weaponUpgrade !== '' || a.armorUpgrade !== '' || a.promote !== '' || a.patch.trim() !== '';

/** The variant's army for a base cell's army, with errors for what cannot be applied. */
export function applyArmy(base: ArmySource, v: ArmyVariant, patchOps: readonly PatchOpInfo[]): { army: ArmySource; errors: string[] } {
  const errors: string[] = [];
  if (!armyChanged(v)) return { army: base, errors };
  const gear: { weaponUpgrade?: number; armorUpgrade?: number } = {};
  for (const [k, s] of [['weaponUpgrade', v.weaponUpgrade], ['armorUpgrade', v.armorUpgrade]] as const) {
    if (s === '') continue;
    const n = num(s);
    if (n === undefined || n < 0 || n > 5) errors.push('Schmiedestufe: eine Zahl von 0 bis 5.');
    else gear[k] = Math.round(n);
  }
  const patch: ArmyPatch[] = [];
  v.patch.split('\n').forEach((raw, i) => {
    const t = raw.trim();
    if (!t) return;
    try {
      const p = JSON.parse(t) as { op?: unknown };
      if (typeof p.op !== 'string' || !patchOps.some((o) => o.op === p.op)) errors.push(`Patch-Zeile ${i + 1}: „op“ muss eine der bekannten Operationen sein.`);
      else patch.push(p as ArmyPatch);
    } catch {
      errors.push(`Patch-Zeile ${i + 1}: kein gültiges JSON, z. B. {"op":"upgrade","slot":"mainHand","level":3}.`);
    }
  });
  const promote = v.promote || undefined;
  if (v.mode === 'synthetic') {
    const level = parseLevel(v.level);
    if (level === undefined) {
      errors.push('Armee-Stufe: eine Zahl (5) oder E+1 eingeben.');
      return { army: base, errors };
    }
    return { army: { kind: 'synthetic', level, ...(Object.keys(gear).length ? { gear } : {}), ...(promote ? { promote } : {}), ...(patch.length ? { patch } : {}) }, errors };
  }
  if (base.kind === 'synthetic')
    return { army: { ...base, ...(Object.keys(gear).length ? { gear: { ...base.gear, ...gear } } : {}), ...(promote ? { promote } : {}), ...(patch.length ? { patch: [...(base.patch ?? []), ...patch] } : {}) }, errors };
  errors.push(`Schmiede, Beförderung und Patch brauchen eine künstliche Armee; die Basis nutzt „${base.kind}“. Wähle „Künstliche Armee“.`);
  return { army: base, errors };
}

/** The variant as an experiment input: the base cells (labels kept, so cells pair up), the variant's lines appended last, the army replaced. */
export function buildVariantInput(o: { id: string; title: string; note?: string; seed: number; runs: number; cells: readonly CellSpec[]; lines: readonly string[]; army: (a: ArmySource) => ArmySource }): ExperimentInput {
  const extra = o.lines.map(parseOverride);
  return {
    id: o.id,
    title: o.title,
    ...(o.note ? { note: o.note } : {}),
    seed: o.seed,
    runs: o.runs,
    cells: o.cells.map((c) => ({ ...c, label: c.label ?? cellLabel(c), army: o.army(c.army), overrides: [...(c.overrides ?? []), ...extra] })),
  };
}

/** "A/B against <base id>: …" in the note of a variant; the id of the baseline, if the note has one. */
export const NOTE_PREFIX = 'Variante von ';
export const baseFromNote = (note: string | undefined): string | undefined => (note?.startsWith(NOTE_PREFIX) ? /^Variante von (\S+)/.exec(note)?.[1] : undefined);

/** One override line as "edit by hand" text: file, path and value as they appear in the YAML. */
export function handEdit(line: string): string {
  const o = parseOverride(line);
  const file = `content/${o.file.replace(/\.ya?ml$/, '')}.yaml`;
  const op = o.op === 'set' ? '=' : o.op === 'add' ? '+=' : o.op === 'sub' ? '−=' : o.op === 'mul' ? '×=' : o.op === 'append' ? 'hinzufügen:' : 'entfernen';
  if (o.op === 'remove') return `${file}: ${o.path} entfernen`;
  return `${file}: ${o.path} ${op} ${JSON.stringify(o.value)}`;
}

export { overrideToString };
