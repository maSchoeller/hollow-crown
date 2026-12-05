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
        // capture phase: Esc closes the panel first and does not also reach a view's own Esc (Kampf leaves or clears the unit)
        e.stopPropagation();
        e.preventDefault();
        setOpen(false);
        root.current?.querySelector<HTMLElement>('.pop-trigger')?.focus();
      }
    };
    addEventListener('mousedown', down);
    addEventListener('keydown', key, true);
    return () => {
      removeEventListener('mousedown', down);
      removeEventListener('keydown', key, true);
    };
  }, [open]);
  // focus moves into the panel when it opens
  useEffect(() => {
    if (open) root.current?.querySelector<HTMLElement>('.pop-panel')?.focus();
  }, [open]);
  const onFocusOut = (e: FocusEvent) => {
    const to = e.relatedTarget as Node | null;
    if (open && to && !root.current?.contains(to)) setOpen(false);
  };
  return (
    <div class="pop" ref={root} onFocusOut={onFocusOut}>
      <button type="button" class="icon-button pop-trigger" aria-label={label} title={label} aria-expanded={open} aria-haspopup="dialog" onClick={() => setOpen(!open)}>
        {trigger}
      </button>
      {open && (
        <div class="pop-panel" role="dialog" aria-label={label} tabIndex={-1} style={{ width: `${width}px` }}>
          {children}
        </div>
      )}
    </div>
  );
}
