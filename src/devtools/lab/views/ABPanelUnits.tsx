/** A/B builder: per-mission edits (enemy units and their levels, reinforcement waves, deploy slots). */
import { useEffect, useState } from 'preact/hooks';
import type { ContentUnit, LabMeta } from '../../../lab/balanceApi';
import { mapContentResource, useResource } from '../data';
import { T } from '../text';
import { Term } from '../Tip';
import { DIFFS, type MapEdit, type UnitEdit, type VariantState } from './abKnobs';
import { diffWord, val } from './abFields';

function UnitRow({ u, edit, onEdit }: { u: ContentUnit; edit: UnitEdit | undefined; onEdit: (e: UnitEdit) => void }) {
  const tags = edit?.difficulty ?? u.difficulty ?? [...DIFFS];
  const delta = edit?.levelDelta ?? 0;
  const toggle = (d: string) => onEdit({ levelDelta: delta, difficulty: tags.includes(d) ? tags.filter((x) => x !== d) : [...tags, d] });
  const changed = delta !== 0 || (!!edit?.difficulty && JSON.stringify([...edit.difficulty].sort()) !== JSON.stringify([...(u.difficulty ?? DIFFS)].sort()));
  return (
    <tr class={changed ? 'unit-changed' : ''}>
      <td>
        {u.id ?? u.path.replace(/.*\[(\d+)\]$/, 'Figur $1')} {u.boss && <span class="flag">Boss</span>}
      </td>
      <td>{u.classId}</td>
      <td class="num">
        {u.level}
        {delta ? ` → ${u.level + delta}` : ''}
      </td>
      <td>
        <span class="stepper">
          <button type="button" class="btn btn-small" aria-label="Stufe senken" onClick={() => onEdit({ ...(edit ?? { levelDelta: 0 }), levelDelta: delta - 1 })}>
            −
          </button>
          <span class="num">{delta > 0 ? `+${delta}` : delta}</span>
          <button type="button" class="btn btn-small" aria-label="Stufe erhöhen" onClick={() => onEdit({ ...(edit ?? { levelDelta: 0 }), levelDelta: delta + 1 })}>
            +
          </button>
        </span>
      </td>
      <td>
        <span class="checks">
          {DIFFS.map((d) => (
            <label key={d} class="check" title={`Gegner kommt auf ${diffWord[d]} vor`}>
              <input type="checkbox" checked={tags.includes(d)} onChange={() => toggle(d)} />
              {diffWord[d]}
            </label>
          ))}
        </span>
      </td>
    </tr>
  );
}

export function MissionPanel({ v, set, meta, nodes }: { v: VariantState; set: (s: VariantState) => void; meta: LabMeta; nodes: string[] }) {
  const [node, setNode] = useState(nodes[0] ?? '');
  useEffect(() => {
    if (!nodes.includes(node)) setNode(nodes[0] ?? '');
  }, [nodes.join(',')]);
  const res = useResource(node ? mapContentResource(node) : undefined);
  const edit: MapEdit = v.maps[node] ?? { units: {}, waveTurn: {} };
  const put = (e: MapEdit) => set({ ...v, maps: { ...v.maps, [node]: e } });
  if (!nodes.length) return <p class="muted">Wähle in der Basis mindestens eine Mission.</p>;
  const m = res.data?.map;
  return (
    <div>
      <label class="field field-inline">
        Mission
        <select value={node} onChange={(e) => setNode(val(e))}>
          {nodes.map((n) => (
            <option key={n} value={n}>
              {meta.nodes.find((x) => x.id === n)?.name ?? n} ({n})
            </option>
          ))}
        </select>
      </label>
      {res.status === 'loading' && !m && <p class="muted">{T.loading}</p>}
      {res.status === 'error' && <p class="error">{res.error}</p>}
      {m && (
        <>
          <h4>Gegner auf der Karte</h4>
          <table class="table abunits">
            <thead>
              <tr>
                <th>Figur</th>
                <th>Klasse</th>
                <th class="num">Stufe</th>
                <th>
                  <Term text="Stufe der Gegner um diesen Betrag ändern (gilt auf allen Schwierigkeiten, auf denen der Gegner vorkommt).">Stufe ±</Term>
                </th>
                <th>
                  <Term text="Auf welchen Schwierigkeiten dieser Gegner auf der Karte steht. Abhaken entfernt ihn dort, Anhaken fügt ihn hinzu.">Kommt vor auf</Term>
                </th>
              </tr>
            </thead>
            <tbody>
              {m.units.map((u) => (
                <UnitRow key={u.path} u={u} edit={edit.units[u.path]} onEdit={(e) => put({ ...edit, units: { ...edit.units, [u.path]: e } })} />
              ))}
            </tbody>
          </table>
          {m.reinforcements.map((w) => (
            <div key={w.index}>
              <h4>
                Verstärkung {w.index + 1}{' '}
                <label class="inline2 small">
                  <Term text="In welcher Runde die Welle erscheint (frühere Runde = schwerer).">Runde</Term>
                  <input class="narrow" type="text" inputMode="numeric" placeholder={String(w.turn ?? '–')} value={edit.waveTurn[w.index] ?? ''} onInput={(e) => put({ ...edit, waveTurn: { ...edit.waveTurn, [w.index]: Number(val(e)) } })} />
                  <span class="muted"> jetzt {w.turn ?? '–'}</span>
                </label>
              </h4>
              <table class="table abunits">
                <tbody>
                  {w.units.map((u) => (
                    <UnitRow key={u.path} u={u} edit={edit.units[u.path]} onEdit={(e) => put({ ...edit, units: { ...edit.units, [u.path]: e } })} />
                  ))}
                </tbody>
              </table>
            </div>
          ))}
          {m.deploySlots && (
            <label class="knob2">
              <span class="knob2-label">
                <Term text="Wie viele Felder der Truppe zum Aufstellen zur Verfügung stehen (deploy.slots). Weniger Plätze = kleinere Truppe im Kampf.">Einsatzplätze</Term>
                <span class="muted small"> · jetzt {m.deploySlots.length}</span>
              </span>
              <input
                class="narrow"
                type="text"
                inputMode="numeric"
                placeholder="unverändert"
                value={edit.deploySlots ?? ''}
                onInput={(e) => {
                  const { deploySlots: _drop, ...rest } = edit;
                  put(val(e) === '' ? rest : { ...rest, deploySlots: Number(val(e)) });
                }}
              />
            </label>
          )}
        </>
      )}
    </div>
  );
}
