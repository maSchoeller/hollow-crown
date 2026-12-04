/** Tooltip for terms: shows on hover and keyboard focus; the text is also the accessible description. */
import type { ComponentChildren } from 'preact';
import { useId } from 'preact/hooks';

export function Tip({ text, children, wide }: { text: string; children: ComponentChildren; wide?: boolean }) {
  const id = useId();
  return (
    <span class="tip" tabIndex={0} aria-describedby={id}>
      {children}
      <span class={`tip-body${wide ? ' tip-wide' : ''}`} role="tooltip" id={id}>
        {text}
      </span>
    </span>
  );
}

/** A term with a dotted underline that explains itself. */
export const Term = ({ text, children }: { text: string; children: ComponentChildren }) => (
  <Tip text={text}>
    <span class="term">{children}</span>
  </Tip>
);
