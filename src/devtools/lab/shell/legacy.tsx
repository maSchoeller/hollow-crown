/**
 * Bridge to the old lab views, for the placeholder roots of this stage. Each old view still takes the old `Route`; this builds it from
 * the new route. Goes away together with the old views (views/Overview.tsx and friends) when the new views are in.
 */
import type { ComponentChildren } from 'preact';
import type { LabRoute } from '../model/route';
import type { Route, TabId } from '../router';
import type { ViewProps } from './contract';

import '../legacy.css';

/** The old tab and the old route of the current new route. */
export function oldRoute(route: LabRoute, tab: TabId): Route {
  const { legacy: _l, mode, cell, base, ...rest } = route.extra;
  const query: Record<string, string> = { ...rest };
  if (mode && mode !== 'kampagne') query.mode = mode;
  if (route.player) query.player = route.player;
  if (tab === 'protokolle') {
    return { tab, args: [route.run ?? '', ...(cell ? [cell] : []), ...(cell && route.seed !== undefined ? [String(route.seed)] : [])].filter((a, i) => i === 0 || a !== ''), query };
  }
  if (tab === 'stellschrauben') return { tab, args: [route.run ?? '', ...(base ? [base] : [])].filter((a, i) => i === 0 || a !== ''), query: cell ? { ...query, cell } : query };
  return { tab, args: route.run ? [route.run] : [], query: cell ? { ...query, cell } : query };
}

const TAB_LABEL: Record<TabId, string> = { uebersicht: 'Übersicht', strategien: 'Spielertypen', kampagne: 'Kampagne', 'stufen-kurve': 'Stufen-Kurve', stellschrauben: 'Stellschrauben', protokolle: 'Protokolle' };

/** Which of the old tabs a placeholder shows: `extra.legacy`, else `kampagne` for `mode=kampagne`, else the first. */
export function legacyTab(route: LabRoute, tabs: TabId[]): TabId {
  const asked = route.extra.legacy as TabId | undefined;
  if (asked && tabs.includes(asked)) return asked;
  if (route.extra.mode === 'kampagne' && tabs.includes('kampagne')) return 'kampagne';
  return tabs[0]!;
}

/** The old look inside the new shell: scoped styles, and a small switch when a placeholder holds several old views. */
export function LegacyFrame({ props, tabs, children }: { props: ViewProps; tabs: TabId[]; children: (tab: TabId, route: Route) => ComponentChildren }) {
  const tab = legacyTab(props.route, tabs);
  const { mode: _m, ...extra } = props.route.extra;
  return (
    <div class="legacy" data-stage="placeholder">
      {tabs.length > 1 && (
        <nav class="legacy-tabs" aria-label="Alte Ansichten">
          {tabs.map((t) => (
            <a key={t} href={props.hrefFor({ extra: { ...extra, legacy: t } })} aria-current={t === tab ? 'page' : undefined} class={t === tab ? 'legacy-tab legacy-tab-on' : 'legacy-tab'}>
              {TAB_LABEL[t]}
            </a>
          ))}
        </nav>
      )}
      {children(tab, oldRoute(props.route, tab))}
    </div>
  );
}

