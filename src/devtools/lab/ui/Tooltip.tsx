import { useId } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import './tooltip.css';

/** A short text on hover or keyboard focus of the wrapped control. Never the only place for something important. */
export function Tooltip({ text, children }: { text: string; children: ComponentChildren }) {
  const id = useId();
  return (
    <span class="tooltip" aria-describedby={id}>
      {children}
      <span class="tooltip-text" role="tooltip" id={id}>
        {text}
      </span>
    </span>
  );
}
