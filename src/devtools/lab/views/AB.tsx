/** "Stellschrauben A/B": the builder, or the result when the route names a variant and its baseline. */
import type { ExperimentListEntry, LabMeta } from '../../../lab/balanceApi';
import type { Route } from '../router';
import { ABBuilder } from './ABBuilder';
import { ABResult } from './ABResult';

export function AB({ route, meta, list }: { route: Route; meta: LabMeta; list: ExperimentListEntry[] }) {
  const [variant, base] = route.args;
  if (variant && base) return <ABResult variantId={variant} baseId={base} meta={meta} />;
  return <ABBuilder meta={meta} list={list} />;
}
