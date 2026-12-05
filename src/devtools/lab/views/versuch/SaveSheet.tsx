/** "Als Lauf speichern": the measured variant under a name of its own, so the next measurement does not replace it. */
import { useState } from 'preact/hooks';
import { isRunName, runNameOf } from '../../model/versuchRun';
import { VERSUCH } from '../../strings/versuch';
import { Button } from '../../ui/Button';
import { Sheet } from '../../ui/Sheet';
import { Field, val } from './fields';

export function SaveSheet({ existing, onSave, onClose }: { existing: readonly string[]; onSave: (name: string) => void; onClose: () => void }) {
  const [text, setText] = useState('');
  const name = runNameOf(text);
  const valid = name !== '' && isRunName(name);
  const replaces = valid && existing.includes(name);
  const submit = () => valid && onSave(name);
  return (
    <Sheet
      title={VERSUCH.saveTitle}
      width={480}
      onClose={onClose}
      footer={
        <>
          <Button variant="text" onClick={onClose}>
            {VERSUCH.cancel}
          </Button>
          <Button variant="primary" disabled={!valid} onClick={submit}>
            {VERSUCH.save}
          </Button>
        </>
      }
    >
      <form
        class="ve"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <Field label={VERSUCH.saveName} hint={text && !valid ? VERSUCH.saveBadName : replaces ? VERSUCH.saveReplaces : name !== text && name ? name : undefined}>
          <input class="ve-input" type="text" value={text} placeholder={VERSUCH.saveNamePlaceholder} onInput={(e) => setText(val(e))} />
        </Field>
      </form>
    </Sheet>
  );
}
