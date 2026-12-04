/** A/B builder: baseline (stored run or new matrix), knobs with current values, army side, free lines; runs baseline and variant on the same seeds. */
import type { ComponentChildren } from 'preact';
import { useEffect, useMemo, useState } from 'preact/hooks';
import type { Difficulty } from '../../../core';
import { isFinished, type ContentView, type ExperimentListEntry, type JobInfo, type LabMeta } from '../../../lab/balanceApi';
import { resolveExperiment } from '../../../lab/balanceSpec';
import type { ArmySource, CellSpec, ExperimentInput } from '../../../lab/balanceTypes';
import { api, contentResource, experimentResource, jobsResource, mapContentResource, pollSoon, useResource } from '../data';
import { num } from '../format';
import { href, navigate } from '../router';
import { Term } from '../Tip';
import { loadVariants, saveVariant, slug } from './abVariants';
import { DifficultyPanel, ExperiencePanel } from './ABPanelsKnobs';
import { ArmyPanel } from './ABPanelArmy';
import { MissionPanel } from './ABPanelUnits';
import { val } from './abFields';
import { applyArmy, armyChanged, buildVariantInput, emptyVariant, NOTE_PREFIX, variantLines, type VariantState } from './abKnobs';
import './ab.css';

const GL_RUNS = 'Läufe: so oft wird jede Zelle mit anderen Zufallszahlen (Seeds) gespielt. Basis und Variante nutzen dieselben Seeds.';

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
