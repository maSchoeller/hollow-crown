import type { ComponentChildren } from 'preact';
import { Icon } from './Icon';
import './listRow.css';

export interface ListRowProps {
  /** a link row (navigation) ... */
  href?: string;
  /** ... or a button row (action). One of the two. */
  onClick?: () => void;
  leading?: ComponentChildren;
  title: ComponentChildren;
  subtitle?: ComponentChildren;
  /** the one number or word on the right */
  trailing?: ComponentChildren;
  chevron?: boolean;
  selected?: boolean;
  /** screen reader text for the whole row when the visible parts are not enough */
  label?: string;
}

/** A row with hairline separator: leading glyph, title, optional subtitle, one trailing value, chevron. */
export function ListRow({ href, onClick, leading, title, subtitle, trailing, chevron = true, selected, label }: ListRowProps) {
  const body = (
    <>
      {leading !== undefined && <span class="row-lead">{leading}</span>}
      <span class="row-main">
        <span class="row-title">{title}</span>
        {subtitle !== undefined && <span class="row-sub">{subtitle}</span>}
      </span>
      {trailing !== undefined && <span class="row-trail">{trailing}</span>}
      {chevron && (
        <span class="row-chev">
          <Icon name="chevron" size={18} />
        </span>
      )}
    </>
  );
  const common = { class: `row${selected ? ' row-selected' : ''}`, ...(label ? { 'aria-label': label } : {}), ...(selected ? { 'aria-current': 'true' as const } : {}) };
  return href !== undefined ? (
    <a href={href} {...common}>
      {body}
    </a>
  ) : (
    <button type="button" onClick={onClick} {...common}>
      {body}
    </button>
  );
}
