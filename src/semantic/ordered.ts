import { immutableData } from './immutable.js';
import type { UmlModelIdentity } from './ownership.js';
import type { SemanticDataError, UmlModelAtom } from './resources.js';

const key = (id: UmlModelIdentity) => JSON.stringify([id.resource, id.ref]);

/** Order a known subset only when its sequence is established. Membership is
 * supplied by native reference closure;record order never supplies sequence. */
export function orderedNativeSubset(options: {
  readonly members: readonly UmlModelIdentity[];
  readonly stored: readonly UmlModelAtom[] | undefined;
  readonly resolve: (atom: UmlModelAtom) => UmlModelIdentity;
  readonly spend: () => void;
  readonly missingOrder: () => SemanticDataError;
}): readonly UmlModelIdentity[] {
  if (options.members.length <= 1) return immutableData([...options.members]);
  if (options.stored === undefined) throw options.missingOrder();
  const wanted = new Set(options.members.map(key)),
    result: UmlModelIdentity[] = [];
  for (const atom of options.stored) {
    options.spend();
    const target = options.resolve(atom);
    if (wanted.has(key(target))) result.push(target);
  }
  return immutableData(result);
}
