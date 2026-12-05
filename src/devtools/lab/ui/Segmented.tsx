import './segmented.css';

export interface SegmentOption<T extends string> {
  value: T;
  label: string;
  disabled?: boolean;
}

/** Segmented control: one choice of a few, always visible. `label` names the group for assistive tech. */
export function Segmented<T extends string>({ value, options, onChange, label }: { value: T | undefined; options: Array<SegmentOption<T>>; onChange: (v: T) => void; label: string }) {
  return (
    <div class="segmented" role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} type="button" class="segmented-item" aria-pressed={o.value === value} disabled={o.disabled} onClick={() => o.value !== value && onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}
