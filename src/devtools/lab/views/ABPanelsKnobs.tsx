/** A/B builder: the difficulty knobs and the experience / level-curve knobs, each with the value the content has now. */
import type { ContentView } from '../../../lab/balanceApi';
import { T } from '../text';
import { DIFFS, DIFF_KNOBS, EXP_LABELS, LEVEL_LABELS, type VariantState } from './abKnobs';
import { Field, val } from './abFields';

export function DifficultyPanel({ v, set, balance }: { v: VariantState; set: (s: VariantState) => void; balance: ContentView['balance'] | undefined }) {
  const setKey = (d: string, key: string, value: string | boolean) => set({ ...v, difficulty: { ...v.difficulty, [d]: { ...(v.difficulty[d] ?? {}), [key]: value } } });
  return (
    <div class="knobgrid3">
      {DIFFS.map((d) => (
        <fieldset key={d} class="knobset">
          <legend>{T.difficulty[d]}</legend>
          {DIFF_KNOBS.map((k) => {
            const cur = balance?.difficulty[d]?.[k.key];
            const curText = cur === undefined ? 'nicht gesetzt' : Array.isArray(cur) ? cur.join(', ') : typeof cur === 'boolean' ? (cur ? 'an' : 'aus') : (k.options?.find((o) => o.value === cur)?.label ?? String(cur));
            const value = v.difficulty[d]?.[k.key];
            const changed = value !== undefined && value !== '';
            return (
              <Field key={k.key} label={k.label} hint={k.hint} current={curText} changed={changed}>
                {k.type === 'bool' ? (
                  <select value={value === undefined || value === '' ? '' : value ? 'true' : 'false'} onChange={(e) => setKey(d, k.key, val(e) === '' ? '' : val(e) === 'true')}>
                    <option value="">unverändert</option>
                    <option value="true">an</option>
                    <option value="false">aus</option>
                  </select>
                ) : k.type === 'choice' ? (
                  <select value={String(value ?? '')} onChange={(e) => setKey(d, k.key, val(e))}>
                    <option value="">unverändert</option>
                    {k.options!.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input type="text" inputMode="decimal" placeholder="unverändert" value={String(value ?? '')} onInput={(e) => setKey(d, k.key, val(e))} />
                )}
              </Field>
            );
          })}
        </fieldset>
      ))}
    </div>
  );
}

export function ExperiencePanel({ v, set, balance }: { v: VariantState; set: (s: VariantState) => void; balance: ContentView['balance'] | undefined }) {
  const text = (group: 'experience' | 'levels', k: string, label: string, hint: string, cur: unknown) => (
    <Field key={`${group}${k}`} label={label} hint={hint} current={String(cur ?? '–')} changed={(v[group][k] ?? '') !== ''}>
      <input type="text" inputMode="decimal" placeholder="unverändert" value={v[group][k] ?? ''} onInput={(e) => set({ ...v, [group]: { ...v[group], [k]: val(e) } })} />
    </Field>
  );
  return (
    <div class="knobgrid">
      {Object.keys(balance?.experience ?? {}).map((k) => text('experience', k, EXP_LABELS[k]?.label ?? k, EXP_LABELS[k]?.hint ?? `experience.${k} in balance.yaml`, balance?.experience[k]))}
      {Object.keys(balance?.levels ?? {}).map((k) => text('levels', k, LEVEL_LABELS[k]?.label ?? k, LEVEL_LABELS[k]?.hint ?? `levels.${k}`, balance?.levels[k]))}
      <Field label="Truppengröße für die Armee-Stufe" hint="Wie viele der stärksten Figuren die „Armee-Stufe“ bilden (simulation.armySize). Wirkt auf die Stufe, die Leutnants und die Ampel messen." current={String(balance?.armySize ?? '–')} changed={v.armySize !== ''}>
        <input type="text" inputMode="numeric" placeholder="unverändert" value={v.armySize} onInput={(e) => set({ ...v, armySize: val(e) })} />
      </Field>
      <Field label="Stufenkurve skalieren (%)" hint="Alle EP-Kosten der Stufenkurve (levelCurve) mit diesem Prozentsatz malnehmen. 100 = unverändert, 80 = Stufen kommen schneller." current="100" changed={v.curveFactor !== ''}>
        <input type="text" inputMode="decimal" placeholder="100" value={v.curveFactor} onInput={(e) => set({ ...v, curveFactor: val(e) })} />
      </Field>
      <Field label="EP einer einzelnen Stufe" hint="Setzt die EP-Kosten einer einzelnen Stufe (Stufe 1 = der Sprung von 1 auf 2)." current={balance ? `Stufe 1: ${balance.levelCurve[0]}, Stufe 10: ${balance.levelCurve[9]}` : '–'} changed={v.curveLevel.level !== ''}>
        <span class="inline2">
          <input type="text" inputMode="numeric" placeholder="Stufe" value={v.curveLevel.level} onInput={(e) => set({ ...v, curveLevel: { ...v.curveLevel, level: val(e) } })} />
          <input type="text" inputMode="numeric" placeholder="EP" value={v.curveLevel.value} onInput={(e) => set({ ...v, curveLevel: { ...v.curveLevel, value: val(e) } })} />
        </span>
      </Field>
    </div>
  );
}
