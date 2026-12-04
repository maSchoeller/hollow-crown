/** A view of a later stage: clearly marked, with what it will show and the route it was opened with. */
import type { Route } from '../router';
import { T } from '../text';

export function Placeholder({ route, title, will }: { route: Route; title: string; will: string }) {
  return (
    <div class="placeholder" role="note">
      <span class="placeholder-tag">In Arbeit</span>
      <h2>{title}</h2>
      <p>{T.placeholder(title)}</p>
      <p class="muted">Hier erscheint: {will}</p>
      <p class="muted small">
        Adresse: <code>{location.hash || '#/'}</code>
        {route.args.length ? ` · Angaben: ${route.args.join(' / ')}` : ''}
      </p>
    </div>
  );
}
