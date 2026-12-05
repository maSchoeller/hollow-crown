/** The state glyph: colour always paired with a shape, no arrows. Accessible name = the state word (plus the attrition word). */
import type { Lean, StateKey } from '../model/state';
import { ATTRITION_WORD, STATE_WORD } from '../strings/shared';
import './glyph.css';

export type GlyphShape = 'check' | 'diamond' | 'triangle' | 'dash';
export type GlyphTone = 'ok' | 'easy' | 'hard' | 'neutral';

/** Shape, tone and whether it is the outline version, per state. Pure. */
export function glyphLook(state: StateKey, lean?: Lean): { shape: GlyphShape; tone: GlyphTone; outline: boolean } {
  switch (state) {
    case 'passt':
      return { shape: 'check', tone: 'ok', outline: false };
    case 'zuLeicht':
      return { shape: 'diamond', tone: 'easy', outline: false };
    case 'zuSchwer':
      return { shape: 'triangle', tone: 'hard', outline: false };
    case 'unsicher':
      return lean === 'easy' ? { shape: 'diamond', tone: 'easy', outline: true } : lean === 'hard' ? { shape: 'triangle', tone: 'hard', outline: true } : { shape: 'dash', tone: 'neutral', outline: true };
    default:
      return { shape: 'dash', tone: 'neutral', outline: false };
  }
}

export interface GlyphProps {
  state: StateKey;
  /** direction of an uncertain (or hardly reached) cell: the outline takes this shape */
  lean?: Lean;
  /** small neutral dot: heavy attrition although the win rate fits */
  attrition?: boolean;
  size?: number;
  /** accessible name; default is the state word. `false` hides the glyph from assistive tech (when the word stands next to it). */
  label?: string | false;
}

export function Glyph({ state, lean, attrition, size = 20, label }: GlyphProps) {
  const { shape, tone, outline } = glyphLook(state, lean);
  const name = label === false ? undefined : (label ?? `${STATE_WORD[state]}${attrition ? `, ${ATTRITION_WORD}` : ''}`);
  const a11y = name === undefined ? { 'aria-hidden': true as const } : { role: 'img' as const, 'aria-label': name };
  return (
    <svg class={`glyph glyph-${tone}${outline ? ' glyph-outline' : ''}`} width={size} height={size} viewBox="0 0 20 20" focusable="false" {...a11y}>
      {shape === 'check' && (
        <>
          <circle class="glyph-body" cx="10" cy="10" r="8.2" />
          <path class="glyph-mark" d="M6 10.5l2.8 2.8L14 7.5" />
        </>
      )}
      {shape === 'diamond' && (
        <>
          <path class="glyph-body" d="M10 1.8L18.2 10 10 18.2 1.8 10z" />
          <path class="glyph-mark" d="M6.8 10h6.4" />
        </>
      )}
      {shape === 'triangle' && (
        <>
          <path class="glyph-body" d="M10 2.4L18.4 17.2H1.6z" />
          <path class="glyph-mark" d="M10 7.6v4.6M10 14.7v.1" />
        </>
      )}
      {shape === 'dash' && <path class="glyph-dash" d="M5.5 10h9" />}
      {attrition && <circle class="glyph-attr" cx="16.6" cy="3.4" r="2.6" />}
    </svg>
  );
}
