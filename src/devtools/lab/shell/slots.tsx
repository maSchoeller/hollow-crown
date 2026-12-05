/** Toolbar and inspector slots: a view renders `<ToolbarSlot>` and `<InspectorSlot>` anywhere in its tree; the content appears in the shell. */
import { createPortal } from 'preact/compat';
import { createContext, type ComponentChildren } from 'preact';
import { useContext } from 'preact/hooks';

export interface SlotTargets {
  toolbar: HTMLElement | null;
  inspector: HTMLElement | null;
}

export const SlotContext = createContext<SlotTargets>({ toolbar: null, inspector: null });

const Slot = ({ target, children }: { target: keyof SlotTargets; children: ComponentChildren }) => {
  const el = useContext(SlotContext)[target];
  return el ? createPortal(children, el) : null;
};

/** The controls of the view, left side of the toolbar (never a repeated view title). */
export const ToolbarSlot = ({ children }: { children: ComponentChildren }) => <Slot target="toolbar">{children}</Slot>;
/** The content of the inspector column for this view. */
export const InspectorSlot = ({ children }: { children: ComponentChildren }) => <Slot target="inspector">{children}</Slot>;
