/** Form pieces of the change editor: one labelled value with "jetzt ..." and a one-line hint. */
import type { ComponentChildren, JSX } from 'preact';
import { VERSUCH } from '../../strings/versuch';
import './editor.css';
import { Select } from '../../ui/Select';

export const val = (e: Event): string => (e.target as HTMLInputElement).value;

/** A label, the value now (right), the control, and a hint. A changed field carries the accent bar. */
export function Field({ label, now, hint, changed, group, children }: { label: string; now?: string | undefined; hint?: string | undefined; changed?: boolean | undefined; /** several controls (buttons, two inputs): a group, not a label, so a click on the words does not press the first button */ group?: boolean; children: ComponentChildren }) {
  const body = (
    <>
      <span class="ve-label">{label}</span>
      {now !== undefined && <span class="ve-now">{VERSUCH.now(now)}</span>}
      <span class="ve-control">{children}</span>
      {hint && <span class="ve-hint">{hint}</span>}
    </>
  );
  const cls = `ve-field${changed ? ' ve-field-changed' : ''}`;
  return group ? (
    <div class={cls} role="group" aria-label={label}>
      {body}
    </div>
  ) : (
    <label class={cls}>{body}</label>
  );
}

/** A one-line text input that says "unverändert" while empty. */
export function TextInput({ value, onInput, numeric, placeholder, ...rest }: { value: string; onInput: (v: string) => void; numeric?: boolean; placeholder?: string } & Omit<JSX.InputHTMLAttributes<HTMLInputElement>, 'value' | 'onInput' | 'placeholder'>) {
  return <input class="ve-input" type="text" inputMode={numeric ? 'numeric' : 'decimal'} placeholder={placeholder ?? VERSUCH.unchangedWord} value={value} onInput={(e) => onInput(val(e))} {...rest} />;
}

/** A select whose first option is "unverändert". */
export function ChoiceSelect({ value, options, onChange, label }: { value: string; options: Array<{ value: string; label: string }>; onChange: (v: string) => void; label: string }) {
  return (
    <Select class="ve-input" label={label} value={value} onChange={onChange}>
      <option value="">{VERSUCH.unchangedWord}</option>
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </Select>
  );
}

/** A titled block of fields inside an editor. */
export function Group({ title, children }: { title?: string; children: ComponentChildren }) {
  return (
    <section class="ve-group">
      {title && <h3 class="ve-group-title">{title}</h3>}
      <div class="ve-grid">{children}</div>
    </section>
  );
}
