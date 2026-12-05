/** Editor "Einheiten": the enemy units of one mission (level, on which difficulty they appear), reinforcement waves and deploy slots. */
import { useEffect, useState } from 'preact/hooks';
import type { Difficulty } from '../../../../core';
import type { ContentUnit } from '../../../../lab/balanceApi';
import { mapContentResource, useResource } from '../../data';
import { DIFFICULTY_LABEL } from '../../strings/shared';
import { VERSUCH } from '../../strings/versuch';
import { ErrorState, LoadingState } from '../../ui/States';
import { DIFFS, type MapEdit, type UnitEdit, type VariantState } from '../../model/versuchKnobs';
import { Field, TextInput } from './fields';
import { Select } from '../../ui/Select';

function UnitRow({ u, edit, onEdit }: { u: ContentUnit; edit: UnitEdit | undefined; onEdit: (e: UnitEdit) => void }) {
  const tags = edit?.difficulty ?? u.difficulty ?? [...DIFFS];
  const delta = edit?.levelDelta ?? 0;
  const name = u.id ?? VERSUCH.unitFigure(u.path.replace(/.*\[(\d+)\]$/, '$1'));
  const toggle = (d: string) => onEdit({ levelDelta: delta, difficulty: tags.includes(d) ? tags.filter((x) => x !== d) : [...tags, d] });
  const changed = delta !== 0 || (!!edit?.difficulty && JSON.stringify([...edit.difficulty].sort()) !== JSON.stringify([...(u.difficulty ?? DIFFS)].sort()));
  return (
    <li class={`ve-unit${changed ? ' ve-unit-changed' : ''}`}>
      <span class="ve-unit-name">
        <span class="ve-unit-title">
          {name}
          {u.boss && <span class="ve-badge">{VERSUCH.unitBoss}</span>}
        </span>
        <span class="ve-hint">
          {u.classId}, {VERSUCH.unitLevelWord} {u.level}
          {delta ? ` → ${u.level + delta}` : ''}
        </span>
      </span>
      <span class="ve-stepper">
        <button type="button" class="ve-step" aria-label={VERSUCH.unitLevelLess} onClick={() => onEdit({ ...(edit ?? { levelDelta: 0 }), levelDelta: delta - 1 })}>
          −
        </button>
        <output class="ve-step-value">{delta > 0 ? `+${delta}` : delta}</output>
        <button type="button" class="ve-step" aria-label={VERSUCH.unitLevelMore} onClick={() => onEdit({ ...(edit ?? { levelDelta: 0 }), levelDelta: delta + 1 })}>
          +
        </button>
      </span>
      <span class="ve-tags" role="group" aria-label={VERSUCH.unitOn(name)}>
        {DIFFS.map((d) => (
          <button key={d} type="button" class="ve-tag" aria-pressed={tags.includes(d)} title={VERSUCH.unitOn(DIFFICULTY_LABEL[d as Difficulty])} onClick={() => toggle(d)}>
            {DIFFICULTY_LABEL[d as Difficulty]}
          </button>
        ))}
      </span>
    </li>
  );
}

export function UnitsEditor({ v, setV, missions, initial }: { v: VariantState; setV: (next: VariantState) => void; missions: Array<{ id: string; name: string }>; initial: string | undefined }) {
  const [node, setNode] = useState(initial && missions.some((m) => m.id === initial) ? initial : (missions[0]?.id ?? ''));
  useEffect(() => {
    if (!missions.some((m) => m.id === node)) setNode(missions[0]?.id ?? '');
  }, [missions.map((m) => m.id).join()]);
  const res = useResource(node ? mapContentResource(node) : undefined);
  if (!missions.length) return <p class="ve-note">{VERSUCH.unitsNone}</p>;
  const edit: MapEdit = v.maps[node] ?? { units: {}, waveTurn: {} };
  const put = (e: MapEdit) => setV({ ...v, maps: { ...v.maps, [node]: e } });
  const m = res.data?.map;
  return (
    <div class="ve">
      <label class="ve-field ve-field-inline">
        <span class="ve-label">{VERSUCH.unitsMission}</span>
        <span class="ve-control">
          <Select class="ve-input" value={node} onChange={setNode}>
            {missions.map((n) => (
              <option key={n.id} value={n.id}>
                {n.name}
              </option>
            ))}
          </Select>
        </span>
      </label>
      {res.status === 'error' && !m && <ErrorState title={VERSUCH.unitsFailed} message={res.error ?? ''} onRetry={res.reload} />}
      {res.status !== 'error' && !m && <LoadingState text={VERSUCH.unitsLoading} />}
      {m && (
        <>
          <section class="ve-group">
            <h3 class="ve-group-title">{VERSUCH.unitsEnemies}</h3>
            <ul class="ve-units">
              {m.units.map((u) => (
                <UnitRow key={u.path} u={u} edit={edit.units[u.path]} onEdit={(e) => put({ ...edit, units: { ...edit.units, [u.path]: e } })} />
              ))}
            </ul>
          </section>
          {m.reinforcements.map((w) => (
            <section class="ve-group" key={w.index}>
              <h3 class="ve-group-title">{VERSUCH.unitsWave(w.index + 1)}</h3>
              <div class="ve-grid">
                <Field label={VERSUCH.waveRound} now={String(w.turn ?? '–')} changed={edit.waveTurn[w.index] !== undefined && edit.waveTurn[w.index] !== w.turn}>
                  <TextInput numeric value={edit.waveTurn[w.index] === undefined ? '' : String(edit.waveTurn[w.index])} onInput={(x) => {
                      const { [w.index]: _drop, ...rest } = edit.waveTurn;
                      put({ ...edit, waveTurn: x === '' ? rest : { ...rest, [w.index]: Number(x) } });
                    }} />
                </Field>
              </div>
              <ul class="ve-units">
                {w.units.map((u) => (
                  <UnitRow key={u.path} u={u} edit={edit.units[u.path]} onEdit={(e) => put({ ...edit, units: { ...edit.units, [u.path]: e } })} />
                ))}
              </ul>
            </section>
          ))}
          {m.deploySlots && (
            <section class="ve-group">
              <div class="ve-grid">
                <Field label={VERSUCH.deploySlots.label} now={String(m.deploySlots.length)} hint={VERSUCH.deploySlots.hint} changed={edit.deploySlots !== undefined}>
                  <TextInput
                    numeric
                    value={edit.deploySlots === undefined ? '' : String(edit.deploySlots)}
                    onInput={(x) => {
                      const { deploySlots: _drop, ...rest } = edit;
                      put(x === '' ? rest : { ...rest, deploySlots: Number(x) });
                    }}
                  />
                </Field>
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
