/** Play, step back and forward, the scrubber over the whole battle with its round marks, and the tempo. Pure presentation: the frame and the play state live in the screen. */
import type { Frame } from '../../../../lab/balanceTypes';
import { labelEvery, PLAY_SPEEDS, roundStarts, scrubPercent, type PlaySpeed } from '../../model/kampfReading';
import { KAMPF } from '../../strings/kampf';
import { IconButton } from '../../ui/Button';
import { Icon } from '../../ui/Icon';
import { Segmented } from '../../ui/Segmented';
import './controls.css';

export interface ControlsProps {
  frames: readonly Frame[];
  frame: number;
  playing: boolean;
  speed: PlaySpeed;
  onFrame: (i: number) => void;
  onStep: (dir: 1 | -1) => void;
  onPlay: () => void;
  onSpeed: (s: PlaySpeed) => void;
}

export function Controls({ frames, frame, playing, speed, onFrame, onStep, onPlay, onSpeed }: ControlsProps) {
  const last = frames.length - 1;
  const rounds = roundStarts(frames);
  const round = frames[frame]?.turn ?? 1;
  const every = labelEvery(rounds.length);
  const C = KAMPF.controls;
  return (
    <div class="kc">
      <div class="kc-row">
        <div class="kc-buttons" role="group" aria-label={C.group}>
          <IconButton label={C.back} disabled={frame <= 0} onClick={() => onStep(-1)}>
            <Icon name="back" />
          </IconButton>
          <IconButton label={playing ? C.pause : C.play} pressed={playing} onClick={onPlay}>
            <Icon name={playing ? 'pause' : 'play'} />
          </IconButton>
          <IconButton label={C.forward} disabled={frame >= last} onClick={() => onStep(1)}>
            <Icon name="next" />
          </IconButton>
        </div>
        <span class="kc-readout" aria-live="off">
          {C.readout(round, rounds.length)}
        </span>
        <Segmented<`${PlaySpeed}`>
          label={C.speed}
          value={`${speed}`}
          options={PLAY_SPEEDS.map((s) => ({ value: `${s}` as `${PlaySpeed}`, label: C.speedLabels[s] ?? `${s}` }))}
          onChange={(v) => onSpeed(Number(v) as PlaySpeed)}
        />
      </div>
      <div class="kc-scrub">
        <input
          class="kc-range"
          type="range"
          min={0}
          max={Math.max(0, last)}
          step={1}
          value={frame}
          aria-label={C.scrubber}
          aria-valuetext={C.scrubberValue(round, frame + 1, frames.length)}
          onInput={(e) => onFrame(Number((e.currentTarget as HTMLInputElement).value))}
        />
        <div class="kc-marks" aria-hidden="true">
          {rounds.map((r, i) => (
            <span key={r.round} class="kc-mark" style={{ left: `${scrubPercent(r.frame, frames.length)}%` }}>
              {i % every === 0 ? r.round : ''}
            </span>
          ))}
        </div>
      </div>
      <p class="kc-keys t-caption t-muted">{C.keys}</p>
    </div>
  );
}
