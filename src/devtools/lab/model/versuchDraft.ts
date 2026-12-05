/**
 * The draft of an Versuch: what the user wants to change, and the readable list of those changes. Pure.
 * The edit state is the old builder's `VariantState` (its functions turn it into override lines); the list of changes is derived from it,
 * one row per changed value, and a row can be removed again (`removeChange`).
 */
import type { Difficulty, SimBattleStyle } from '../../../core';
import type { ContentView } from '../../../lab/balanceApi';
import { DIFF_KNOBS, DIFFS, emptyArmy, emptyVariant, type MapEdit, type VariantState } from '../views/abKnobs';
import { DIFFICULTY_LABEL } from '../strings/shared';
import { ENEMY_CHOICES, ENEMY_KNOBS, EXP_KNOBS, LEVEL_KNOBS, VERSUCH } from '../strings/versuch';

export type ChangeGroup = 'enemy' | 'rules' | 'army' | 'units' | 'player';
export const CHANGE_GROUPS: readonly ChangeGroup[] = ['enemy', 'rules', 'army', 'units', 'player'];

/** Play the same cells with another player type: a profile of the lab and, optionally, single style fields over it. */
export interface PlayerChange {
  profile: string;
  style: Partial<SimBattleStyle>;
}

/** The scope the user set by hand; without it the default scope of the route applies (`versuchScope.ts`). */
export interface ScopeChoice {
  missions: string[];
  difficulties: Difficulty[];
  player: string;
}

export interface Draft {
  v: VariantState;
  player?: PlayerChange;
  scope?: ScopeChoice;
}

export const emptyDraft = (): Draft => ({ v: emptyVariant() });

type Balance = ContentView['balance'];
type MapView = NonNullable<ContentView['map']>;

export interface ChangeItem {
  /** stable id, also the key of `removeChange` */
  id: string;
  group: ChangeGroup;
  /** "Schwer: Gegner-Werte in Prozent" */
  title: string;
  /** the new value, short ("+10", "an", "5 → 6") */
  value: string;
  /** the value now, as the content has it; absent when unknown or not a single value */
  was?: string;
}

export interface DescribeContext {
  balance: Balance | undefined;
  /** the content view of each mission the draft edits (loaded by the editor) */
  maps: Record<string, MapView>;
  /** mission id → name */
  missionName: (id: string) => string;
  /** player id → name */
  playerName: (id: string) => string;
  /** the player of the scope: "statt X" in the player change */
  scopePlayer: string;
}

const num = (s: string): number | undefined => (s.trim() !== '' && Number.isFinite(Number(s.replace(',', '.'))) ? Number(s.replace(',', '.')) : undefined);
const filled = (s: string | boolean | undefined): s is string | boolean => s !== undefined && s !== '';
const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

/** A knob's value as the reader sees it: numbers and lists as typed, switches as an/aus, choices as their word. */
export function knobWord(key: string, value: unknown): string {
  if (value === undefined || value === null) return VERSUCH.notSet;
  if (typeof value === 'boolean') return value ? VERSUCH.on : VERSUCH.off;
  if (Array.isArray(value)) return value.join(', ');
  const choice = ENEMY_CHOICES[key]?.find((o) => o.value === value);
  return choice ? choice.label : String(value);
}

/** The words of the army change's parts, from the draft's army state. */
function armyItems(v: VariantState): ChangeItem[] {
  const a = v.army;
  const out: ChangeItem[] = [];
  const group = 'army' as const;
  if (a.mode === 'synthetic') out.push({ id: 'army:mode', group, title: VERSUCH.armySynthetic, value: a.level || 'E+0' });
  if (a.weaponUpgrade !== '') out.push({ id: 'army:weapon', group, title: VERSUCH.weaponUpgrade.label, value: a.weaponUpgrade });
  if (a.armorUpgrade !== '') out.push({ id: 'army:armor', group, title: VERSUCH.armorUpgrade.label, value: a.armorUpgrade });
  if (a.promote !== '') out.push({ id: 'army:promote', group, title: VERSUCH.promote.label, value: a.promote === 'a' ? VERSUCH.promoteA : VERSUCH.promoteB });
  const patchLines = a.patch.split('\n').filter((l) => l.trim()).length;
  if (patchLines) out.push({ id: 'army:patch', group, title: VERSUCH.patchTitle, value: VERSUCH.armyChange.patch(patchLines) });
  return out;
}

function mapItems(v: VariantState, ctx: DescribeContext): ChangeItem[] {
  const out: ChangeItem[] = [];
  const group = 'units' as const;
  for (const [node, edit] of Object.entries(v.maps)) {
    const m = ctx.maps[node];
    const all = m ? [...m.units, ...m.reinforcements.flatMap((w) => w.units)] : [];
    for (const [path, ue] of Object.entries(edit.units)) {
      const u = all.find((x) => x.path === path);
      const name = u?.id ?? VERSUCH.unitFigure(path.replace(/.*\[(\d+)\]$/, '$1'));
      const curTags = u?.difficulty ?? [...DIFFS];
      const tagsChanged = !!ue.difficulty && !same([...ue.difficulty].sort(), [...curTags].sort());
      if (ue.levelDelta) out.push({ id: `units:${node}:${path}:level`, group, title: `${ctx.missionName(node)}: ${name}`, value: `${ue.levelDelta > 0 ? '+' : '−'}${Math.abs(ue.levelDelta)}`, ...(u ? { was: String(u.level) } : {}) });
      if (tagsChanged) out.push({ id: `units:${node}:${path}:tags`, group, title: `${ctx.missionName(node)}: ${VERSUCH.unitDifficulty(name)}`, value: (ue.difficulty ?? []).map((d) => DIFFICULTY_LABEL[d as Difficulty] ?? d).join(', ') });
    }
    for (const [i, turn] of Object.entries(edit.waveTurn)) {
      const w = m?.reinforcements.find((x) => x.index === Number(i));
      if (!Number.isFinite(turn) || turn === 0 || (w && turn === w.turn)) continue;
      out.push({ id: `units:${node}:wave:${i}`, group, title: `${ctx.missionName(node)}: ${VERSUCH.unitsWave(Number(i) + 1)}`, value: `${VERSUCH.waveRound} ${turn}`, ...(w?.turn !== undefined ? { was: String(w.turn) } : {}) });
    }
    if (edit.deploySlots !== undefined && Number.isFinite(edit.deploySlots) && !(m?.deploySlots && edit.deploySlots >= m.deploySlots.length)) out.push({ id: `units:${node}:slots`, group, title: `${ctx.missionName(node)}: ${VERSUCH.deploySlots.label}`, value: String(edit.deploySlots), ...(m?.deploySlots ? { was: String(m.deploySlots.length) } : {}) });
  }
  return out;
}

/** The rows of the list of changes: only values that differ from what the content has now. */
export function changeItems(d: Draft, ctx: DescribeContext): ChangeItem[] {
  const v = d.v;
  const b = ctx.balance;
  const out: ChangeItem[] = [];
  for (const diff of DIFFS) {
    const edits = v.difficulty[diff] ?? {};
    const cur = b?.difficulty[diff] ?? {};
    for (const k of DIFF_KNOBS) {
      const raw = edits[k.key];
      if (!filled(raw)) continue;
      const value = k.type === 'number' ? num(String(raw)) : k.type === 'list' ? String(raw).split(/[,;\s]+/).filter(Boolean).map((x) => num(x)) : raw;
      if (value !== undefined && same(value, cur[k.key])) continue;
      out.push({ id: `enemy:${diff}:${k.key}`, group: 'enemy', title: `${DIFFICULTY_LABEL[diff]}: ${ENEMY_KNOBS[k.key]?.label ?? k.key}`, value: knobWord(k.key, typeof raw === 'string' && (k.type === 'number' || k.type === 'list') ? raw.trim() : raw), ...(cur[k.key] !== undefined ? { was: knobWord(k.key, cur[k.key]) } : {}) });
    }
  }
  for (const [group, texts, cur] of [['experience', EXP_KNOBS, b?.experience], ['levels', LEVEL_KNOBS, b?.levels]] as const) {
    for (const [k, raw] of Object.entries(v[group])) {
      if (raw === '' || num(raw) === (cur?.[k] as number | undefined)) continue;
      out.push({ id: `rules:${group}:${k}`, group: 'rules', title: texts[k]?.label ?? k, value: raw.trim(), ...(cur?.[k] !== undefined ? { was: String(cur[k]) } : {}) });
    }
  }
  if (v.armySize !== '' && num(v.armySize) !== b?.armySize) out.push({ id: 'rules:armySize', group: 'rules', title: VERSUCH.armySize.label, value: v.armySize.trim(), ...(b ? { was: String(b.armySize) } : {}) });
  if (v.curveFactor !== '' && num(v.curveFactor) !== 100) out.push({ id: 'rules:curveFactor', group: 'rules', title: VERSUCH.curveFactor.label, value: `${v.curveFactor.trim()} %` });
  if (v.curveLevel.level !== '' || v.curveLevel.value !== '') {
    const was = b && num(v.curveLevel.level) !== undefined ? b.levelCurve[(num(v.curveLevel.level) ?? 1) - 1] : undefined;
    out.push({ id: 'rules:curveLevel', group: 'rules', title: `${VERSUCH.curveLevel.label}: ${VERSUCH.curveLevelNumber} ${v.curveLevel.level.trim() || '?'}`, value: v.curveLevel.value.trim() || '?', ...(was !== undefined ? { was: String(was) } : {}) });
  }
  const free = v.free.split('\n').filter((l) => l.trim() && !l.trim().startsWith('//')).length;
  if (free) out.push({ id: 'rules:free', group: 'rules', title: VERSUCH.freeLines, value: VERSUCH.freeLineCount(free) });
  out.push(...armyItems(v), ...mapItems(v, ctx));
  if (d.player) {
    const styled = Object.keys(d.player.style).length > 0;
    out.push({ id: 'player', group: 'player', title: VERSUCH.kinds.player.title, value: (styled ? VERSUCH.playerChangeStyle : VERSUCH.playerChange)(ctx.playerName(d.player.profile), ctx.playerName(ctx.scopePlayer)) });
  }
  return out;
}

/** The change of one row undone. Unknown ids leave the draft as it is. */
export function removeChange(d: Draft, id: string): Draft {
  const v = d.v;
  const [kind, a, b, c] = id.split(':');
  if (kind === 'player') {
    const { player: _drop, ...rest } = d;
    return rest;
  }
  if (kind === 'enemy' && a && b) {
    const cur = { ...(v.difficulty[a] ?? {}) };
    delete cur[b];
    return { ...d, v: { ...v, difficulty: { ...v.difficulty, [a]: cur } } };
  }
  if (kind === 'rules') {
    if ((a === 'experience' || a === 'levels') && b) {
      const g = { ...v[a] };
      delete g[b];
      return { ...d, v: { ...v, [a]: g } };
    }
    if (a === 'armySize') return { ...d, v: { ...v, armySize: '' } };
    if (a === 'curveFactor') return { ...d, v: { ...v, curveFactor: '' } };
    if (a === 'curveLevel') return { ...d, v: { ...v, curveLevel: { level: '', value: '' } } };
    if (a === 'free') return { ...d, v: { ...v, free: '' } };
  }
  if (kind === 'army') {
    const army = { ...v.army };
    if (a === 'mode') Object.assign(army, { mode: 'keep', level: '' });
    else if (a === 'weapon') army.weaponUpgrade = '';
    else if (a === 'armor') army.armorUpgrade = '';
    else if (a === 'promote') army.promote = '';
    else if (a === 'patch') army.patch = '';
    return { ...d, v: { ...v, army } };
  }
  if (kind === 'units' && a) {
    const edit: MapEdit = { ...(v.maps[a] ?? { units: {}, waveTurn: {} }) };
    if (b === 'wave' && c !== undefined) {
      const w = { ...edit.waveTurn };
      delete w[Number(c)];
      edit.waveTurn = w;
    } else if (b === 'slots') delete edit.deploySlots;
    else if (b !== undefined) {
      // the unit path may carry colons only in ids we never use; the last part is the aspect
      const parts = id.split(':');
      const aspect = parts[parts.length - 1];
      const path = parts.slice(2, -1).join(':');
      const ue = edit.units[path];
      if (ue) {
        const next = aspect === 'level' ? { ...ue, levelDelta: 0 } : { levelDelta: ue.levelDelta };
        const units = { ...edit.units };
        if (next.levelDelta === 0 && !next.difficulty) delete units[path];
        else units[path] = next;
        edit.units = units;
      }
    }
    return { ...d, v: { ...v, maps: { ...v.maps, [a]: edit } } };
  }
  return d;
}

/** Everything of one group undone. */
export function resetGroup(d: Draft, group: ChangeGroup): Draft {
  const v = d.v;
  switch (group) {
    case 'enemy':
      return { ...d, v: { ...v, difficulty: {} } };
    case 'rules':
      return { ...d, v: { ...v, experience: {}, levels: {}, armySize: '', curveFactor: '', curveLevel: { level: '', value: '' }, free: '' } };
    case 'army':
      return { ...d, v: { ...v, army: emptyArmy() } };
    case 'units':
      return { ...d, v: { ...v, maps: {} } };
    case 'player': {
      const { player: _drop, ...rest } = d;
      return rest;
    }
  }
}

/** True when the group holds any change in the draft (also values equal to the content, which the list leaves out). */
export function groupTouched(d: Draft, group: ChangeGroup, ctx: DescribeContext): boolean {
  return changeItems(d, ctx).some((i) => i.group === group);
}
