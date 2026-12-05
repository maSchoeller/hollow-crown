/** The log: one row per step, the round in the first column; the current step shows all its lines. A click or Enter jumps to the step. */
import { useEffect, useRef } from 'preact/hooks';
import type { LogRow } from '../../model/kampfReading';
import { KAMPF } from '../../strings/kampf';
import './log.css';

export function Log({ rows, current, onJump }: { rows: readonly LogRow[]; current: number; onJump: (frame: number) => void }) {
  const list = useRef<HTMLOListElement>(null);
  useEffect(() => {
    const el = list.current?.querySelector<HTMLElement>('[aria-current="step"]');
    // keep the current row in view inside the list only; never scroll the page itself
    const box = list.current;
    if (!el || !box) return;
    if (el.offsetTop < box.scrollTop) box.scrollTop = el.offsetTop;
    else if (el.offsetTop + el.offsetHeight > box.scrollTop + box.clientHeight) box.scrollTop = el.offsetTop + el.offsetHeight - box.clientHeight;
  }, [current]);
  const L = KAMPF.log;
  return (
    <section class="klog" aria-label={L.title}>
      <div class="klog-head t-caption t-muted" aria-hidden="true">
        <span class="klog-round">{L.round}</span>
        <span>{L.event}</span>
      </div>
      <ol class="klog-list" ref={list}>
        {rows.map((r) => {
          const on = current >= r.frame && current <= r.last;
          return (
            <li key={r.frame} class={`klog-item${r.firstOfRound ? ' klog-item-first' : ''}`}>
              <button type="button" class={`klog-row${on ? ' klog-row-on' : ''}`} aria-current={on ? 'step' : undefined} onClick={() => onJump(r.frame)}>
                <span class="klog-round">{r.firstOfRound ? r.round : ''}</span>
                <span class="klog-text">
                  <span class="klog-line">{r.head}</span>
                  {on && r.detail.map((d, i) => (
                    <span key={i} class="klog-detail">
                      {d}
                    </span>
                  ))}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
