/** The sheet in which a change is made: first the kind of change, then the knobs of that kind. Edits go into the draft at once. */
import { useEffect, useRef, useState } from 'preact/hooks';
import type { Difficulty } from '../../../../core';
import type { ContentView, LabMeta } from '../../../../lab/balanceApi';
import { CHANGE_GROUPS, resetGroup, type ChangeGroup, type Draft } from '../../model/versuchDraft';
import { VERSUCH } from '../../strings/versuch';
import { Button } from '../../ui/Button';
import { Icon } from '../../ui/Icon';
import { ListRow } from '../../ui/ListRow';
import { Sheet } from '../../ui/Sheet';
import type { VariantState } from '../../model/versuchKnobs';
import { ArmyEditor } from './ArmyEditor';
import { EnemyEditor } from './EnemyEditor';
import { PlayerEditor } from './PlayerEditor';
import { RulesEditor } from './RulesEditor';
import { UnitsEditor } from './UnitsEditor';
import './editor.css';

export interface ChangeSheetProps {
  /** the kind to edit; without it the sheet starts with the choice of a kind */
  group?: ChangeGroup | undefined;
  draft: Draft;
  update: (f: (d: Draft) => Draft) => void;
  meta: Pick<LabMeta, 'profiles' | 'styleKnobs' | 'patchOps'>;
  balance: ContentView['balance'] | undefined;
  missions: Array<{ id: string; name: string }>;
  scopePlayer: string;
  /** the difficulty the enemy editor opens on */
  initialDifficulty: Difficulty;
  initialMission: string | undefined;
  inRun: (profile: string) => boolean;
  onClose: () => void;
}

export function ChangeSheet(p: ChangeSheetProps) {
  const [group, setGroup] = useState<ChangeGroup | undefined>(p.group);
  const body = useRef<HTMLDivElement>(null);
  // after the choice of a kind the first field takes the focus (the sheet itself only focuses on opening)
  useEffect(() => {
    if (group && p.group !== group) body.current?.querySelector<HTMLElement>('input, select, textarea, button')?.focus();
  }, [group]);
  const setV = (v: VariantState) => p.update((d) => ({ ...d, v }));
  const title = group ? VERSUCH.kinds[group].title : VERSUCH.kindTitle;
  return (
    <Sheet
      title={title}
      width={640}
      onClose={p.onClose}
      footer={
        group ? (
          <>
            <Button variant="text" onClick={() => p.update((d) => resetGroup(d, group))}>
              {VERSUCH.resetGroup}
            </Button>
            <Button variant="primary" onClick={p.onClose}>
              {VERSUCH.done}
            </Button>
          </>
        ) : undefined
      }
    >
      <div ref={body}>
        {!group && (
          <div class="ve-kinds">
            {CHANGE_GROUPS.map((g) => (
              <ListRow key={g} title={VERSUCH.kinds[g].title} subtitle={VERSUCH.kinds[g].text} onClick={() => setGroup(g)} />
            ))}
          </div>
        )}
        {group && (
          <>
            {!p.group && (
              <button type="button" class="ve-back" onClick={() => setGroup(undefined)}>
                <Icon name="back" size={18} />
                {VERSUCH.back}
              </button>
            )}
            {group === 'enemy' && <EnemyEditor v={p.draft.v} setV={setV} balance={p.balance} initial={p.initialDifficulty} />}
            {group === 'rules' && <RulesEditor v={p.draft.v} setV={setV} balance={p.balance} />}
            {group === 'army' && <ArmyEditor v={p.draft.v} setV={setV} meta={p.meta} />}
            {group === 'units' && <UnitsEditor v={p.draft.v} setV={setV} missions={p.missions} initial={p.initialMission} />}
            {group === 'player' && (
              <PlayerEditor
                value={p.draft.player}
                onChange={(player) =>
                  p.update((d) => {
                    const { player: _drop, ...rest } = d;
                    return player ? { ...rest, player } : rest;
                  })
                }
                meta={p.meta}
                scopePlayer={p.scopePlayer}
                inRun={p.inRun}
              />
            )}
          </>
        )}
      </div>
    </Sheet>
  );
}
