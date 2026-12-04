/** A/B builder: baseline (stored run or new matrix), knobs with current values, army side, free lines; runs baseline and variant on the same seeds. */
import type { ComponentChildren } from 'preact';
import { useEffect, useMemo, useState } from 'preact/hooks';
import type { Difficulty } from '../../../core';
import { isFinished, type ContentUnit, type ContentView, type ExperimentListEntry, type JobInfo, type LabMeta } from '../../../lab/balanceApi';
import { resolveExperiment } from '../../../lab/balanceSpec';
import type { ArmySource, CellSpec, ExperimentInput } from '../../../lab/balanceTypes';
import { api, contentResource, experimentResource, jobsResource, mapContentResource, pollSoon, useResource } from '../data';
import { num } from '../format';
import { href, navigate } from '../router';
import { T } from '../text';
import { Term } from '../Tip';
import { applyArmy, armyChanged, buildVariantInput, DIFFS, DIFF_KNOBS, emptyVariant, EXP_LABELS, LEVEL_LABELS, NOTE_PREFIX, variantLines, type MapEdit, type UnitEdit, type VariantState } from './abKnobs';
import './ab.css';

const VARIANTS = 'lab.variants';
export interface StoredVariant {
  id: string;
  base: string;
  at: string;
}
export const loadVariants = (): StoredVariant[] => {
  try {
    return JSON.parse(localStorage.getItem(VARIANTS) ?? '[]') as StoredVariant[];
  } catch {
    return [];
  }
};
const saveVariant = (v: StoredVariant) => localStorage.setItem(VARIANTS, JSON.stringify([v, ...loadVariants().filter((x) => x.id !== v.id)].slice(0, 20)));

const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^\w.-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
const GL_RUNS = 'Läufe: so oft wird jede Zelle mit anderen Zufallszahlen (Seeds) gespielt. Basis und Variante nutzen dieselben Seeds.';
const diffWord: Record<string, string> = { easy: 'leicht', normal: 'normal', hard: 'schwer' };
const val = (e: Event) => (e.target as HTMLInputElement).value;

function Field({ label, hint, current, children, changed }: { label: string; hint: string; current?: string; children: ComponentChildren; changed?: boolean }) {
  return (
    <label class={`knob2${changed ? ' knob2-changed' : ''}`}>
      <span class="knob2-label">
        <Term text={hint}>{label}</Term>
        {current !== undefined && <span class="muted small"> · jetzt {current}</span>}
      </span>
      {children}
    </label>
  );
}

function DifficultyPanel({ v, set, balance }: { v: VariantState; set: (s: VariantState) => void; balance: ContentView['balance'] | undefined }) {
  const setKey = (d: string, key: string, value: string | boolean) => set({ ...v, difficulty: { ...v.difficulty, [d]: { ...(v.difficulty[d] ?? {}), [key]: value } } });
  return (
    <div class="knobgrid3">
      {DIFFS.map((d) => (
        <fieldset key={d} class="knobset">
          <legend>{T.difficulty[d]}</legend>
          {DIFF_KNOBS.map((k) => {
            const cur = balance?.difficulty[d]?.[k.key];
            const curText = cur === undefined ? 'nicht gesetzt' : Array.isArray(cur) ? cur.join(', ') : typeof cur === 'boolean' ? (cur ? 'an' : 'aus') : String(cur);
            const value = v.difficulty[d]?.[k.key];
            const changed = value !== undefined && value !== '';
            return (
              <Field key={k.key} label={k.label} hint={k.hint} current={curText} changed={changed}>
                {k.type === 'bool' ? (
                  <select value={value === undefined || value === '' ? '' : value ? 'true' : 'false'} onChange={(e) => setKey(d, k.key, val(e) === '' ? '' : val(e) === 'true')}>
                    <option value="">unverändert</option>
                    <option value="true">an</option>
                    <option value="false">aus</option>
                  </select>
                ) : k.type === 'choice' ? (
                  <select value={String(value ?? '')} onChange={(e) => setKey(d, k.key, val(e))}>
                    <option value="">unverändert</option>
                    {k.options!.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input type="text" inputMode="decimal" placeholder="unverändert" value={String(value ?? '')} onInput={(e) => setKey(d, k.key, val(e))} />
                )}
              </Field>
            );
          })}
        </fieldset>
      ))}
    </div>
  );
}

function ExperiencePanel({ v, set, balance }: { v: VariantState; set: (s: VariantState) => void; balance: ContentView['balance'] | undefined }) {
  const text = (group: 'experience' | 'levels', k: string, label: string, hint: string, cur: unknown) => (
    <Field key={`${group}${k}`} label={label} hint={hint} current={String(cur ?? '–')} changed={(v[group][k] ?? '') !== ''}>
      <input type="text" inputMode="decimal" placeholder="unverändert" value={v[group][k] ?? ''} onInput={(e) => set({ ...v, [group]: { ...v[group], [k]: val(e) } })} />
    </Field>
  );
  return (
    <div class="knobgrid">
      {Object.keys(balance?.experience ?? {}).map((k) => text('experience', k, EXP_LABELS[k]?.label ?? k, EXP_LABELS[k]?.hint ?? `experience.${k} in balance.yaml`, balance?.experience[k]))}
      {Object.keys(balance?.levels ?? {}).map((k) => text('levels', k, LEVEL_LABELS[k]?.label ?? k, LEVEL_LABELS[k]?.hint ?? `levels.${k}`, balance?.levels[k]))}
      <Field label="Truppengröße für die Armee-Stufe" hint="Wie viele der stärksten Figuren die „Armee-Stufe“ bilden (simulation.armySize). Wirkt auf die Stufe, die Leutnants und die Ampel messen." current={String(balance?.armySize ?? '–')} changed={v.armySize !== ''}>
        <input type="text" inputMode="numeric" placeholder="unverändert" value={v.armySize} onInput={(e) => set({ ...v, armySize: val(e) })} />
      </Field>
      <Field label="Stufenkurve skalieren (%)" hint="Alle EP-Kosten der Stufenkurve (levelCurve) mit diesem Prozentsatz malnehmen. 100 = unverändert, 80 = Stufen kommen schneller." current="100" changed={v.curveFactor !== ''}>
        <input type="text" inputMode="decimal" placeholder="100" value={v.curveFactor} onInput={(e) => set({ ...v, curveFactor: val(e) })} />
      </Field>
      <Field label="EP einer einzelnen Stufe" hint="Setzt die EP-Kosten einer einzelnen Stufe (Stufe 1 = der Sprung von 1 auf 2)." current={balance ? `Stufe 1: ${balance.levelCurve[0]}, Stufe 10: ${balance.levelCurve[9]}` : '–'} changed={v.curveLevel.level !== ''}>
        <span class="inline2">
          <input type="text" inputMode="numeric" placeholder="Stufe" value={v.curveLevel.level} onInput={(e) => set({ ...v, curveLevel: { ...v.curveLevel, level: val(e) } })} />
          <input type="text" inputMode="numeric" placeholder="EP" value={v.curveLevel.value} onInput={(e) => set({ ...v, curveLevel: { ...v.curveLevel, value: val(e) } })} />
        </span>
      </Field>
    </div>
  );
}

function ArmyPanel({ v, set, meta }: { v: VariantState; set: (s: VariantState) => void; meta: LabMeta }) {
  const a = v.army;
  const up = (patch: Partial<typeof a>) => set({ ...v, army: { ...a, ...patch } });
  return (
    <div class="armypanel">
      <div class="toolbar-group" role="group" aria-label="Armee der Variante">
        <button type="button" class={`seg${a.mode === 'keep' ? ' seg-on' : ''}`} onClick={() => up({ mode: 'keep' })}>
          Armee der Basis behalten
        </button>
        <button type="button" class={`seg${a.mode === 'synthetic' ? ' seg-on' : ''}`} onClick={() => up({ mode: 'synthetic', level: a.level || 'E+0' })}>
          Künstliche Armee
        </button>
      </div>
      <p class="muted small">{a.mode === 'keep' ? 'Die Variante spielt mit derselben Armee wie die Basis. Ist die Basis eine künstliche Armee, lassen sich Schmiede, Beförderung und Patch zusätzlich einstellen.' : meta.armyKinds.find((k) => k.kind === 'synthetic')?.description}</p>
      <div class="knobgrid">
        {a.mode === 'synthetic' && (
          <Field label="Stufe der Armee" hint="Eine Zahl (5 = alle auf Stufe 5) oder E+1 für „erwartete Stufe der Mission plus 1“. E−1 ist eine Stufe darunter." changed>
            <input type="text" value={a.level} onInput={(e) => up({ level: val(e) })} />
          </Field>
        )}
        <Field label="Schmiedestufe der Waffe" hint="Schmiedestufe 0 bis 5 der Hauptwaffe aller Figuren." changed={a.weaponUpgrade !== ''}>
          <input type="text" inputMode="numeric" placeholder="unverändert" value={a.weaponUpgrade} onInput={(e) => up({ weaponUpgrade: val(e) })} />
        </Field>
        <Field label="Schmiedestufe der Rüstung" hint="Schmiedestufe 0 bis 5 aller Rüstungsteile (Kopf, Körper, Nebenhand)." changed={a.armorUpgrade !== ''}>
          <input type="text" inputMode="numeric" placeholder="unverändert" value={a.armorUpgrade} onInput={(e) => up({ armorUpgrade: val(e) })} />
        </Field>
        <Field label="Beförderung" hint="Befördert jede Figur, die die Beförderungsstufe erreicht hat, in die Profi-Klasse Pfad a (erste) oder b (zweite)." changed={a.promote !== ''}>
          <select value={a.promote} onChange={(e) => up({ promote: val(e) as '' | 'a' | 'b' })}>
            <option value="">unverändert</option>
            <option value="a">Pfad a</option>
            <option value="b">Pfad b</option>
          </select>
        </Field>
      </div>
      <details class="patchbox">
        <summary>Weitere Operationen (Patch): Gegenstände, Runen, Fertigkeiten, Bindungen, Räume, Gold, Einsatzgröße …</summary>
        <p class="muted small">
          Eine Operation je Zeile als JSON. Sie wirken auf eine künstliche Armee, in der angegebenen Reihenfolge. Beispiele: <code>{'{"op":"upgrade","slot":"mainHand","level":3}'}</code>, <code>{'{"op":"deploy","strategy":"strongest","max":4}'}</code>
        </p>
        <ul class="opslist">
          {meta.patchOps.map((o) => (
            <li key={o.op}>
              <button type="button" class="linklike" onClick={() => up({ patch: `${a.patch}${a.patch && !a.patch.endsWith('\n') ? '\n' : ''}{"op":"${o.op}"}` })} title="Als Zeile einfügen">
                <code>{o.op}</code>
              </button>{' '}
              <span class="muted small">{o.description}</span>
            </li>
          ))}
        </ul>
        <textarea rows={4} class="mono" value={a.patch} onInput={(e) => up({ patch: val(e) })} aria-label="Patch-Operationen als JSON" />
      </details>
    </div>
  );
}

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

function MissionPanel({ v, set, meta, nodes }: { v: VariantState; set: (s: VariantState) => void; meta: LabMeta; nodes: string[] }) {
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

function JobLine({ label, job }: { label: string; job: JobInfo | undefined }) {
  const p = job?.progress;
  const share = p && p.total ? p.done / p.total : 0;
  return (
    <li>
      <strong>{label}</strong>{' '}
      {!job ? (
        'wird gestartet …'
      ) : job.state === 'queued' ? (
        `wartet (Platz ${job.position ?? 1})`
      ) : job.state === 'running' ? (
        <>
          <progress max={1} value={share} aria-label={`Fortschritt ${label}`} /> {num(share * 100, 0)} % <span class="muted small">{p?.cell}</span>
        </>
      ) : job.state === 'done' ? (
        '✓ fertig'
      ) : job.state === 'failed' ? (
        <span class="error">Fehlgeschlagen: {job.error}</span>
      ) : (
        'abgebrochen'
      )}
    </li>
  );
}

export function ABBuilder({ meta, list }: { meta: LabMeta; list: ExperimentListEntry[] }) {
  const content = useResource(contentResource);
  const jobs = useResource(jobsResource);
  const [name, setName] = useState('');
  const [baseMode, setBaseMode] = useState<'stored' | 'matrix'>(list.length ? 'stored' : 'matrix');
  const [baseId, setBaseId] = useState(list.find((e) => e.id === 'overview')?.id ?? list[0]?.id ?? '');
  const [nodes, setNodes] = useState<string[]>(['m1_1']);
  const [diffs, setDiffs] = useState<Difficulty[]>(['normal']);
  const [players, setPlayers] = useState<string[]>([meta.referenceProfile]);
  const [campaign, setCampaign] = useState(true);
  const [chain, setChain] = useState(false);
  const [offsets, setOffsets] = useState('');
  const [runs, setRuns] = useState(16);
  const [seed, setSeed] = useState(1);
  const [v, setV] = useState<VariantState>(emptyVariant);
  const [error, setError] = useState('');
  const [sent, setSent] = useState<{ base?: string; variant: string; baseJob?: string; variantJob: string } | undefined>();
  const stored = useResource(baseMode === 'stored' && baseId ? experimentResource(baseId) : undefined);

  const toggle = <X,>(l: X[], x: X, setter: (l: X[]) => void) => setter(l.includes(x) ? l.filter((y) => y !== x) : [...l, x]);

  const variantName = slug(name);
  const matrixInput = useMemo((): ExperimentInput => {
    const armies: ArmySource[] = [];
    if (campaign) armies.push({ kind: 'campaign', profile: '$player' });
    if (chain) armies.push({ kind: 'chain' });
    for (const o of offsets.split(/[,\s]+/).filter(Boolean)) if (Number.isFinite(Number(o))) armies.push({ kind: 'synthetic', level: { expectedOffset: Number(o) } });
    return { id: `${variantName || 'variante'}-basis`, title: `Basis zu ${variantName || 'Variante'}`, seed, runs, matrix: { nodes, difficulties: diffs, players, armies } };
  }, [variantName, nodes.join(), diffs.join(), players.join(), campaign, chain, offsets, seed, runs]);

  const baseCells = useMemo((): { cells: CellSpec[]; seed: number; runs: number; error?: string } => {
    try {
      if (baseMode === 'stored') return stored.data ? { cells: stored.data.spec.cells, seed: stored.data.spec.seed, runs: stored.data.spec.runs } : { cells: [], seed, runs };
      return { cells: resolveExperiment(matrixInput).cells, seed, runs };
    } catch (e) {
      return { cells: [], seed, runs, error: e instanceof Error ? e.message : String(e) };
    }
  }, [baseMode, stored.data, matrixInput]);

  const missionNodes = baseMode === 'stored' ? [...new Set(baseCells.cells.map((c) => c.node))] : nodes;
  // the mission views the edits refer to (loaded by the mission panel; an edit of a mission whose view is gone is ignored)
  const mapViews: Record<string, NonNullable<ContentView['map']>> = {};
  for (const n of Object.keys(v.maps)) {
    const m = mapContentResource(n).state.data?.map;
    if (m) mapViews[n] = m;
  }
  const built = variantLines(v, content.data?.balance, mapViews);
  const armyErrors = baseCells.cells.length ? [...new Set(baseCells.cells.flatMap((c) => applyArmy(c.army, v.army, meta.patchOps).errors))] : [];
  const errors = [...(baseCells.error ? [baseCells.error] : []), ...built.errors, ...armyErrors];
  const changes = built.lines.length + (armyChanged(v.army) ? 1 : 0);
  const battles = baseCells.cells.length * baseCells.runs;
  const idOk = /^[\w.-]+$/.test(variantName);
  const tooMany = battles > meta.limits.maxBattles || baseCells.cells.length > meta.limits.maxCells;
  const canRun = idOk && changes > 0 && errors.length === 0 && baseCells.cells.length > 0 && !tooMany && !sent;
  const exists = list.some((e) => e.id === variantName);

  const run = async () => {
    setError('');
    try {
      const base = baseMode === 'stored' ? baseId : matrixInput.id;
      const input = buildVariantInput({
        id: variantName,
        title: `Variante ${name.trim()}`,
        note: `${NOTE_PREFIX}${base}: ${built.lines.slice(0, 4).join(' | ')}${armyChanged(v.army) ? ' | Armee geändert' : ''}`,
        seed: baseCells.seed,
        runs: baseCells.runs,
        cells: baseCells.cells,
        lines: built.lines,
        army: (a) => applyArmy(a, v.army, meta.patchOps).army,
      });
      let baseJob: JobInfo | undefined;
      if (baseMode === 'matrix') baseJob = await api.run({ input: matrixInput, force: true });
      const variantJob = await api.run({ input, force: true });
      saveVariant({ id: variantName, base, at: new Date().toISOString() });
      setSent({ ...(baseMode === 'matrix' ? { base: matrixInput.id } : {}), variant: variantName, ...(baseJob ? { baseJob: baseJob.id } : {}), variantJob: variantJob.id });
      pollSoon();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };
  const vJob = sent ? jobs.data?.find((j) => j.id === sent.variantJob) : undefined;
  const bJob = sent?.baseJob ? jobs.data?.find((j) => j.id === sent.baseJob) : undefined;
  useEffect(() => {
    if (sent && vJob?.state === 'done') navigate(href('stellschrauben', [sent.variant, sent.base ?? baseId]));
  }, [vJob?.state]);

  const story = meta.nodes.filter((n) => n.kind === 'story');
  const saved = loadVariants().filter((s) => list.some((e) => e.id === s.id) && list.some((e) => e.id === s.base));
  const sec = (title: string, open: boolean, body: ComponentChildren, count?: number) => (
    <details class="absec" open={open}>
      <summary>
        {title} {count ? <span class="count st-ok">{count} geändert</span> : null}
      </summary>
      <div class="absec-body">{body}</div>
    </details>
  );

  return (
    <div class="abbuilder">
      <div class="abbuilder-main">
        <header>
          <h2>Stellschrauben A/B</h2>
          <p class="muted">Eine Variante gegen eine Basis rechnen: gleiche Seeds, gleiche Zellen, nur die gewählten Werte ändern sich. Danach zeigt das Labor, was die Änderung bewirkt hat, und die Zeilen zum Übernehmen von Hand. Die Inhaltsdateien bleiben unberührt.</p>
          {saved.length > 0 && (
            <p class="small">
              Gespeicherte Varianten:{' '}
              {saved.map((s) => (
                <a key={s.id} class="chip" href={href('stellschrauben', [s.id, s.base])}>
                  {s.id}
                </a>
              ))}
            </p>
          )}
        </header>

        {sec(
          '1. Name und Basis',
          true,
          <>
            <div class="fieldrow">
              <label class="field">
                Name der Variante (wird als Lauf gespeichert)
                <input type="text" value={name} placeholder="z. B. normal-ohne-stufenbonus" onInput={(e) => setName(val(e))} />
                {name && (
                  <span class="muted small">
                    Id: {variantName || '–'}
                    {exists ? ' (ersetzt den gespeicherten Lauf gleichen Namens)' : ''}
                  </span>
                )}
              </label>
            </div>
            <div class="toolbar-group" role="group" aria-label="Basis">
              <button type="button" class={`seg${baseMode === 'stored' ? ' seg-on' : ''}`} disabled={!list.length} onClick={() => setBaseMode('stored')}>
                Gespeicherter Lauf als Basis
              </button>
              <button type="button" class={`seg${baseMode === 'matrix' ? ' seg-on' : ''}`} onClick={() => setBaseMode('matrix')}>
                Neue Basis rechnen
              </button>
            </div>
            {baseMode === 'stored' ? (
              <label class="field">
                Basis (die Variante übernimmt alle Zellen, Läufe und Seeds)
                <select value={baseId} onChange={(e) => setBaseId(val(e))}>
                  {list.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.id} · {e.cells} Zellen × {e.runs} Läufe
                    </option>
                  ))}
                </select>
                {stored.status === 'loading' && <span class="muted small">Lade die Basis …</span>}
              </label>
            ) : (
              <div class="matrixpick">
                <div>
                  <strong>Missionen</strong>
                  <div class="checks">
                    {story.map((n) => (
                      <label key={n.id} class="check">
                        <input type="checkbox" checked={nodes.includes(n.id)} onChange={() => toggle(nodes, n.id, setNodes)} />
                        {n.name} <span class="muted small">({n.id})</span>
                      </label>
                    ))}
                  </div>
                </div>
                <div>
                  <strong>Schwierigkeiten</strong>
                  <div class="checks">
                    {meta.difficulties.map((d) => (
                      <label key={d.id} class="check">
                        <input type="checkbox" checked={diffs.includes(d.id)} onChange={() => toggle(diffs, d.id, setDiffs)} />
                        {d.label}
                      </label>
                    ))}
                  </div>
                  <strong>Spielertypen</strong>
                  <div class="checks">
                    {meta.profiles.map((p) => (
                      <label key={p.id} class="check">
                        <input type="checkbox" checked={players.includes(p.id)} onChange={() => toggle(players, p.id, setPlayers)} />
                        {p.label}
                        {p.reference ? ' (Referenz)' : ''}
                      </label>
                    ))}
                  </div>
                </div>
                <div>
                  <strong>Armee</strong>
                  <div class="checks">
                    <label class="check">
                      <input type="checkbox" checked={campaign} onChange={() => setCampaign(!campaign)} />
                      Kampagne
                    </label>
                    <label class="check">
                      <input type="checkbox" checked={chain} onChange={() => setChain(!chain)} />
                      Kette
                    </label>
                  </div>
                  <label class="field">
                    <Term text="Künstliche Armee: erwartete Stufe plus Abstand, z. B. −1, 0, 1 für E−1, E+0, E+1.">Künstliche Stufen (E+ Abstände)</Term>
                    <input type="text" value={offsets} placeholder="z. B. 0, 1" onInput={(e) => setOffsets(val(e))} />
                  </label>
                  <div class="fieldrow">
                    <label class="field">
                      <Term text={GL_RUNS}>Läufe je Zelle</Term>
                      <input type="number" min={1} max={meta.limits.maxRuns} value={runs} onInput={(e) => setRuns(Number(val(e)))} />
                    </label>
                    <label class="field">
                      Erster Seed
                      <input type="number" min={0} value={seed} onInput={(e) => setSeed(Number(val(e)))} />
                    </label>
                  </div>
                </div>
              </div>
            )}
          </>,
        )}
        {sec('2. Schwierigkeit der Gegner', true, <DifficultyPanel v={v} set={setV} balance={content.data?.balance} />, built.lines.filter((l) => l.includes('#difficulty.')).length)}
        {sec('3. Erfahrung und Stufenkurve', false, <ExperiencePanel v={v} set={setV} balance={content.data?.balance} />, built.lines.filter((l) => /#(experience|levels|levelCurve|simulation)/.test(l)).length)}
        {sec('4. Armee des Spielers', false, <ArmyPanel v={v} set={setV} meta={meta} />, armyChanged(v.army) ? 1 : 0)}
        {sec('5. Gegner einer Mission', false, <MissionPanel v={v} set={setV} meta={meta} nodes={missionNodes} />, built.lines.filter((l) => l.includes('/maps/')).length)}
        {sec(
          '6. Eigene Zeilen',
          false,
          <>
            <p class="muted small">
              Eine Überschreibung je Zeile: <code>datei#pfad=wert</code> (ohne Datei gilt balance.yaml). Operatoren: <code>=</code> <code>+=</code> <code>-=</code> <code>*=</code> <code>&lt;&lt;</code> (anhängen) und <code>$remove</code> am Ende. Beispiel: <code>acts/act1/maps/m1_1#reinforcements[0].units[1]$remove</code>
            </p>
            <textarea rows={5} class="mono" value={v.free} placeholder="core/balance#experience.killBase=38" onInput={(e) => setV({ ...v, free: val(e) })} aria-label="Eigene Überschreibungen" />
          </>,
          v.free.split('\n').filter((l) => l.trim()).length,
        )}
      </div>

      <aside class="absummary">
        <h3>Deine Variante</h3>
        {changes === 0 ? (
          <p class="muted">Noch nichts geändert. Trage in den Abschnitten links neue Werte ein; leere Felder bleiben unverändert.</p>
        ) : (
          <>
            {built.lines.length > 0 && <pre class="code">{built.lines.join('\n')}</pre>}
            {armyChanged(v.army) && <p class="small">+ Armee: {v.army.mode === 'synthetic' ? `künstlich, Stufe ${v.army.level}` : 'Zusatz auf die Basis-Armee'}</p>}
          </>
        )}
        {errors.length > 0 && (
          <ul class="errorlist" role="alert">
            {errors.map((e, i) => (
              <li key={i}>⚠ {e}</li>
            ))}
          </ul>
        )}
        <p class="muted small">
          {baseCells.cells.length} Zellen × {baseCells.runs} Läufe{baseMode === 'matrix' ? ' für Basis und Variante' : ''}
          {tooMany ? ' – zu viele Kämpfe für einen Lauf' : ''}. Zellen, die schon gerechnet wurden, kommen aus dem Zwischenspeicher.
        </p>
        <button type="button" class="btn btn-primary" disabled={!canRun} onClick={() => void run()}>
          Basis und Variante rechnen
        </button>
        {!idOk && <p class="muted small">Gib der Variante einen Namen (Buchstaben, Ziffern, Bindestrich).</p>}
        {error && <p class="error small">{error}</p>}
        {sent && (
          <ul class="joblist" role="status" aria-live="polite">
            {sent.baseJob && <JobLine label="Basis" job={bJob} />}
            <JobLine label="Variante" job={vJob} />
            {vJob && isFinished(vJob.state) && vJob.state !== 'done' && (
              <li>
                <button type="button" class="btn btn-small" onClick={() => setSent(undefined)}>
                  Nochmal versuchen
                </button>
              </li>
            )}
          </ul>
        )}
      </aside>
    </div>
  );
}
