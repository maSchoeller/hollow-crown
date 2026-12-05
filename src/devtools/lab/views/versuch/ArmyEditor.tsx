/** Editor "Armee": level and gear of the squad, promotion, free patch operations. */
import type { LabMeta } from '../../../../lab/balanceApi';
import { VERSUCH } from '../../strings/versuch';
import { Disclosure } from '../../ui/Disclosure';
import { Segmented } from '../../ui/Segmented';
import type { ArmyVariant, VariantState } from '../../model/versuchKnobs';
import { ChoiceSelect, Field, Group, TextInput, val } from './fields';

export function ArmyEditor({ v, setV, meta }: { v: VariantState; setV: (next: VariantState) => void; meta: Pick<LabMeta, 'patchOps'> }) {
  const a = v.army;
  const up = (patch: Partial<ArmyVariant>) => setV({ ...v, army: { ...a, ...patch } });
  const patchLines = a.patch.split('\n').filter((l) => l.trim()).length;
  return (
    <div class="ve">
      <Segmented
        label={VERSUCH.kinds.army.title}
        value={a.mode}
        options={[
          { value: 'keep', label: VERSUCH.armyKeep },
          { value: 'synthetic', label: VERSUCH.armySynthetic },
        ]}
        onChange={(mode) => up({ mode, ...(mode === 'synthetic' ? { level: a.level || 'E+0' } : {}) })}
      />
      {a.mode === 'keep' && <p class="ve-note">{VERSUCH.armyKeepText}</p>}
      <Group>
        {a.mode === 'synthetic' && (
          <Field label={VERSUCH.armyLevel.label} hint={VERSUCH.armyLevel.hint} changed>
            <TextInput placeholder="E+0" value={a.level} onInput={(x) => up({ level: x })} />
          </Field>
        )}
        <Field label={VERSUCH.weaponUpgrade.label} hint={VERSUCH.weaponUpgrade.hint} changed={a.weaponUpgrade !== ''}>
          <TextInput numeric value={a.weaponUpgrade} onInput={(x) => up({ weaponUpgrade: x })} />
        </Field>
        <Field label={VERSUCH.armorUpgrade.label} hint={VERSUCH.armorUpgrade.hint} changed={a.armorUpgrade !== ''}>
          <TextInput numeric value={a.armorUpgrade} onInput={(x) => up({ armorUpgrade: x })} />
        </Field>
        <Field label={VERSUCH.promote.label} hint={VERSUCH.promote.hint} changed={a.promote !== ''}>
          <ChoiceSelect
            label={VERSUCH.promote.label}
            value={a.promote}
            options={[
              { value: 'a', label: VERSUCH.promoteA },
              { value: 'b', label: VERSUCH.promoteB },
            ]}
            onChange={(x) => up({ promote: x as ArmyVariant['promote'] })}
          />
        </Field>
      </Group>
      <Disclosure title={VERSUCH.patchTitle} summary={patchLines ? String(patchLines) : ''} defaultOpen={patchLines > 0}>
        <label class="ve-field">
          <span class="ve-label">{VERSUCH.patchLabel}</span>
          <textarea class="ve-input ve-mono" rows={4} value={a.patch} onInput={(e) => up({ patch: val(e) })} />
          <span class="ve-hint">{VERSUCH.patchHint}</span>
        </label>
        <ul class="ve-ops">
          {meta.patchOps.map((o) => (
            <li key={o.op}>
              <button type="button" class="ve-op" title={VERSUCH.patchInsert} onClick={() => up({ patch: `${a.patch}${a.patch && !a.patch.endsWith('\n') ? '\n' : ''}{"op":"${o.op}"}` })}>
                <code>{o.op}</code>
              </button>
              <span class="ve-hint">{o.description}</span>
            </li>
          ))}
        </ul>
      </Disclosure>
    </div>
  );
}
