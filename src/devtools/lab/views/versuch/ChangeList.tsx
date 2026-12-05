/** The list of changes: one row per changed value, a row opens its editor, the cross takes it back. Empty: one sentence and the one action. */
import type { ChangeGroup, ChangeItem } from '../../model/versuchDraft';
import { VERSUCH } from '../../strings/versuch';
import { Button, IconButton } from '../../ui/Button';
import { Icon } from '../../ui/Icon';
import { EmptyState } from '../../ui/States';
import './changes.css';

export function ChangeList({ items, measured, onOpen, onRemove, onAdd }: { items: ChangeItem[]; /** the changes of the result on show, when the draft holds none (an address, an earlier try) */ measured?: readonly string[]; onOpen: (group: ChangeGroup) => void; onRemove: (id: string) => void; onAdd: () => void }) {
  if (!items.length && measured?.length)
    return (
      <section class="vc" aria-labelledby="vc-title">
        <h2 class="t-title vc-title" id="vc-title">
          {VERSUCH.measuredTitle}
        </h2>
        <ul class="vc-list">
          {measured.map((text) => (
            <li class="vc-row" key={text}>
              <span class="vc-main vc-static">{text}</span>
            </li>
          ))}
        </ul>
      </section>
    );
  if (!items.length)
    return (
      <section class="vc" aria-label={VERSUCH.changes}>
        <EmptyState
          title={VERSUCH.emptyChanges}
          text={VERSUCH.emptyChangesText}
          action={
            <Button variant="primary" onClick={onAdd}>
              {VERSUCH.addChange}
            </Button>
          }
        />
      </section>
    );
  return (
    <section class="vc" aria-labelledby="vc-title">
      <h2 class="t-title vc-title" id="vc-title">
        {VERSUCH.changes}
      </h2>
      <ul class="vc-list">
        {items.map((item) => (
          <li class="vc-row" key={item.id}>
            <button type="button" class="vc-main" onClick={() => onOpen(item.group)}>
              <span class="vc-text">
                <span class="vc-name">{item.title}</span>
                {item.was !== undefined && <span class="vc-was">{VERSUCH.was(item.was)}</span>}
              </span>
              <span class="vc-value">{item.value}</span>
            </button>
            <IconButton label={`${VERSUCH.remove}: ${item.title}`} onClick={() => onRemove(item.id)}>
              <Icon name="close" size={18} />
            </IconButton>
          </li>
        ))}
      </ul>
    </section>
  );
}
