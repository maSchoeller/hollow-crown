/** A/B builder: the army side of the variant (levels, gear, promotion, free patches of the player's army). */
import type { LabMeta } from '../../../lab/balanceApi';
import type { VariantState } from './abKnobs';
import { Field, val } from './abFields';

export function ArmyPanel({ v, set, meta }: { v: VariantState; set: (s: VariantState) => void; meta: LabMeta }) {
  const a = v.army;
  const up = (patch: Partial<typeof a>) => set({ ...v, army: { ...a, ...patch } });
  return (
    <div class="armypanel">
      <div class="toolbar-group" role="group" aria-label="Armee der Variante">
        <button type="button" class={`seg${a.mode === 'keep' ? ' seg-on' : ''}`} onClick={() => up({ mode: 'keep' })}>
          Armee der Basis behalten
        </button>
        <button type="button" class={`seg${a.mode === 'synthetic' ? ' seg-on' : ''}`} onClick={() => up({ mode: 'synthetic', level: a.level || 'E+0' })}>
          Künstliche Armee
        </button>
      </div>
      <p class="muted small">{a.mode === 'keep' ? 'Die Variante spielt mit derselben Armee wie die Basis. Ist die Basis eine künstliche Armee, lassen sich Schmiede, Beförderung und Patch zusätzlich einstellen.' : meta.armyKinds.find((k) => k.kind === 'synthetic')?.description}</p>
      <div class="knobgrid">
        {a.mode === 'synthetic' && (
          <Field label="Stufe der Armee" hint="Eine Zahl (5 = alle auf Stufe 5) oder E+1 für „erwartete Stufe der Mission plus 1“. E−1 ist eine Stufe darunter." changed>
            <input type="text" value={a.level} onInput={(e) => up({ level: val(e) })} />
          </Field>
        )}
        <Field label="Schmiedestufe der Waffe" hint="Schmiedestufe 0 bis 5 der Hauptwaffe aller Figuren." changed={a.weaponUpgrade !== ''}>
          <input type="text" inputMode="numeric" placeholder="unverändert" value={a.weaponUpgrade} onInput={(e) => up({ weaponUpgrade: val(e) })} />
        </Field>
        <Field label="Schmiedestufe der Rüstung" hint="Schmiedestufe 0 bis 5 aller Rüstungsteile (Kopf, Körper, Nebenhand)." changed={a.armorUpgrade !== ''}>
          <input type="text" inputMode="numeric" placeholder="unverändert" value={a.armorUpgrade} onInput={(e) => up({ armorUpgrade: val(e) })} />
        </Field>
        <Field label="Beförderung" hint="Befördert jede Figur, die die Beförderungsstufe erreicht hat, in die Profi-Klasse Pfad a (erste) oder b (zweite)." changed={a.promote !== ''}>
          <select value={a.promote} onChange={(e) => up({ promote: val(e) as '' | 'a' | 'b' })}>
            <option value="">unverändert</option>
            <option value="a">Pfad a</option>
            <option value="b">Pfad b</option>
          </select>
        </Field>
      </div>
      <details class="patchbox">
        <summary>Weitere Operationen (Patch): Gegenstände, Runen, Fertigkeiten, Bindungen, Räume, Gold, Einsatzgröße …</summary>
        <p class="muted small">
          Eine Operation je Zeile als JSON. Sie wirken auf eine künstliche Armee, in der angegebenen Reihenfolge. Beispiele: <code>{'{"op":"upgrade","slot":"mainHand","level":3}'}</code>, <code>{'{"op":"deploy","strategy":"strongest","max":4}'}</code>
        </p>
        <ul class="opslist">
          {meta.patchOps.map((o) => (
            <li key={o.op}>
              <button type="button" class="linklike" onClick={() => up({ patch: `${a.patch}${a.patch && !a.patch.endsWith('\n') ? '\n' : ''}{"op":"${o.op}"}` })} title="Als Zeile einfügen">
                <code>{o.op}</code>
              </button>{' '}
              <span class="muted small">{o.description}</span>
            </li>
          ))}
        </ul>
        <textarea rows={4} class="mono" value={a.patch} onInput={(e) => up({ patch: val(e) })} aria-label="Patch-Operationen als JSON" />
      </details>
    </div>
  );
}
