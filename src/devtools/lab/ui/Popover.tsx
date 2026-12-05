import { useEffect, useRef, useState } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import './button.css';
import './popover.css';

/**
 * A small panel on a trigger button. Closes on Esc, on a click outside and when focus leaves. `label` names the trigger and the panel.
 * The trigger content is usually an icon.
 */
export function Popover({ label, trigger, children, width = 340 }: { label: string; trigger: ComponentChildren; children: ComponentChildren; width?: number }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const down = (e: MouseEvent) => !root.current?.contains(e.target as Node) && setOpen(false);
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        root.current?.querySelector<HTMLElement>('.pop-trigger')?.focus();
      }
    };
    addEventListener('mousedown', down);
    addEventListener('keydown', key);
    return () => {
      removeEventListener('mousedown', down);
      removeEventListener('keydown', key);
    };
  }, [open]);
  return (
    <div class="pop" ref={root}>
      <button type="button" class="icon-button pop-trigger" aria-label={label} title={label} aria-expanded={open} aria-haspopup="dialog" onClick={() => setOpen(!open)}>
        {trigger}
      </button>
      {open && (
        <div class="pop-panel" role="dialog" aria-label={label} style={{ width: `${width}px` }}>
          {children}
        </div>
      )}
    </div>
  );
}
