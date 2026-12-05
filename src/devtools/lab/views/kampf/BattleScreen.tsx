/**
 * One battle on screen: loads the record, holds play and tempo, reads frame and chosen unit from the address, handles the keys.
 * Level one is the sentence, the board and the scrubber; the rest sits in the inspector and in the log.
 */
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { CellResult, ExperimentResult } from '../../../../lab/balanceTypes';
import { isMistake } from '../../../../lab/describe';
import { battleRows, outcomeSentence, type BattleSelection } from '../../model/kampf';
import { DEFAULT_SPEED, frameFromRoute, logRows, objectStatesAt, stepFrame, tilesAt, type PlaySpeed } from '../../model/kampfReading';
import { parseRoute } from '../../model/route';
import type { ViewProps } from '../../shell/contract';
import { InspectorSlot, ToolbarSlot } from '../../shell/slots';
import { KAMPF } from '../../strings/kampf';
import { DIFFICULTY_LABEL, VIEW_LABEL } from '../../strings/shared';
import { Button } from '../../ui/Button';
import { Icon } from '../../ui/Icon';
import { ErrorState, LoadingState } from '../../ui/States';
import { missionName, playerName } from '../../model/labels';
import { Board } from './Board';
import { Controls } from './Controls';
import { KampfInspector } from './KampfInspector';
import { Log } from './Log';
import { PickerMenu } from './PickerMenu';
import { useRecord } from './useRecord';
import './kampf.css';

export interface BattleScreenProps {
  view: ViewProps;
  exp: ExperimentResult;
  cell: CellResult;
  sel: BattleSelection;
  seed: number;
  onField: (patch: Partial<BattleSelection>) => void;
  onRun: (seed: number) => void;
  /** back to the picker */
  onChoose: () => void;
}

const isFormField = (t: EventTarget | null): boolean => t instanceof HTMLElement && ['INPUT', 'SELECT', 'TEXTAREA'].includes(t.tagName);

export function BattleScreen({ view, exp, cell, sel, seed, onField, onRun, onChoose }: BattleScreenProps) {
  const { route, navigate, meta } = view;
  const { load, retry } = useRecord(exp, cell.key, seed);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<PlaySpeed>(DEFAULT_SPEED);
  const rec = load.status === 'ready' ? load.rec : undefined;
  const frames = rec?.frames;
  const last = (frames?.length ?? 1) - 1;
  const frameNo = frames ? frameFromRoute(route.extra.f, frames.length) : 0;
  const selected = route.extra.unit && rec?.units.some((u) => u.uid === route.extra.unit) ? route.extra.unit : undefined;
  const row = battleRows(cell).find((r) => r.seed === seed);

  // frame and chosen unit live in the address; stepping replaces the entry so the history stays clean
  const setExtra = (patch: Record<string, string>) => navigate({ extra: { ...parseRoute(location.hash).route.extra, ...patch } }, { replace: true });
  const goto = (i: number) => setExtra({ f: i > 0 ? String(Math.min(last, i) + 1) : '' });
  const select = (uid: string | undefined) => setExtra({ unit: uid ?? '' });
  const step = (dir: 1 | -1, mode: 'frame' | 'round' = 'frame') => frames && goto(stepFrame(frames, frameNo, mode, dir));

  // a newly chosen battle starts paused
  useEffect(() => setPlaying(false), [cell.key, seed]);
  useEffect(() => {
    if (!playing || !frames) return;
    if (frameNo >= last) return void setPlaying(false);
    const t = setTimeout(() => goto(frameNo + 1), 1000 / speed);
    return () => clearTimeout(t);
  }, [playing, frameNo, speed, frames]);

  // the handler is rebuilt each render, the listener reads the newest one
  const keys = useRef<(e: KeyboardEvent) => void>(() => undefined);
  keys.current = (e) => {
    if (e.defaultPrevented || e.altKey || e.metaKey || e.ctrlKey) return;
    if (e.key === 'Escape') {
      if (isFormField(e.target)) return;
      if (selected) {
        e.preventDefault();
        select(undefined);
      } else if (route.from) navigate({ view: route.from });
      return;
    }
    if (!frames || isFormField(e.target)) return;
    const mode = e.shiftKey ? 'round' : 'frame';
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      step(e.key === 'ArrowRight' ? 1 : -1, mode);
    } else if (e.key === 'Home') goto(0);
    else if (e.key === 'End') goto(last);
    else if (e.key === ' ' && !(e.target instanceof HTMLButtonElement) && !(e.target instanceof HTMLAnchorElement)) {
      e.preventDefault();
      togglePlay();
    }
  };
  useEffect(() => {
    const on = (e: KeyboardEvent) => keys.current(e);
    addEventListener('keydown', on);
    return () => removeEventListener('keydown', on);
  }, []);

  const togglePlay = () => {
    if (!frames) return;
    if (playing) return void setPlaying(false);
    if (frameNo >= last) goto(0);
    setPlaying(true);
  };

  const tiles = useMemo(() => (rec ? tilesAt(rec, frameNo) : []), [rec, frameNo]);
  const objects = useMemo(() => (rec ? objectStatesAt(rec, frameNo) : new Map<string, string>()), [rec, frameNo]);
  const rows = useMemo(() => (rec ? logRows(rec.frames, KAMPF.log.noEvents, (f) => !!f.decision && isMistake(f.decision), KAMPF.log.waiting) : []), [rec]);

  const summary = KAMPF.head.where(missionName(meta, sel.mission), DIFFICULTY_LABEL[sel.difficulty], playerName(meta, sel.player), row?.number ?? seed);
  const back = route.from;

  return (
    <div class="kampf">
      <ToolbarSlot>
        {back && (
          <a class="button button-text kampf-back" href={view.hrefFor({ view: back })} aria-label={KAMPF.toolbar.back(VIEW_LABEL[back])}>
            <Icon name="back" size={18} />
            {VIEW_LABEL[back]}
          </a>
        )}
        <PickerMenu exp={exp} meta={meta} sel={sel} seed={seed} onField={onField} onRun={onRun} summary={summary} />
      </ToolbarSlot>
      {load.status === 'loading' && (
        <>
          <InspectorSlot>
            <p class="t-muted">{KAMPF.inspector.nobody}</p>
          </InspectorSlot>
          <LoadingState text={`${KAMPF.recording.title} ${KAMPF.recording.text}`} />
        </>
      )}
      {load.status === 'error' && (
        <>
          <InspectorSlot>
            <p class="t-muted">{KAMPF.inspector.nobody}</p>
          </InspectorSlot>
          <ErrorState title={KAMPF.recordFailed.title} message={load.message} onRetry={retry} action={<Button variant="text" onClick={onChoose}>{KAMPF.recordFailed.action}</Button>} />
        </>
      )}
      {rec && frames && (
        <>
          <InspectorSlot>
            <KampfInspector rec={rec} frame={frames[frameNo]!} frameIndex={frameNo} selected={selected} onSelect={select} onJump={goto} />
          </InspectorSlot>
          <div class="kampf-grid">
            <div class="kampf-main">
              <header class="kampf-head">
                <h1 class="t-large">{outcomeSentence(rec)}</h1>
                <p class="t-muted">{rec.map.objectives.text.victory}</p>
              </header>
              <Board rec={rec} frame={frames[frameNo]!} tiles={tiles} objects={objects} selected={selected} onSelect={select} />
              <Controls frames={frames} frame={frameNo} playing={playing} speed={speed} onFrame={goto} onStep={(d) => step(d)} onPlay={togglePlay} onSpeed={setSpeed} />
            </div>
            <Log rows={rows} current={frameNo} onJump={goto} />
          </div>
        </>
      )}
    </div>
  );
}
