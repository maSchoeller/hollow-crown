/** The toolbar's way to another battle: one button that says which battle this is and opens the picker in a panel. */
import { useEffect, useRef, useState } from 'preact/hooks';
import { Icon } from '../../ui/Icon';
import { KAMPF } from '../../strings/kampf';
import { Picker, type PickerProps } from './Picker';
import './pickerMenu.css';

export function PickerMenu({ summary, ...picker }: PickerProps & { summary: string }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const down = (e: MouseEvent) => !root.current?.contains(e.target as Node) && setOpen(false);
    // capture phase: Esc closes the panel first and does not also leave the view
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      e.preventDefault();
      setOpen(false);
      root.current?.querySelector<HTMLElement>('.pmenu-trigger')?.focus();
    };
    addEventListener('mousedown', down);
    addEventListener('keydown', key, true);
    return () => {
      removeEventListener('mousedown', down);
      removeEventListener('keydown', key, true);
    };
  }, [open]);
  return (
    <div class="pmenu" ref={root}>
      <button type="button" class="pmenu-trigger" aria-expanded={open} aria-haspopup="dialog" onClick={() => setOpen(!open)}>
        <span class="pmenu-text">{summary}</span>
        <Icon name="chevron" size={16} />
      </button>
      {open && (
        <div class="pmenu-panel" role="dialog" aria-label={KAMPF.picker.title}>
          <Picker
            {...picker}
            onRun={(seed) => {
              setOpen(false);
              picker.onRun(seed);
            }}
          />
        </div>
      )}
    </div>
  );
}
