/** "Strategien": simulated players side by side on the same seeds, the reference highlighted, paired against the reference; custom player panel. */
import { useMemo, useState } from 'preact/hooks';
import type { Difficulty, SimBattleStyle } from '../../../core';
import type { ExperimentListEntry, LabMeta, RunRequest, StyleValue } from '../../../lab/balanceApi';
import { KnobChoice, knobDefaultText } from '../KnobChoice';
import type { ExperimentInput, ExperimentResult, PlayerSpec } from '../../../lab/balanceTypes';
import { IntervalBar } from '../charts/IntervalBar';
import { downs, num, pct, pctRange, plural } from '../format';
import { RunStarter } from '../RunStarter';
import { navigate, withQuery, type Route } from '../router';
import { playerLabel, referencePlayer, axesOf } from '../pivot';
import { cellStatus } from '../status';
import { armyName, FLAG_TEXT, GLOSSARY, sideName, T } from '../text';
import { Term } from '../Tip';
import { StatusBadge } from '../Legend';
import { STRATEGY_TEXT as X } from './chartViewsText';
import { pairedVerdict, pairText, playerRows, strategyChoices } from './strategiesData';
import './curves.css';

const ALL = '*';

function SideRates({ side, tried }: { side: Record<string, number>; tried?: Record<string, number> }) {
  const e = Object.entries(side);
  if (!e.length) return <span class="muted">–</span>;
  return (
    <ul class="siderates">
      {e.map(([id, v]) => (
        <li key={id} title={`Nebenziel „${sideName(id)}“ (${id}): in ${pct(v)} der angekommenen Läufe erfüllt (zählt nur bei Sieg)${tried?.[id] !== undefined ? `, in ${pct(tried[id]!)} versucht` : ''}`}>
          {sideName(id)} <strong>{pct(v)}</strong>
        </li>
      ))}
    </ul>
  );
}

function CustomPanel({ exp, meta, nodes, difficulty, list }: { exp: ExperimentResult; meta: LabMeta; nodes: string[]; difficulty: Difficulty; list: ExperimentListEntry[] }) {
  const ref = meta.profiles.find((p) => p.reference) ?? meta.profiles[0]!;
  const [label, setLabel] = useState('eigene-strategie');
  const [base, setBase] = useState(ref.id);
  const [style, setStyle] = useState<Partial<SimBattleStyle>>({});
  const baseProfile = meta.profiles.find((p) => p.id === base) ?? ref;
  const known = axesOf(exp).players.filter((p) => meta.profiles.some((m) => m.id === p));
  const players: Array<string | PlayerSpec> = [...(known.length ? known : [ref.id]), { label, profile: base, style }];
  const runs = exp.spec.runs;
  const id = `strategie-${label}-${difficulty}`.slice(0, 80);
  const input: ExperimentInput = {
    id,
    title: `Eigene Strategie „${label}“ gegen die Profile (${T.difficulty[difficulty]})`,
    seed: exp.spec.seed,
    runs,
    matrix: { nodes, difficulties: [difficulty], players, armies: [{ kind: 'campaign', profile: '$player' }] },
  };
  const request: RunRequest = { input, runs, seed: exp.spec.seed, name: id, force: true };
  const changed = Object.keys(style).length;
  const done = list.some((e) => e.id === id);
  return (
    <details class="custom-panel">
      <summary>
        <strong>{X.customTitle}</strong> <span class="muted">{X.customLead}</span>
      </summary>
      <div class="custom-body">
        <div class="fieldrow">
          <label class="field">
            Name
            <input type="text" value={label} onInput={(e) => setLabel((e.target as HTMLInputElement).value.replace(/[^\w.-]/g, '').slice(0, 40) || 'eigene')} />
          </label>
          <label class="field">
            <Term text={X.baseHint}>Heimat-Verhalten wie</Term>
            <select value={base} onChange={(e) => setBase((e.target as HTMLSelectElement).value)}>
              {meta.profiles.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                  {p.reference ? ' (Referenz)' : ''}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div class="knobs knobs-wide">
          {meta.styleKnobs.map((k) => {
            const own = style[k.key];
            const value = (own ?? baseProfile.battle[k.key] ?? k.default ?? undefined) as StyleValue | undefined;
            // undefined (a choice back to "wie die Schwierigkeit") leaves the field out of the style
            const setValue = (v: StyleValue | undefined) => setStyle(Object.fromEntries(Object.entries({ ...style, [k.key]: v }).filter(([, y]) => y !== undefined)));
            return (
              <div key={k.key} class={`knobrow${own !== undefined ? ' knobrow-changed' : ''}`}>
                <label>
                  <strong>{k.label}</strong>
                  <span class="muted small">{k.hint}</span>
                  {k.type === 'choice' ? (
                    <KnobChoice knob={k} value={value} onChange={setValue} />
                  ) : k.type === 'boolean' ? (
                    <input type="checkbox" checked={value === true} onChange={(e) => setValue((e.target as HTMLInputElement).checked)} />
                  ) : (
                    <span class="knobrow-slider">
                      <input type="range" min={k.min} max={k.max} step={k.step} value={value as number} onInput={(e) => setValue(Number((e.target as HTMLInputElement).value))} />
                      <output>{num(value as number, k.step < 1 ? 2 : 0)}</output>
                    </span>
                  )}
                  <span class="muted small">
                    Standard-KI: {knobDefaultText(k, num)}
                    {ref.id !== 'standard' && ` · ${ref.label}: ${knobDefaultText({ ...k, default: ref.battle[k.key] ?? k.default }, num)}`}
                  </span>
                </label>
              </div>
            );
          })}
        </div>
        <div class="custom-foot">
          <button type="button" class="btn btn-small" disabled={!changed} onClick={() => setStyle({})}>
            Zurücksetzen
          </button>
          <span class="muted small">{X.customCost(nodes.length, players.length, runs)}</span>
          <RunStarter request={request}>Eigene Strategie rechnen</RunStarter>
        </div>
        {done && (
          <p class="small">
            Ergebnis liegt vor: <a href={`#/strategien/${encodeURIComponent(id)}?diff=${difficulty}`}>Lauf „{id}“ öffnen</a>
          </p>
        )}
      </div>
    </details>
  );
}

export function Strategies({ route, exp, meta, list }: { route: Route; exp: ExperimentResult; meta: LabMeta; list: ExperimentListEntry[] }) {
  const choices = useMemo(() => strategyChoices(exp), [exp]);
  const q = route.query;
  const reference = referencePlayer(axesOf(exp), meta);
  const difficulty = choices.difficulties.find((d) => d === q.diff) ?? (choices.difficulties.includes('normal') ? 'normal' : choices.difficulties[0]!);
  const army = choices.armies.includes(q.army ?? '') ? q.army! : choices.armies[0]!;
  const ov = choices.overrides.includes(q.ov ?? '') ? (q.ov ?? '') : choices.overrides[0]!;
  const missionPick = q.node === undefined || q.node === ALL ? ALL : choices.nodes.includes(q.node) ? q.node : ALL;
  const nodes = missionPick === ALL ? choices.nodes : [missionPick];
  const rows = useMemo(() => playerRows(exp, { nodes, difficulty, army, overrides: ov }, choices.players, reference), [exp, nodes.join(), difficulty, army, ov]);
  const set = (patch: Record<string, string>) => navigate(withQuery(route, patch));
  const refRow = rows.find((r) => r.player === reference);
  // the band is the corridor the verdicts were judged against (stored in the cells), not today's content
  const corridor = rows[0]?.cells[0]?.verdict.corridor ?? meta.corridors[difficulty];
  const missionName = (id: string) => meta.nodes.find((n) => n.id === id)?.name ?? id;
  const sideIds = [...new Set(rows.flatMap((r) => Object.keys(r.stats.side)))];

  return (
    <div class="strategies">
      <div class="toolbar">
        <label class="field">
          Mission
          <select value={missionPick} onChange={(e) => set({ node: (e.target as HTMLSelectElement).value })}>
            <option value={ALL}>Alle {choices.nodes.length} Missionen zusammen</option>
            {choices.nodes.map((n) => (
              <option key={n} value={n}>
                {missionName(n)} ({n})
              </option>
            ))}
          </select>
        </label>
        <div class="field">
          Schwierigkeit
          <div class="toolbar-group" role="group" aria-label="Schwierigkeit">
            {choices.difficulties.map((d) => (
              <button key={d} type="button" class={`seg${d === difficulty ? ' seg-on' : ''}`} aria-pressed={d === difficulty} onClick={() => set({ diff: d })}>
                {T.difficulty[d]}
              </button>
            ))}
          </div>
        </div>
        {choices.armies.length > 1 && (
          <label class="field">
            Armee
            <select value={army} onChange={(e) => set({ army: (e.target as HTMLSelectElement).value })}>
              {choices.armies.map((a) => (
                <option key={a} value={a}>
                  {armyName(a)}
                </option>
              ))}
            </select>
          </label>
        )}
        {choices.overrides.length > 1 && (
          <label class="field">
            Variante
            <select value={ov} onChange={(e) => set({ ov: (e.target as HTMLSelectElement).value })}>
              {choices.overrides.map((a) => (
                <option key={a} value={a}>
                  {a || 'ohne'}
                </option>
              ))}
            </select>
          </label>
        )}
        <span class="toolbar-note muted">
          Gleiche <Term text={GLOSSARY.runs}>Seeds</Term> für alle Spieler: {exp.spec.seed}–{exp.spec.seed + exp.spec.runs - 1}
        </span>
      </div>

      <details class="infobox" open>
        <summary>
          <strong>⚠ {X.limitsTitle}</strong>
        </summary>
        <p>{X.limitsLead}</p>
        <ul>
          {X.abilities.map((l) => (
            <li key={l}>{l}</li>
          ))}
        </ul>
        <p>{X.limitsMissing}</p>
        <p class="muted small">{X.limitsFoot}</p>
      </details>

      {!rows.length ? (
        <div class="state state-empty">
          <h2>Keine Spieler zum Vergleichen</h2>
          <p>{X.emptyText}</p>
        </div>
      ) : (
        <>
          {refRow && (
            <p class="curve-sentence">
              {X.summary(playerLabel(meta, reference), refRow.stats.winRate, rows.filter((r) => r.player !== reference).map((r) => ({ name: playerLabel(meta, r.player), win: r.stats.winRate })), T.difficulty[difficulty], nodes.length === 1 ? missionName(nodes[0]!) : `${nodes.length} Missionen zusammen`)}
            </p>
          )}
          <div class="tablewrap">
            <table class="table strat-table">
              <caption class="sr-only">Spieler im Vergleich auf denselben Seeds</caption>
              <thead>
                <tr>
                  <th scope="col">Spieler</th>
                  <th scope="col" class="col-bar">
                    Siegquote mit Intervall <span class="muted">(Band: <Term text={GLOSSARY.corridor}>Korridor</Term> {T.difficulty[difficulty]})</span>
                  </th>
                  <th scope="col">Urteil</th>
                  <th scope="col">
                    <Term text={GLOSSARY.downs}>Niedergestreckte</Term>
                  </th>
                  <th scope="col">
                    <Term text={GLOSSARY.lordDown}>Lord gefallen</Term>
                  </th>
                  <th scope="col">
                    <Term text="Runden, die die Hälfte der gewonnenen Läufe höchstens brauchte (Median).">Runden</Term>
                  </th>
                  <th scope="col">
                    <Term text="Anteil der angekommenen Läufe, die weder gewonnen noch verloren wurden, weil die Rundengrenze (40) oder die Befehlsgrenze erreicht wurde.">Zeitgrenze</Term>
                  </th>
                  <th scope="col">
                    <Term text="Anteil der angekommenen Läufe, in denen das Nebenziel erfüllt wurde (zählt nur bei Sieg). Die KI verfolgt Nebenziele nicht gezielt, die Zahl zeigt, was nebenbei gelingt.">Nebenziele</Term>
                  </th>
                  <th scope="col">
                    <Term text={X.pairedHint}>Gegenüber Referenz</Term>
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const s = r.stats;
                  const isRef = r.player === reference;
                  const st = r.cells.length === 1 ? cellStatus(r.cells[0]!) : undefined;
                  const sides = Object.fromEntries(sideIds.filter((i) => i in s.side).map((i) => [i, s.side[i]!]));
                  return (
                    <tr key={r.player} class={isRef ? 'row-ref' : ''}>
                      <th scope="row">
                        {playerLabel(meta, r.player)}
                        {isRef && (
                          <>
                            {' '}
                            <Term text={GLOSSARY.reference}>
                              <span class="refbadge">Referenz</span>
                            </Term>
                          </>
                        )}
                        <div class="muted small">{s.arrived < s.n ? `${s.arrived} von ${s.n} Läufen angekommen` : plural(s.arrived, 'Lauf', 'Läufe')}</div>
                        {s.arrived < s.n && <div class="small neg">{pct(1 - s.arrivalRate)} kamen nie an: Quote nur der Überlebenden</div>}
                      </th>
                      <td class="col-bar">
                        <div class="winbar">
                          <strong class="winbar-num">{s.arrived ? pct(s.winRate) : '–'}</strong>
                          {s.arrived > 0 && <IntervalBar rate={s.winRate} ci={s.winCI} {...(corridor.winMin !== undefined ? { winMin: corridor.winMin } : {})} {...(corridor.winMax !== undefined ? { winMax: corridor.winMax } : {})} width={230} />}
                        </div>
                        <span class="muted small">{s.arrived ? `95-%-Intervall ${pctRange(s.winCI[0], s.winCI[1])}` : ''}</span>
                      </td>
                      <td>{st ? <span title={r.cells[0]!.verdict.flags.map((f) => FLAG_TEXT[f]).filter(Boolean).join(' · ') || st.help}><StatusBadge status={st.key} uncertain={st.uncertain} small /></span> : <span class="muted small" title="Das Urteil gilt je Mission; bei „alle Missionen zusammen“ gibt es keins.">je Mission</span>}</td>
                      <td>{s.arrived ? downs(s.downsAvg) : '–'}</td>
                      <td>{s.arrived ? pct(s.lordDownRate) : '–'}</td>
                      <td>{s.turns.p50 !== null ? `${s.turns.p50} Runden` : '–'}</td>
                      <td>{s.arrived ? pct(s.timeoutRate) : '–'}</td>
                      <td>
                        <SideRates side={sides} {...(s.sideTried ? { tried: s.sideTried } : {})} />
                      </td>
                      <td>
                        {isRef ? (
                          <span class="muted">–</span>
                        ) : r.paired ? (
                          <span title={`${r.paired.gained} Läufe gewann dieser Spieler, die die Referenz verlor; ${r.paired.lost} Läufe verlor er, die die Referenz gewann; ${r.paired.paired} Läufe kamen bei beiden an.`}>
                            {(() => {
                              const v = pairedVerdict(r.paired);
                              return <strong class={v === 'better' ? 'pos' : v === 'worse' ? 'neg' : ''}>{v === 'better' ? '▲ besser' : v === 'worse' ? '▼ schlechter' : '≈ kein klarer Unterschied'}</strong>;
                            })()}
                            <div class="small">{pairText(r.paired)}</div>
                          </span>
                        ) : (
                          '–'
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p class="muted small footnote">{X.footnote}</p>
          {rows.some((r) => r.stats.arrived < r.stats.n) && <p class="muted small footnote">{X.survivorNote}</p>}
        </>
      )}
      <CustomPanel exp={exp} meta={meta} nodes={nodes} difficulty={difficulty} list={list} />
    </div>
  );
}
