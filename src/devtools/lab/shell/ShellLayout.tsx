/**
 * The frame: sidebar, toolbar with its slot, content, collapsible inspector slot. Pure layout (no hooks), so it renders from
 * plain props; the data, the route and the dialogs are `LabApp`'s business.
 */
import type { ComponentChildren, Ref } from 'preact';
import type { ChipState } from '../model/chip';
import type { ViewId } from '../model/route';
import { SHELL_LABEL, WORD } from '../strings/shared';
import { Button, IconButton } from '../ui/Button';
import { Icon } from '../ui/Icon';
import { Popover } from '../ui/Popover';
import { HelpContent } from './HelpContent';
import { Sidebar } from './Sidebar';

export interface ShellLayoutProps {
  view: ViewId;
  hrefOf: (v: ViewId) => string;
  chip: ChipState;
  chipHref: string;
  inspectorOpen: boolean;
  onToggleInspector: () => void;
  onStartRun: () => void;
  startDisabled?: boolean;
  toolbarRef: Ref<HTMLDivElement>;
  inspectorRef: Ref<HTMLDivElement>;
  children: ComponentChildren;
}

export function ShellLayout(p: ShellLayoutProps) {
  return (
    <div class={`shell${p.inspectorOpen ? '' : ' shell-no-inspector'}`}>
      <Sidebar view={p.view} hrefOf={p.hrefOf} chip={p.chip} chipHref={p.chipHref} />
      <div class="main">
        <header class="toolbar">
          <div class="toolbar-slot" ref={p.toolbarRef} />
          <div class="toolbar-end">
            <Popover label={WORD.help} trigger={<Icon name="help" />}>
              <HelpContent />
            </Popover>
            <IconButton label={p.inspectorOpen ? WORD.inspectorHide : WORD.inspectorShow} pressed={p.inspectorOpen} onClick={p.onToggleInspector}>
              <Icon name="inspector" />
            </IconButton>
            <Button variant="primary" onClick={p.onStartRun} disabled={p.startDisabled}>
              {WORD.startRun}
            </Button>
          </div>
        </header>
        <main class="content" id="lab-content" aria-label={SHELL_LABEL.content}>
          {p.children}
        </main>
      </div>
      <aside class="inspector" aria-label={SHELL_LABEL.inspector} hidden={!p.inspectorOpen}>
        <div class="inspector-slot" ref={p.inspectorRef} />
      </aside>
    </div>
  );
}
