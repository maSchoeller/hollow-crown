import type { ComponentChildren } from 'preact';
import './select.css';

export interface SelectProps {
  value: string;
  onChange: (value: string) => void;
  /** the accessible name when no visible label wraps the select */
  label?: string;
  /** `bare`: a quiet toolbar control without a border; `field`: a bordered form field */
  variant?: 'field' | 'bare';
  /** extra classes of the caller (sizing only) */
  class?: string;
  disabled?: boolean;
  children: ComponentChildren;
}

/** The one native select of the lab: hit target of 44 px, visible focus ring, system look of the arrow. */
export function Select({ value, onChange, label, variant = 'field', class: extra, disabled, children }: SelectProps) {
  return (
    <select class={`ui-select ui-select-${variant}${extra ? ` ${extra}` : ''}`} value={value} disabled={disabled} {...(label ? { 'aria-label': label } : {})} onChange={(e) => onChange((e.currentTarget as HTMLSelectElement).value)}>
      {children}
    </select>
  );
}
