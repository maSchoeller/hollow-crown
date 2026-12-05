/** The protocol viewer: board, controls, timeline, synced protocol text, AI decision panel, per-unit summary, losses. */
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { BattleRecord } from '../../../lab/balanceTypes';
import { isMistake } from '../../../lab/describe';
import { Tip } from '../Tip';
import { DecisionPanel } from './DecisionPanel';
import { GridBoard } from './GridBoard';
import { lossMarkers, objectStatesAt, roundStarts, sections, sideDoneAt, stepFrame, tilesAt, unitByUid, unitState, type StepMode } from './model';
import { P } from './text';
import { TEAM_LOOK, terrainLook } from './terrainStyle';

const SPEEDS = [1, 2, 4, 8];
const isTyping = (t: EventTarget | null) => t instanceof HTMLElement && ['INPUT', 'SELECT', 'TEXTAREA'].includes(t.tagName);

function Timeline({ rec, frame, onJump }: { rec: BattleRecord; frame: number; onJump: (i: number) => void }) {
  const n = rec.frames.length;
  const x = (i: number) => 14 + (n > 1 ? (i / (n - 1)) * 772 : 0);
  const rounds = roundStarts(rec.frames);
  const marks = lossMarkers(rec);
  return (
    <svg
      class="ptimeline"
      viewBox="0 0 800 54"
      role="slider"
      aria-label={P.timeline}
      aria-valuemin={1}
      aria-valuemax={n}
      aria-valuenow={frame + 1}
      onClick={(e) => {
        const box = (e.currentTarget as SVGSVGElement).getBoundingClientRect();
        const u = ((e.clientX - box.left) / box.width) * 800;
        onJump(Math.max(0, Math.min(n - 1, Math.round(((u - 14) / 772) * (n - 1)))));
      }}
    >
      <rect x="14" y="26" width="772" height="6" rx="3" class="ptl-track" />
      <rect x="14" y="26" width={Math.max(0, x(frame) - 14)} height="6" rx="3" class="ptl-done" />
      {rounds.map((r) => (
        <g key={r.turn}>
          <line x1={x(r.frame)} x2={x(r.frame)} y1="20" y2="38" class="ptl-tick" />
          <text x={x(r.frame) + 2} y="48" class="ptl-label">
            R{r.turn}
          </text>
        </g>
      ))}
      {marks.map((m, i) => (
        <g
          key={i}
          class="ptl-mark"
          tabIndex={0}
          role="button"
          aria-label={P.lossMark(m.name, m.kind, m.turn)}
          onClick={(e) => {
            e.stopPropagation();
            onJump(m.frame);
          }}
          onKeyDown={(e) => e.key === 'Enter' && onJump(m.frame)}
        >
          <title>{P.lossMark(m.name, m.kind, m.turn)}</title>
          <polygon points={`${x(m.frame) - 6},8 ${x(m.frame) + 6},8 ${x(m.frame)},20`} class={m.kind === 'died' ? 'ptl-died' : 'ptl-downed'} />
          <text x={x(m.frame)} y="7" text-anchor="middle" class="ptl-mark-text">
            {m.kind === 'died' ? '✕' : '↓'}
          </text>
        </g>
      ))}
      <line x1={x(frame)} x2={x(frame)} y1="14" y2="42" class="ptl-cursor" />
      <circle cx={x(frame)} cy="29" r="5" class="ptl-knob" />
    </svg>
  );
}

function Legend({ rec }: { rec: BattleRecord }) {
  return (
    <div class="plegend">
      <h4>{P.terrain}</h4>
      <ul class="plegend-terrain">
        {rec.map.legend.map((t) => {
          const l = terrainLook(t);
          return (
            <li key={t.id} title={Object.entries(t.cost).map(([k, v]) => `${k}: ${v ?? '–'}`).join(' · ')}>
              <span class="pswatch" style={{ background: l.fill }}>
                {l.blocked ? <i class="pswatch-block" /> : null}
                {l.glyph}
              </span>
              {t.name}
              <span class="muted small">
                {' '}
                {t.defence ? `Abw. +${t.defence} ` : ''}
                {t.avoid ? `Ausw. +${t.avoid} ` : ''}
                {t.heal ? `Heilt ${t.heal} ` : ''}
                {l.blocked ? 'unbetretbar' : ''}
              </span>
            </li>
          );
        })}
      </ul>
      <h4>{P.tokens}</h4>
      <ul class="plegend-tokens">
        {(['player', 'enemy', 'other'] as const).map((t) => (
          <li key={t}>
            <svg width="20" height="20" viewBox="-10 -10 20 20" aria-hidden="true">
              {t === 'player' && <circle r="7" fill={TEAM_LOOK[t].fill} stroke={TEAM_LOOK[t].stroke} stroke-width="1.6" />}
              {t === 'enemy' && <polygon points="0,-9 9,0 0,9 -9,0" fill={TEAM_LOOK[t].fill} stroke={TEAM_LOOK[t].stroke} stroke-width="1.6" />}
              {t === 'other' && <polygon points="0,-8 8,7 -8,7" fill={TEAM_LOOK[t].fill} stroke={TEAM_LOOK[t].stroke} stroke-width="1.6" />}
            </svg>
            {TEAM_LOOK[t].word} ({TEAM_LOOK[t].shape})
          </li>
        ))}
      </ul>
      <h4>{P.marks}</h4>
      <ul class="plegend-marks muted small">
        {Object.values(P.tokenHelp).map((t) => (
          <li key={t}>{t}</li>
        ))}
      </ul>
      <p class="small">
        <strong>Ziel:</strong> {rec.map.objectives.text.victory}
      </p>
    </div>
  );
}

export function Viewer({ rec, initial, onFrame }: { rec: BattleRecord; initial: number; onFrame: (i: number) => void }) {
  const last = rec.frames.length - 1;
  const [frame, setFrame] = useState(Math.min(last, Math.max(0, initial)));
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(2);
  const [hover, setHover] = useState<string | undefined>();
  const textRef = useRef<HTMLDivElement>(null);
  const f = rec.frames[frame]!;
  const byUid = useMemo(() => unitByUid(rec), [rec]);
  const secs = useMemo(() => sections(rec.frames), [rec]);
  const tiles = useMemo(() => tilesAt(rec, frame), [rec, frame]);
  const objects = useMemo(() => objectStatesAt(rec, frame), [rec, frame]);
  const sideDone = useMemo(() => sideDoneAt(rec, frame), [rec, frame]);

  const go = (i: number) => {
    setFrame(Math.max(0, Math.min(last, i)));
  };
  const step = (mode: StepMode, dir: 1 | -1) => go(stepFrame(rec.frames, frame, mode, dir));

  useEffect(() => onFrame(frame), [frame]);
  // a link to another frame of the same run (hash change)
  useEffect(() => setFrame(Math.min(last, Math.max(0, initial))), [initial]);
  useEffect(() => {
    // the record changed (another run): start over
    setFrame(Math.min(last, Math.max(0, initial)));
    setPlaying(false);
  }, [rec.cellKey, rec.seed]);
  useEffect(() => {
    if (!playing) return;
    if (frame >= last) return void setPlaying(false);
    const t = setTimeout(() => setFrame((x) => Math.min(last, x + 1)), 1000 / speed);
    return () => clearTimeout(t);
  }, [playing, frame, speed]);
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (isTyping(e.target) || e.altKey || e.metaKey) return;
      const mode: StepMode = e.ctrlKey ? 'command' : e.shiftKey ? 'round' : 'frame';
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        e.preventDefault();
        step(mode, e.key === 'ArrowRight' ? 1 : -1);
      } else if (e.key === 'Home') go(0);
      else if (e.key === 'End') go(last);
      else if (e.key === ' ' && !(e.target instanceof HTMLButtonElement) && !(e.target instanceof HTMLAnchorElement)) {
        e.preventDefault();
        setPlaying((p) => !p);
      }
    };
    addEventListener('keydown', on);
    return () => removeEventListener('keydown', on);
  }, [frame, rec]);
  useEffect(() => {
    textRef.current?.querySelector('.ptext-on')?.scrollIntoView({ block: 'nearest' });
  }, [frame]);

  const hovered = hover ? f.units.find((u) => u[0] === hover) : undefined;
  const hu = hover ? byUid.get(hover) : undefined;
  const C = P.controls;
  const btn = (label: string, glyph: string, on: () => void, disabled = false) => (
    <button type="button" class="btn btn-small pbtn" title={label} aria-label={label} onClick={on} disabled={disabled}>
      {glyph}
    </button>
  );
  const player = rec.summary.perUnit.filter((s) => s.team === 'player');
  const others = rec.summary.perUnit.filter((s) => s.team !== 'player');

  return (
    <div class="pviewer">
      <div class="pviewer-left">
        <div class="pbar">
          <strong>{P.summary({ outcome: rec.outcome, turns: rec.turns, reason: rec.defeatReason ? (rec.units.find((u) => u.id === rec.defeatReason)?.name ?? rec.defeatReason) : '' })}</strong>
          <span class="muted"> · {rec.map.name} {rec.map.width}×{rec.map.height} · Seed {rec.seed} · {rec.cell.label ?? rec.node}</span>
        </div>
        <div class="pcontrols" role="group" aria-label="Abspielen">
          {btn(C.first, '⏮', () => go(0), frame === 0)}
          {btn(C.prevRound, '⏪', () => step('round', -1), frame === 0)}
          {btn(C.prevCommand, '◀◀', () => step('command', -1), frame === 0)}
          {btn(C.prevFrame, '◀', () => step('frame', -1), frame === 0)}
          <button type="button" class="btn btn-primary pbtn pbtn-play" onClick={() => (frame >= last ? (go(0), setPlaying(true)) : setPlaying(!playing))} aria-pressed={playing}>
            {playing ? `❚❚ ${C.pause}` : `▶ ${C.play}`}
          </button>
          {btn(C.nextFrame, '▶', () => step('frame', 1), frame === last)}
          {btn(C.nextCommand, '▶▶', () => step('command', 1), frame === last)}
          {btn(C.nextRound, '⏩', () => step('round', 1), frame === last)}
          {btn(C.last, '⏭', () => go(last), frame === last)}
          <label class="field field-inline">
            {C.speed}
            <select value={speed} onChange={(e) => setSpeed(Number((e.target as HTMLSelectElement).value))}>
              {SPEEDS.map((s) => (
                <option key={s} value={s}>
                  {s} Bilder/s
                </option>
              ))}
            </select>
          </label>
          <span class="pframe">
            {P.frameOf(frame, rec.frames.length)} · {P.round(f.turn)} · {P.phase[f.team] ?? f.team}
          </span>
        </div>
        <Timeline rec={rec} frame={frame} onJump={go} />
        <p class="muted small">{P.keys}</p>

        <div class="pboard-wrap">
          <GridBoard rec={rec} frame={f} tiles={tiles} objects={objects} hover={hover} onHover={setHover} />
          <div class="phover" aria-live="polite">
            {hu && hovered ? (
              <>
                <strong>{hu.name}</strong> · {hu.className} · {P.hover.level} {hu.level} · <span class="muted">{TEAM_LOOK[hu.team].word}</span>
                <br />
                {P.hover.hp} {hovered[3]} von {hovered[4]} · {P.hover.pos} ({hovered[1]},{hovered[2]})
                {unitState(hovered) !== 'ok' && ` · ${P.state[unitState(hovered)]}`}
                {hovered[5].filter((x) => !['downed', 'dead', 'boss'].includes(x)).length > 0 && <span class="muted"> · {hovered[5].filter((x) => !['downed', 'dead', 'boss'].includes(x)).join(', ')}</span>}
              </>
            ) : (
              <span class="muted">Mit der Maus über eine Figur fahren: Werte in diesem Bild.</span>
            )}
          </div>
        </div>


        {rec.map.objectives.text.side.length > 0 && (
          <ul class="psideobj small">
            {rec.map.objectives.text.side.map((s) => (
              <li key={s.id}>
                <span aria-hidden="true">{sideDone.has(s.id) ? '☑' : '☐'}</span> {s.text} <span class="muted">({sideDone.has(s.id) ? 'erfüllt' : 'offen'})</span>
              </li>
            ))}
          </ul>
        )}

        <h3>{P.units}</h3>
        <table class="table ptable">
          <thead>
            <tr>
              <th>{P.unitCols.name}</th>
              <th class="num">{P.unitCols.dealt}</th>
              <th class="num">{P.unitCols.taken}</th>
              <th class="num">{P.unitCols.kills}</th>
              <th class="num">{P.unitCols.downs}</th>
              <th class="num">{P.unitCols.heal}</th>
              <th>{P.unitCols.fate}</th>
            </tr>
          </thead>
          <tbody>
            {[...player, ...others].map((s) => (
              <tr key={s.uid} class={hover === s.uid ? 'row-hover' : ''} onMouseEnter={() => setHover(s.uid)} onMouseLeave={() => setHover(undefined)}>
                <td>
                  <span class={`pteam pteam-${s.team}`} title={TEAM_LOOK[s.team].shape} aria-hidden="true">
                    {s.team === 'player' ? '●' : s.team === 'enemy' ? '◆' : '▲'}
                  </span>{' '}
                  {s.name}
                </td>
                <td class="num">{s.damageDealt}</td>
                <td class="num">{s.damageTaken}</td>
                <td class="num">{s.kills}</td>
                <td class="num">{s.downs}</td>
                <td class="num">{s.healingDone ? `${s.healingDone} gegeben` : '–'}</td>
                <td>{s.fate ? (P.fate[s.fate] ?? s.fate) : '–'}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p class="muted small">
          Schaden insgesamt: Spieler {rec.summary.damage.player}, Gegner {rec.summary.damage.enemy}. Am Ende stehen {rec.summary.playersAliveAtEnd} Figuren der Spielerseite und {rec.summary.foesAliveAtEnd} Gegner.
        </p>

        <h3>{P.losses}</h3>
        {rec.summary.losses.length ? (
          <ul class="plosses">
            {rec.summary.losses.map((l, i) => (
              <li key={i}>
                <button type="button" class="linklike" onClick={() => go(l.frame)} title={P.atFrame}>
                  Bild {l.frame + 1}
                </button>{' '}
                {l.afterDown ? <span class="muted">(danach gestorben) </span> : null}
                {P.lossLine(l)}
              </li>
            ))}
          </ul>
        ) : (
          <p class="muted">{P.noLosses}</p>
        )}
      </div>

      <div class="pviewer-right">
        <section class="pcard pcard-decision">
          <h3>
            <Tip text="Die Gründe zeigt nur die Spieler-KI: Das Labor spielt den Spieler mit der KI des gewählten Spielertyps. Gegnerzüge haben keine Begründung." wide>
              <span class="term">{P.decision}</span>
            </Tip>
          </h3>
          <DecisionPanel rec={rec} frame={f} />
        </section>
        <section class="pcard pcard-text">
          <h3>
            {P.textTitle} <span class="muted small">{P.textHelp}</span>
          </h3>
          <div class="ptext" ref={textRef}>
            {secs.map((s) => (
              <div key={s.key} class="psec">
                <div class="psec-head">
                  {P.round(s.turn)} · {P.phase[s.team] ?? s.team}
                </div>
                {s.frames.map((i) => {
                  const fr = rec.frames[i]!;
                  return (
                    <div key={i} class={`pframe-lines${i === frame ? ' ptext-on' : ''}${(fr.decision && isMistake(fr.decision)) ? ' ptext-mistake' : ''}`} onClick={() => go(i)}>
                      <span class="pframe-no">{i + 1}</span>
                      <div class="pframe-text">
                        {(fr.text.length ? fr.text : ['(keine Ereignisse)']).map((l, k) => (
                          <div key={k} class={k === 0 ? 'pline-head' : 'pline'}>
                            {l}
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        </section>
        <section class="pcard">
          <Legend rec={rec} />
        </section>
      </div>
    </div>
  );
}
