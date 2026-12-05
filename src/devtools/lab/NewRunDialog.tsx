/** "Neuer Lauf": a preset, or an own matrix (missions, difficulties, players incl. custom style sliders, armies, runs, seed, name). */
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { Difficulty, SimBattleStyle } from '../../core';
import type { LabMeta, RunRequest, StyleValue } from '../../lab/balanceApi';
import { KnobChoice } from './KnobChoice';
import type { ArmySource, ExperimentInput, PlayerSpec } from '../../lab/balanceTypes';
import { api, pollSoon } from './data';
import { plural } from './format';
import { GLOSSARY, T } from './text';
import { Term } from './Tip';

interface CustomPlayer {
  label: string;
  profile: string;
  style: Partial<SimBattleStyle>;
}

const OFFSETS = [-2, -1, 0, 1, 2, 3];
const fmtOffset = (o: number) => `E${o >= 0 ? '+' : '−'}${Math.abs(o)}`;
const stamp = () => new Date().toISOString().slice(0, 16).replace(/[-:]/g, '').replace('T', '-');

export function NewRunDialog({ meta, preset: initialPreset, onClose }: { meta: LabMeta; preset?: string; onClose: (jobId?: string) => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [mode, setMode] = useState<'preset' | 'custom'>('preset');
  const [preset, setPreset] = useState(initialPreset && meta.presets.some((p) => p.id === initialPreset) ? initialPreset : meta.presets.find((p) => p.id === 'overview')?.id ?? meta.presets[0]?.id ?? '');
  const presetInfo = meta.presets.find((p) => p.id === preset);
  const [node, setNode] = useState(meta.nodes[1]?.id ?? meta.nodes[0]?.id ?? '');
  const [runs, setRuns] = useState(presetInfo?.runs ?? 20);
  const [seed, setSeed] = useState(1);
  const [name, setName] = useState('');
  const [force, setForce] = useState(false);
  const [noCache, setNoCache] = useState(false);
  const [overrides, setOverrides] = useState('');
  // custom matrix
  const [nodes, setNodes] = useState<string[]>(meta.nodes.filter((n) => n.kind === 'story').slice(0, 4).map((n) => n.id));
  const [diffs, setDiffs] = useState<Difficulty[]>(['easy', 'normal', 'hard']);
  const [players, setPlayers] = useState<string[]>([meta.referenceProfile]);
  const [custom, setCustom] = useState<CustomPlayer[]>([]);
  const [campaign, setCampaign] = useState(true);
  const [chain, setChain] = useState(false);
  const [fresh, setFresh] = useState(false);
  const [offsets, setOffsets] = useState<number[]>([]);
  const [levels, setLevels] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    ref.current?.showModal();
  }, []);
  useEffect(() => {
    if (presetInfo) setRuns(presetInfo.runs);
  }, [preset]);

  const toggle = <X,>(list: X[], x: X, set: (l: X[]) => void) => set(list.includes(x) ? list.filter((y) => y !== x) : [...list, x]);

  const armies = useMemo((): ArmySource[] => {
    const out: ArmySource[] = [];
    if (campaign) out.push({ kind: 'campaign', profile: '$player' });
    if (chain) out.push({ kind: 'chain' });
    if (fresh) out.push({ kind: 'fresh' });
    for (const o of offsets) out.push({ kind: 'synthetic', level: { expectedOffset: o } });
    for (const l of levels.split(/[,\s]+/).filter(Boolean)) if (Number.isFinite(Number(l))) out.push({ kind: 'synthetic', level: Number(l) });
    return out;
  }, [campaign, chain, fresh, offsets, levels]);

  const playerSpecs = (): Array<string | PlayerSpec> => [
    ...players,
    ...custom.map((c): PlayerSpec => ({ label: c.label || 'eigener-spieler', profile: c.profile, style: c.style })),
  ];
  const cells = nodes.length * diffs.length * (players.length + custom.length) * armies.length;
  const battles = mode === 'preset' ? (presetInfo?.cells ?? 0) * runs : cells * runs;
  const tooBig = battles > meta.limits.maxBattles;
  const overrideLines = overrides.split('\n').map((l) => l.trim()).filter(Boolean);

  const submit = async (e: Event) => {
    e.preventDefault();
    setError('');
    const id = name.trim() || (mode === 'preset' ? '' : `lauf-${stamp()}`);
    const req: RunRequest = { runs, seed, ...(id ? { name: id } : {}), ...(force ? { force: true } : {}), ...(noCache ? { noCache: true } : {}), ...(overrideLines.length ? { overrides: overrideLines } : {}) };
    if (mode === 'preset') {
      req.preset = preset;
      if (presetInfo?.needsNode) req.node = node;
    } else {
      const input: ExperimentInput = {
        id: id,
        title: `Eigener Lauf: ${plural(nodes.length, 'Mission', 'Missionen')}, ${plural(diffs.length, 'Schwierigkeit', 'Schwierigkeiten')}`,
        seed,
        runs,
        matrix: { nodes, difficulties: diffs, players: playerSpecs(), armies },
      };
      req.input = input;
    }
    setBusy(true);
    try {
      const job = await api.run(req);
      pollSoon();
      ref.current?.close();
      onClose(job.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const valid = mode === 'preset' ? !!preset : nodes.length > 0 && diffs.length > 0 && players.length + custom.length > 0 && armies.length > 0;

  return (
    <dialog ref={ref} class="dialog" onClose={() => onClose()} onCancel={() => onClose()}>
      <form onSubmit={submit} class="dialog-form">
        <header class="dialog-head">
          <h2>{T.newRun}</h2>
          <button type="button" class="btn btn-ghost" onClick={() => ref.current?.close()}>
            {T.close} ✕
          </button>
        </header>
        <div class="dialog-body">
          <div class="toolbar-group" role="group" aria-label="Art des Laufs">
            <button type="button" class={`seg${mode === 'preset' ? ' seg-on' : ''}`} aria-pressed={mode === 'preset'} onClick={() => setMode('preset')}>
              Vorlage
            </button>
            <button type="button" class={`seg${mode === 'custom' ? ' seg-on' : ''}`} aria-pressed={mode === 'custom'} onClick={() => setMode('custom')}>
              Eigene Matrix
            </button>
          </div>

          {mode === 'preset' ? (
            <fieldset>
              <legend>Vorlage</legend>
              <label class="field field-wide">
                Vorlage
                <select value={preset} onChange={(e) => setPreset((e.target as HTMLSelectElement).value)}>
                  {meta.presets.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.id} – {p.cells} Zellen
                    </option>
                  ))}
                </select>
              </label>
              {presetInfo && (
                <p class="muted small">
                  {presetInfo.title}
                  {presetInfo.note ? ` · ${presetInfo.note}` : ''}
                </p>
              )}
              {presetInfo?.needsNode && (
                <label class="field">
                  Mission
                  <select value={node} onChange={(e) => setNode((e.target as HTMLSelectElement).value)}>
                    {meta.nodes.map((n) => (
                      <option key={n.id} value={n.id}>
                        {n.name} ({n.id})
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </fieldset>
          ) : (
            <>
              <fieldset>
                <legend>Missionen</legend>
                <div class="checks">
                  {meta.nodes.map((n) => (
                    <label key={n.id} class="check">
                      <input type="checkbox" checked={nodes.includes(n.id)} onChange={() => toggle(nodes, n.id, setNodes)} />
                      {n.name} <span class="muted small">{n.id}{n.kind === 'side' ? ' · Neben' : ''}</span>
                    </label>
                  ))}
                </div>
                <div class="btnrow">
                  <button type="button" class="btn btn-small" onClick={() => setNodes(meta.nodes.filter((n) => n.kind === 'story').map((n) => n.id))}>
                    Alle Story-Missionen
                  </button>
                  <button type="button" class="btn btn-small" onClick={() => setNodes([])}>
                    Keine
                  </button>
                </div>
              </fieldset>
              <fieldset>
                <legend>Schwierigkeiten</legend>
                <div class="checks">
                  {meta.difficulties.map((d) => (
                    <label key={d.id} class="check">
                      <input type="checkbox" checked={diffs.includes(d.id)} onChange={() => toggle(diffs, d.id, setDiffs)} />
                      {d.label}
                    </label>
                  ))}
                </div>
              </fieldset>
              <fieldset>
                <legend>Spieler</legend>
                <div class="checks">
                  {meta.profiles.map((p) => (
                    <label key={p.id} class="check">
                      <input type="checkbox" checked={players.includes(p.id)} onChange={() => toggle(players, p.id, setPlayers)} />
                      {p.reference ? <Term text={GLOSSARY.reference}>{p.label}</Term> : p.label}
                      {p.reference ? ' (Referenz)' : ''}
                    </label>
                  ))}
                </div>
                {custom.map((c, i) => (
                  <div key={i} class="customplayer">
                    <div class="customplayer-head">
                      <label class="field">
                        Name
                        <input type="text" value={c.label} placeholder="eigener-spieler" onInput={(e) => setCustom(custom.map((x, j) => (j === i ? { ...x, label: (e.target as HTMLInputElement).value.replace(/[^\w.-]/g, '') } : x)))} />
                      </label>
                      <label class="field">
                        Grundlage
                        <select value={c.profile} onChange={(e) => setCustom(custom.map((x, j) => (j === i ? { ...x, profile: (e.target as HTMLSelectElement).value } : x)))}>
                          {meta.profiles.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.label}
                            </option>
                          ))}
                        </select>
                      </label>
                      <button type="button" class="btn btn-small" onClick={() => setCustom(custom.filter((_, j) => j !== i))}>
                        Entfernen
                      </button>
                    </div>
                    <div class="knobs">
                      {meta.styleKnobs.map((k) => {
                        const base = meta.profiles.find((p) => p.id === c.profile)?.battle[k.key] ?? k.default;
                        const value = (c.style[k.key] ?? base) as StyleValue | undefined;
                        // undefined (a choice back to "wie die Schwierigkeit") leaves the field out of the style
                        const setValue = (v: StyleValue | undefined) =>
                          setCustom(custom.map((x, j) => (j === i ? { ...x, style: Object.fromEntries(Object.entries({ ...x.style, [k.key]: v }).filter(([, y]) => y !== undefined)) } : x)));
                        return (
                          <label key={k.key} class="knob" title={k.hint}>
                            <span>{k.label}</span>
                            {k.type === 'choice' ? (
                              <KnobChoice knob={k} value={value} onChange={setValue} />
                            ) : k.type === 'boolean' ? (
                              <input type="checkbox" checked={value === true} onChange={(e) => setValue((e.target as HTMLInputElement).checked)} />
                            ) : (
                              <>
                                <input type="range" min={k.min} max={k.max} step={k.step} value={value as number} onInput={(e) => setValue(Number((e.target as HTMLInputElement).value))} />
                                <output>{String(value)}</output>
                              </>
                            )}
                          </label>
                        );
                      })}
                    </div>
                  </div>
                ))}
                <div class="btnrow">
                <button type="button" class="btn btn-small" onClick={() => setCustom([...custom, { label: `eigener-${custom.length + 1}`, profile: meta.referenceProfile, style: {} }])}>
                  + Eigener Spieler (Regler)
                </button>
                </div>
              </fieldset>
              <fieldset>
                <legend>Armee</legend>
                <div class="checks">
                  <label class="check">
                    <input type="checkbox" checked={campaign} onChange={() => setCampaign(!campaign)} />
                    Kampagne des jeweiligen Spielers
                  </label>
                  <label class="check">
                    <input type="checkbox" checked={chain} onChange={() => setChain(!chain)} />
                    Kette
                  </label>
                  <label class="check">
                    <input type="checkbox" checked={fresh} onChange={() => setFresh(!fresh)} />
                    Frisch
                  </label>
                </div>
                <p class="muted small">
                  Künstliche Armee: erwartete Stufe plus Abstand (<Term text={GLOSSARY.eplus}>E+1</Term>)
                </p>
                <div class="checks">
                  {OFFSETS.map((o) => (
                    <label key={o} class="check">
                      <input type="checkbox" checked={offsets.includes(o)} onChange={() => toggle(offsets, o, setOffsets)} />
                      {fmtOffset(o)}
                    </label>
                  ))}
                </div>
                <label class="field">
                  Feste Stufen (Komma)
                  <input type="text" value={levels} placeholder="z. B. 4, 6" onInput={(e) => setLevels((e.target as HTMLInputElement).value)} />
                </label>
              </fieldset>
            </>
          )}

          <fieldset>
            <legend>Umfang</legend>
            <div class="fieldrow">
              <label class="field">
                <Term text={GLOSSARY.runs}>Läufe</Term> je Zelle
                <input type="number" min={1} max={meta.limits.maxRuns} value={runs} onInput={(e) => setRuns(Number((e.target as HTMLInputElement).value))} />
              </label>
              <label class="field">
                Start-Seed
                <input type="number" min={0} value={seed} onInput={(e) => setSeed(Number((e.target as HTMLInputElement).value))} />
              </label>
              <label class="field">
                Name des Laufs {mode === 'preset' ? '(leer = Vorlage)' : ''}
                <input type="text" value={name} placeholder={mode === 'preset' ? preset : `lauf-${stamp()}`} onInput={(e) => setName((e.target as HTMLInputElement).value.replace(/[^\w.-]/g, ''))} />
              </label>
            </div>
            <p class={tooBig ? 'error' : 'muted small'}>
              {mode === 'preset' ? presetInfo?.cells : cells} Zellen × {runs} Läufe = {battles} Kämpfe{tooBig ? ` (zu viel, höchstens ${meta.limits.maxBattles})` : ' · bereits berechnete Zellen kommen aus dem Zwischenspeicher'}
            </p>
          </fieldset>

          <details>
            <summary>Erweitert: Stellschrauben und Optionen</summary>
            <label class="field field-wide">
              Änderungen am Inhalt, eine je Zeile (<code>datei#pfad=wert</code>, z. B. <code>core/balance#experience.killBase=38</code>)
              <textarea rows={3} value={overrides} onInput={(e) => setOverrides((e.target as HTMLTextAreaElement).value)} />
            </label>
            <label class="check">
              <input type="checkbox" checked={force} onChange={() => setForce(!force)} />
              Vorhandenen Lauf gleichen Namens mit anderer Definition ersetzen
            </label>
            <label class="check">
              <input type="checkbox" checked={noCache} onChange={() => setNoCache(!noCache)} />
              Zwischenspeicher ignorieren (alles neu simulieren)
            </label>
            <p class="muted small">Das Labor schreibt nie in die Inhaltsdateien; gute Werte übernimmst du selbst in balance.yaml.</p>
          </details>
          {error && (
            <p class="error" role="alert">
              {error}
            </p>
          )}
        </div>
        <footer class="dialog-foot">
          <button type="button" class="btn" onClick={() => ref.current?.close()}>
            {T.cancel}
          </button>
          <button type="submit" class="btn btn-primary" disabled={busy || !valid || tooBig}>
            {busy ? 'Starte …' : 'Lauf starten'}
          </button>
        </footer>
      </form>
    </dialog>
  );
}
