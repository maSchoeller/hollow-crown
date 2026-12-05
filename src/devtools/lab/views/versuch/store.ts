/** What the Versuch view keeps while the user moves between views: the draft and the measurement in flight. Small stores with a hook, kept in sessionStorage. */
import { useEffect, useState } from 'preact/hooks';
import { emptyDraft, type Draft } from '../../model/versuchDraft';

export interface Store<T> {
  get: () => T;
  set: (next: T | ((cur: T) => T)) => void;
  subscribe: (fn: () => void) => () => void;
}

function read<T>(key: string, fallback: T): T {
  try {
    const raw = typeof sessionStorage === 'undefined' ? null : sessionStorage.getItem(key);
    return raw ? ({ ...fallback, ...(JSON.parse(raw) as object) } as T) : fallback;
  } catch {
    return fallback;
  }
}

export function createStore<T>(key: string, initial: () => T): Store<T> {
  let value = read(key, initial());
  const listeners = new Set<() => void>();
  return {
    get: () => value,
    set: (next) => {
      value = typeof next === 'function' ? (next as (cur: T) => T)(value) : next;
      try {
        if (typeof sessionStorage !== 'undefined') sessionStorage.setItem(key, JSON.stringify(value));
      } catch {
        // storage full or blocked: the draft then lives only as long as the page
      }
      for (const l of [...listeners]) l();
    },
    subscribe: (fn) => {
      listeners.add(fn);
      return () => void listeners.delete(fn);
    },
  };
}

/** Re-renders the component when the store changes. */
export function useStore<T>(store: Store<T>): [T, Store<T>['set']] {
  const [, tick] = useState(0);
  useEffect(() => store.subscribe(() => tick((n) => n + 1)), [store]);
  return [store.get(), store.set];
}

export const draftStore = createStore<Draft>('lab.versuch.draft', emptyDraft);

/** A measurement (or a save) that was started and has not been looked at yet. */
export interface Pending {
  jobId?: string;
  /** the run the variant is stored under */
  variantId?: string;
  baseId?: string;
  /** what the run is for: a measurement shows its result, a save only names the run */
  purpose?: 'measure' | 'save';
  /** when the job was started (ms), to tell a lost job from one the list does not show yet */
  at?: number;
  /** the request failed before a job existed */
  error?: string;
}
export const pendingStore = createStore<Pending>('lab.versuch.pending', () => ({}));
