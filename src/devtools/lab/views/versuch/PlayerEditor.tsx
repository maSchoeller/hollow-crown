/** Editor "Spielertyp vergleichen": the same cells played by another simulated player type, optionally with single behaviour values changed. */
import type { LabMeta, StyleValue } from '../../../../lab/balanceApi';
import { KnobChoice, knobDefaultText } from '../../KnobChoice';
import { num } from '../../format';
import type { PlayerChange } from '../../model/versuchDraft';
import { VERSUCH } from '../../strings/versuch';
import { Disclosure } from '../../ui/Disclosure';
import { Field, val } from './fields';
import { Select } from '../../ui/Select';

export interface PlayerEditorProps {
  value: PlayerChange | undefined;
  onChange: (next: PlayerChange | undefined) => void;
  meta: Pick<LabMeta, 'profiles' | 'styleKnobs'>;
  /** the player of the scope: the one that is compared against */
  scopePlayer: string;
  /** the run already holds the chosen player, so no new measurement is needed */
  inRun: (profile: string) => boolean;
}

export function PlayerEditor({ value, onChange, meta, scopePlayer, inRun }: PlayerEditorProps) {
  const from = meta.profiles.find((p) => p.id === scopePlayer)?.label ?? scopePlayer;
  const profile = value ? meta.profiles.find((p) => p.id === value.profile) : undefined;
  const style = value?.style ?? {};
  const changed = Object.keys(style).length;
  const setStyle = (next: PlayerChange['style']) => value && onChange({ ...value, style: next });
  return (
    <div class="ve">
      <Field label={VERSUCH.playerFrom(from)} changed={!!value}>
        <Select class="ve-input" value={value?.profile ?? ''} onChange={(v) => (v === '' ? onChange(undefined) : onChange({ profile: v, style: {} }))}>
          <option value="">{VERSUCH.playerPick}</option>
          {meta.profiles
            .filter((p) => p.id !== scopePlayer)
            .map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
                {p.reference ? ` (${VERSUCH.playerReference})` : ''}
              </option>
            ))}
        </Select>
      </Field>
      {value && <p class="ve-note">{changed === 0 && inRun(value.profile) ? VERSUCH.playerInRun : VERSUCH.playerNeedsRun}</p>}
      {value && profile && (
        <Disclosure title={VERSUCH.playerBehaviour} summary={VERSUCH.playerBehaviourSummary(changed)} defaultOpen={changed > 0}>
          <div class="ve-grid">
            {meta.styleKnobs.map((k) => {
              const own = style[k.key];
              const current = (own ?? profile.battle[k.key] ?? k.default ?? undefined) as StyleValue | undefined;
              // undefined (a choice back to "wie die Schwierigkeit") leaves the field out of the style
              const put = (x: StyleValue | undefined) => setStyle(Object.fromEntries(Object.entries({ ...style, [k.key]: x }).filter(([, y]) => y !== undefined)));
              return (
                <Field key={k.key} label={k.label} now={`${VERSUCH.playerDefault}: ${knobDefaultText(k, num)}`} hint={k.hint} changed={own !== undefined}>
                  {k.type === 'choice' ? (
                    <KnobChoice knob={k} value={current} onChange={put} />
                  ) : k.type === 'boolean' ? (
                    <input class="ve-check" type="checkbox" checked={current === true} onChange={(e) => put((e.target as HTMLInputElement).checked)} />
                  ) : (
                    <span class="ve-slider">
                      <input type="range" min={k.min} max={k.max} step={k.step} value={current as number} onInput={(e) => put(Number(val(e)))} />
                      <output>{num(current as number, k.step < 1 ? 2 : 0)}</output>
                    </span>
                  )}
                </Field>
              );
            })}
          </div>
        </Disclosure>
      )}
    </div>
  );
}
