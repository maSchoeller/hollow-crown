/** Line icons (24 px grid, 1.7 stroke). Decorative: the control around them carries the name. */
export const ICON_PATHS = {
  lage: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  ursache: 'M11 4a7 7 0 1 0 0 14a7 7 0 0 0 0-14zM20 20l-4-4',
  versuch: 'M4 7h10M18 7h2M4 17h2M10 17h10M14 4v6M6 14v6',
  kampf: 'M4 4l10 10M11 17l6-6M15.5 15.5L19 19M19 19l1.5 1.5M20 4L10 14M13 17l-6-6M8.5 15.5L5 19M5 19l-1.5 1.5',
  laeufe: 'M12 4a8 8 0 1 0 0 16a8 8 0 0 0 0-16zM12 8v4l3 2',
  help: 'M12 4a8 8 0 1 0 0 16a8 8 0 0 0 0-16zM9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1 .9-1 1.7M12 17h.01',
  chevron: 'M9 6l6 6-6 6',
  inspector: 'M4 5h16v14H4zM15 5v14',
  close: 'M6 6l12 12M18 6L6 18',
  back: 'M15 6l-6 6 6 6',
  next: 'M9 6l6 6-6 6',
  play: 'M8 5l11 7-11 7z',
  pause: 'M8 5v14M16 5v14',
} as const;
export type IconName = keyof typeof ICON_PATHS;

export function Icon({ name, size = 22 }: { name: IconName; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">
      <path d={ICON_PATHS[name]} />
    </svg>
  );
}
