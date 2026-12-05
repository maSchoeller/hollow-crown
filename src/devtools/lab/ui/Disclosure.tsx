import { useState } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import { Icon } from './Icon';
import './disclosure.css';

/**
 * A closed row that opens level-3 detail (distributions, tables, protocols). The body is only built while open, so heavy
 * charts cost nothing until asked for.
 */
export function Disclosure({ title, summary, defaultOpen = false, onToggle, children }: { title: string; summary?: string; defaultOpen?: boolean; onToggle?: (open: boolean) => void; children: ComponentChildren }) {
  const [open, setOpen] = useState(defaultOpen);
  const toggle = () => {
    setOpen(!open);
    onToggle?.(!open);
  };
  return (
    <section class="disc">
      <button type="button" class="disc-head" aria-expanded={open} onClick={toggle}>
        <span class={`disc-chev${open ? ' disc-chev-open' : ''}`}>
          <Icon name="chevron" size={18} />
        </span>
        <span class="disc-title">{title}</span>
        {summary && <span class="disc-sum">{summary}</span>}
      </button>
      {open && <div class="disc-body">{children}</div>}
    </section>
  );
}
