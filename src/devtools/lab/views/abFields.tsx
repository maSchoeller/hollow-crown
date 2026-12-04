/** Shared bits of the A/B builder panels: one labelled knob row. */
import type { ComponentChildren } from 'preact';
import { Term } from '../Tip';

export const diffWord: Record<string, string> = { easy: 'leicht', normal: 'normal', hard: 'schwer' };
export const val = (e: Event) => (e.target as HTMLInputElement).value;

export function Field({ label, hint, current, children, changed }: { label: string; hint: string; current?: string; children: ComponentChildren; changed?: boolean }) {
  return (
    <label class={`knob2${changed ? ' knob2-changed' : ''}`}>
      <span class="knob2-label">
        <Term text={hint}>{label}</Term>
        {current !== undefined && <span class="muted small"> · jetzt {current}</span>}
      </span>
      {children}
    </label>
  );
}
