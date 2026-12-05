import { VIEW_IDS, type ViewId } from '../model/route';
import { PRODUCT, VIEW_LABEL, VIEW_NAV_LABEL } from '../strings/shared';
import type { ChipState } from '../model/chip';
import { Icon } from '../ui/Icon';
import { StatusChip } from './StatusChip';

/** Product name, five view items with icon and label, the status chip at the bottom. */
export function Sidebar({ view, hrefOf, chip, chipHref }: { view: ViewId; hrefOf: (v: ViewId) => string; chip: ChipState; chipHref: string }) {
  return (
    <nav class="sidebar" aria-label={VIEW_NAV_LABEL}>
      <div class="brand">{PRODUCT}</div>
      <ul class="nav-list">
        {VIEW_IDS.map((v) => (
          <li key={v}>
            <a class="nav-item" href={hrefOf(v)} aria-current={v === view ? 'page' : undefined}>
              <Icon name={v} />
              <span class="nav-label">{VIEW_LABEL[v]}</span>
            </a>
          </li>
        ))}
      </ul>
      <StatusChip state={chip} href={chipHref} />
    </nav>
  );
}
