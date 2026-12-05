/** The content views of the missions the draft edits, as far as they are loaded; subscribing loads them. */
import { useEffect, useState } from 'preact/hooks';
import type { ContentView } from '../../../../lab/balanceApi';
import { mapContentResource } from '../../data';

export function useMapViews(nodes: string[]): Record<string, NonNullable<ContentView['map']>> {
  const [, tick] = useState(0);
  const key = nodes.join('|');
  useEffect(() => {
    const offs = nodes.map((n) => {
      const r = mapContentResource(n);
      const off = r.subscribe(() => tick((x) => x + 1));
      void r.load();
      return off;
    });
    return () => offs.forEach((off) => off());
  }, [key]);
  const out: Record<string, NonNullable<ContentView['map']>> = {};
  for (const n of nodes) {
    const m = mapContentResource(n).state.data?.map;
    if (m) out[n] = m;
  }
  return out;
}
