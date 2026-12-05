/** Hook and helpers around `model/route.ts`: the current route from the hash, redirects of old routes, navigation. */
import { useEffect, useState } from 'preact/hooks';
import { applyPatch, buildRoute, parseRoute, type LabRoute, type RoutePatch } from '../model/route';

export type Navigate = (patch: RoutePatch, opts?: { replace?: boolean }) => void;

function current(): LabRoute {
  const { route, redirect } = parseRoute(location.hash);
  if (redirect && location.hash !== redirect) history.replaceState(null, '', redirect);
  return route;
}

/** Writes a route to the hash (a new history entry, or replacing the current one). */
export function go(route: LabRoute, replace = false): void {
  const hash = buildRoute(route);
  if (location.hash === hash) return;
  if (replace) {
    history.replaceState(null, '', hash);
    dispatchEvent(new HashChangeEvent('hashchange'));
  } else location.hash = hash;
}

/** `navigate(patch)`: the current route with the patch applied (see `applyPatch`). */
export const navigate: Navigate = (patch, opts) => go(applyPatch(parseRoute(location.hash).route, patch), opts?.replace);
/** The address a patch would lead to, for `<a href>`. */
export const hrefFor = (cur: LabRoute, patch: RoutePatch): string => buildRoute(applyPatch(cur, patch));

export function useRoute(): LabRoute {
  const [route, set] = useState(current);
  useEffect(() => {
    const on = () => set(current());
    addEventListener('hashchange', on);
    return () => removeEventListener('hashchange', on);
  }, []);
  return route;
}
