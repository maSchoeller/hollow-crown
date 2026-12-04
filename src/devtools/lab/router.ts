/** Hash routing: `#/<tab>/<arg>/<arg>?key=value`. Every view and selection is a URL. */
import { useEffect, useState } from 'preact/hooks';

export const TAB_IDS = ['uebersicht', 'stufen-kurve', 'strategien', 'stellschrauben', 'protokolle', 'kampagne'] as const;
export type TabId = (typeof TAB_IDS)[number];

export interface Route {
  tab: TabId;
  /** path parts after the tab: `[experiment]`, `[experiment, cellKey, seed]` (protocols), `[experimentA, experimentB]` (A/B) */
  args: string[];
  query: Record<string, string>;
}

/** The tab "Protokolle" lives at `#/protokoll/...` (as the product owner's example URL has it). */
const SLUG: Record<TabId, string> = { uebersicht: 'uebersicht', 'stufen-kurve': 'stufen-kurve', strategien: 'strategien', stellschrauben: 'stellschrauben', protokolle: 'protokoll', kampagne: 'kampagne' };

export function parseHash(hash: string): Route {
  const [path = '', qs = ''] = hash.replace(/^#\/?/, '').split('?');
  const [slug = '', ...args] = path.split('/').filter(Boolean).map(decodeURIComponent);
  const tab = TAB_IDS.find((t) => SLUG[t] === slug || t === slug) ?? 'uebersicht';
  const query: Record<string, string> = {};
  new URLSearchParams(qs).forEach((v, k) => (query[k] = v));
  return { tab, args, query };
}

export function buildHash(r: Route): string {
  const q = new URLSearchParams(Object.entries(r.query).filter(([, v]) => v !== ''));
  const path = [SLUG[r.tab], ...r.args].map(encodeURIComponent).join('/');
  return `#/${path}${q.size ? `?${q}` : ''}`;
}

export const href = (tab: TabId, args: string[] = [], query: Record<string, string> = {}): string => buildHash({ tab, args, query });
export const navigate = (hash: string): void => {
  if (location.hash !== hash) location.hash = hash;
};

export function useRoute(): Route {
  const [route, set] = useState(() => parseHash(location.hash));
  useEffect(() => {
    const on = () => set(parseHash(location.hash));
    addEventListener('hashchange', on);
    return () => removeEventListener('hashchange', on);
  }, []);
  return route;
}

/** The same route with changed query values (`''` removes one). */
export const withQuery = (r: Route, patch: Record<string, string>): string => buildHash({ ...r, query: { ...r.query, ...patch } });
