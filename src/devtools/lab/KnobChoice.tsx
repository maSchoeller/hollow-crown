/** The control of a `choice` style knob (balancing lab): a select over the knob's options, plus the unset state when the knob has one. */
import type { StyleKnob, StyleValue } from '../../lab/balanceApi';

/** `undefined` = unset (the field is left out of the style and inherits). */
export function KnobChoice({ knob, value, onChange }: { knob: StyleKnob; value: StyleValue | undefined; onChange: (v: StyleValue | undefined) => void }) {
  const options = knob.options ?? [];
  const selected = value === undefined ? '' : String(options.findIndex((o) => o.value === value));
  return (
    <select
      value={selected}
      onChange={(e) => {
        const v = (e.target as HTMLSelectElement).value;
        onChange(v === '' ? undefined : options[Number(v)]?.value);
      }}
    >
      {knob.inherit !== undefined && <option value="">{knob.inherit}</option>}
      {options.map((o, i) => (
        <option key={i} value={String(i)}>
          {o.label}
        </option>
      ))}
    </select>
  );
}

/** The text of a knob's default for "Standard-KI: ...". */
export function knobDefaultText(knob: StyleKnob, num: (n: number, digits: number) => string): string {
  if (knob.default === null) return knob.inherit ?? 'ungesetzt';
  if (knob.type === 'choice') return knob.options?.find((o) => o.value === knob.default)?.label ?? String(knob.default);
  if (knob.type === 'boolean') return knob.default ? 'ja' : 'nein';
  return num(knob.default as number, knob.step < 1 ? 2 : 0);
}
