import type { ChipState } from '../model/chip';
import { STATUS_CHIP } from '../strings/shared';

const TEXT = (s: ChipState): string => (s.kind === 'running' ? STATUS_CHIP.running(s.percent) : s.kind === 'queued' ? STATUS_CHIP.queued : s.kind === 'stale' ? STATUS_CHIP.stale : s.kind === 'current' ? STATUS_CHIP.current : STATUS_CHIP.none);

/** The chip at the foot of the sidebar: "Stand aktuell", "Veraltet" or a small progress bar with "Läuft 62 %". Opens Läufe. */
export function StatusChip({ state, href }: { state: ChipState; href: string }) {
  return (
    <a class={`chip chip-${state.kind}`} href={href} aria-label={`${TEXT(state)}. ${STATUS_CHIP.open}`}>
      {state.kind === 'running' ? <progress class="chip-bar" max={100} value={state.percent} aria-hidden="true" /> : <span class="chip-dot" aria-hidden="true" />}
      <span class="chip-text">{TEXT(state)}</span>
    </a>
  );
}
