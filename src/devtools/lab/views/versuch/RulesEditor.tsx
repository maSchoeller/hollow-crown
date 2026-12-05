/** Editor "Regeln": experience, level curve, troop size, levels and free override lines. */
import { EXP_KNOBS, LEVEL_KNOBS, VERSUCH } from '../../strings/versuch';
import { Disclosure } from '../../ui/Disclosure';
import { Field, Group, TextInput, val } from './fields';
import type { VariantEditorProps } from './EnemyEditor';

export function RulesEditor({ v, setV, balance }: VariantEditorProps) {
  const scalar = (group: 'experience' | 'levels', texts: Record<string, { label: string; hint: string }>) =>
    Object.keys(balance?.[group] ?? {}).map((k) => (
      <Field key={`${group}.${k}`} label={texts[k]?.label ?? k} now={String(balance?.[group][k] ?? '–')} hint={texts[k]?.hint} changed={(v[group][k] ?? '') !== ''}>
        <TextInput value={v[group][k] ?? ''} onInput={(x) => setV({ ...v, [group]: { ...v[group], [k]: x } })} />
      </Field>
    ));
  const count = (g: Record<string, string>): number => Object.values(g).filter((x) => x !== '').length;
  const freeCount = v.free.split('\n').filter((l) => l.trim()).length;
  return (
    <div class="ve">
      <Group title={VERSUCH.curveGroup}>
        <Field label={VERSUCH.armySize.label} now={String(balance?.armySize ?? '–')} hint={VERSUCH.armySize.hint} changed={v.armySize !== ''}>
          <TextInput numeric value={v.armySize} onInput={(x) => setV({ ...v, armySize: x })} />
        </Field>
        <Field label={VERSUCH.curveFactor.label} now="100" hint={VERSUCH.curveFactor.hint} changed={v.curveFactor !== ''}>
          <TextInput value={v.curveFactor} placeholder="100" onInput={(x) => setV({ ...v, curveFactor: x })} />
        </Field>
        <Field label={VERSUCH.curveLevel.label} now={balance ? `${VERSUCH.curveLevelNumber} 1: ${balance.levelCurve[0]}, ${VERSUCH.curveLevelNumber} 10: ${balance.levelCurve[9]}` : undefined} hint={VERSUCH.curveLevel.hint} changed={v.curveLevel.level !== '' || v.curveLevel.value !== ''} group>
          <span class="ve-pair">
            <TextInput numeric placeholder={VERSUCH.curveLevelNumber} aria-label={VERSUCH.curveLevelNumber} value={v.curveLevel.level} onInput={(x) => setV({ ...v, curveLevel: { ...v.curveLevel, level: x } })} />
            <TextInput numeric placeholder={VERSUCH.curveLevelCost} aria-label={VERSUCH.curveLevelCost} value={v.curveLevel.value} onInput={(x) => setV({ ...v, curveLevel: { ...v.curveLevel, value: x } })} />
          </span>
        </Field>
      </Group>
      <Disclosure title={VERSUCH.expGroup} summary={count(v.experience) ? String(count(v.experience)) : ''} defaultOpen={count(v.experience) > 0}>
        <Group>{scalar('experience', EXP_KNOBS)}</Group>
      </Disclosure>
      <Disclosure title={VERSUCH.levelGroup} summary={count(v.levels) ? String(count(v.levels)) : ''} defaultOpen={count(v.levels) > 0}>
        <Group>{scalar('levels', LEVEL_KNOBS)}</Group>
      </Disclosure>
      <Disclosure title={VERSUCH.freeLines} summary={freeCount ? String(freeCount) : ''} defaultOpen={freeCount > 0}>
        <label class="ve-field">
          <span class="ve-label">{VERSUCH.freeLinesLabel}</span>
          <textarea class="ve-input ve-mono" rows={5} value={v.free} placeholder={VERSUCH.freeLinesExample} onInput={(e) => setV({ ...v, free: val(e) })} />
          <span class="ve-hint">{VERSUCH.freeLinesHint}</span>
        </label>
      </Disclosure>
    </div>
  );
}
