/** Editor "Gegnerstärke": the knobs of balance.yaml `difficulty.<d>`, one difficulty at a time. */
import { useState } from 'preact/hooks';
import type { Difficulty } from '../../../../core';
import type { ContentView } from '../../../../lab/balanceApi';
import { knobWord } from '../../model/versuchDraft';
import { DIFFICULTY_LABEL } from '../../strings/shared';
import { ENEMY_CHOICES, ENEMY_KNOBS, VERSUCH } from '../../strings/versuch';
import { Disclosure } from '../../ui/Disclosure';
import { Segmented } from '../../ui/Segmented';
import { DIFF_KNOBS, DIFFS, type DiffKnob, type VariantState } from '../../model/versuchKnobs';
import { ChoiceSelect, Field, Group, TextInput } from './fields';

export interface VariantEditorProps {
  v: VariantState;
  setV: (next: VariantState) => void;
  balance: ContentView['balance'] | undefined;
}

const BEHAVIOUR: ReadonlySet<string> = new Set(['aiFinishDowned', 'aiDangerAware', 'aiSpreadTargets', 'ambushReinforcements', 'enemyAffixes']);
const TRI = [
  { value: '', label: VERSUCH.unchangedWord },
  { value: 'true', label: VERSUCH.on },
  { value: 'false', label: VERSUCH.off },
];

export function EnemyEditor({ v, setV, balance, initial }: VariantEditorProps & { initial: Difficulty }) {
  const [diff, setDiff] = useState<Difficulty>(initial);
  const edits = v.difficulty[diff] ?? {};
  const set = (key: string, value: string | boolean) => setV({ ...v, difficulty: { ...v.difficulty, [diff]: { ...edits, [key]: value } } });
  const field = (k: DiffKnob) => {
    const text = ENEMY_KNOBS[k.key] ?? { label: k.key, hint: '' };
    const cur = balance?.difficulty[diff]?.[k.key];
    const raw = edits[k.key];
    const changed = raw !== undefined && raw !== '';
    return (
      <Field key={k.key} label={text.label} now={cur === undefined ? VERSUCH.notSet : knobWord(k.key, cur)} hint={text.hint} changed={changed} group={k.type === 'bool'}>
        {k.type === 'bool' ? (
          <Segmented label={text.label} value={raw === undefined || raw === '' ? '' : raw ? 'true' : 'false'} options={TRI} onChange={(x) => set(k.key, x === '' ? '' : x === 'true')} />
        ) : k.type === 'choice' ? (
          <ChoiceSelect label={text.label} value={String(raw ?? '')} options={ENEMY_CHOICES[k.key] ?? []} onChange={(x) => set(k.key, x)} />
        ) : (
          <TextInput value={String(raw ?? '')} onInput={(x) => set(k.key, x)} />
        )}
      </Field>
    );
  };
  const behaviour = DIFF_KNOBS.filter((k) => BEHAVIOUR.has(k.key));
  const changedBehaviour = behaviour.filter((k) => (edits[k.key] ?? '') !== '').length;
  return (
    <div class="ve">
      <Segmented label={VERSUCH.difficultyLabel} value={diff} options={DIFFS.map((d) => ({ value: d, label: DIFFICULTY_LABEL[d] }))} onChange={setDiff} />
      <Group>{DIFF_KNOBS.filter((k) => !BEHAVIOUR.has(k.key)).map(field)}</Group>
      <Disclosure title={VERSUCH.enemyBehaviour} summary={changedBehaviour ? String(changedBehaviour) : ''} defaultOpen={changedBehaviour > 0}>
        <Group>{behaviour.map(field)}</Group>
      </Disclosure>
    </div>
  );
}
