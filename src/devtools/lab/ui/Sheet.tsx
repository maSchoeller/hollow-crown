import { useEffect, useRef } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import { WORD } from '../strings/shared';
import { IconButton } from './Button';
import { Icon } from './Icon';
import './sheet.css';

/** Where Tab goes inside a trap: the last item when Shift+Tab leaves the first, the first when Tab leaves the last, else nowhere (the browser moves on). Pure. */
export function wrapTarget<T>(items: readonly T[], active: T | null, shift: boolean): T | undefined {
  const first = items[0];
  const last = items[items.length - 1];
  if (first === undefined || last === undefined) return undefined;
  if (shift && active === first) return last;
  if (!shift && active === last) return first;
  return undefined;
}

const FOCUSABLE = 'a[href],button:not(:disabled),input:not(:disabled),select:not(:disabled),textarea:not(:disabled),[tabindex]:not([tabindex="-1"])';

/** A modal sheet over a scrim: Esc and the scrim close it, focus moves in and returns, Tab stays inside. Footer holds the actions. */
export function Sheet({ title, onClose, children, footer, width = 480 }: { title: string; onClose: () => void; children: ComponentChildren; footer?: ComponentChildren; width?: number }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    (box.current?.querySelector<HTMLElement>(FOCUSABLE) ?? box.current)?.focus();
    return () => before?.focus?.();
  }, []);
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      onClose();
    } else if (e.key === 'Tab' && box.current) {
      const items = [...box.current.querySelectorAll<HTMLElement>(FOCUSABLE)];
      const target = wrapTarget(items, document.activeElement as HTMLElement | null, e.shiftKey);
      if (target) {
        e.preventDefault();
        target.focus();
      }
    }
  };
  return (
    <div class="scrim" onMouseDown={(e) => e.target === e.currentTarget && onClose()} onKeyDown={onKey}>
      <div class="sheet" role="dialog" aria-modal="true" aria-label={title} ref={box} tabIndex={-1} style={{ width: `min(${width}px, calc(100vw - 32px))` }}>
        <header class="sheet-head">
          <h2 class="t-title">{title}</h2>
          <IconButton label={WORD.close} onClick={onClose}>
            <Icon name="close" size={20} />
          </IconButton>
        </header>
        <div class="sheet-body">{children}</div>
        {footer && <footer class="sheet-foot">{footer}</footer>}
      </div>
    </div>
  );
}
