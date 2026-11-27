import { classifierAncestors } from './interface-queries.js';
import { immutableData } from './immutable.js';
export interface PackageMergeTypeGraph {
  kind(id: string): 'class-or-datatype' | 'other';
  parents(id: string): Iterable<string>;
  spend(id: string): void;
  issue(
    code: string,
    related: readonly string[],
    category: 'invalid-model' | 'inconclusive' | 'semantic-variation',
  ): Error;
}
export interface PackageMergeTypeSelection {
  readonly types: readonly string[];
  readonly commonSupertypes: readonly string[];
  readonly minimalCommonSupertypes: readonly string[];
  readonly selected: string;
  readonly selection: 'same-type' | 'unique-minimal-common-supertype' | 'explicit-common-supertype';
}
/**
 * UML 2.5.1 §12.2.3.3 checks conformity of matching typed elements.
 * Traverse only the declared Generalizations. If several incomparable
 * minima remain, preserve the choice point for the caller.
 */
export function selectPackageMergeType(
  types: readonly (string | undefined)[],
  graph: PackageMergeTypeGraph,
  choice?: string,
): PackageMergeTypeSelection {
  if (!types.length || types.some((id) => id === undefined))
    throw graph.issue(
      'package-merge-type-unspecified',
      types.filter((id): id is string => id !== undefined),
      'inconclusive',
    );
  const ids = [...new Set(types as readonly string[])],
    closures = new Map<string, Set<string>>();
  const closure = (id: string): Set<string> => {
    let set = closures.get(id);
    if (!set) {
      graph.spend(id);
      set = new Set([
        id,
        ...classifierAncestors(id, {
          parents: (id) => graph.parents(id),
          spend: (id) => graph.spend(id),
          cycle: (id) => graph.issue('package-merge-type-generalization-cycle', [id], 'invalid-model'),
        }),
      ]);
      closures.set(id, set);
    }
    return set;
  };
  let common: string[];
  if (ids.some((id) => graph.kind(id) === 'other')) {
    if (ids.length !== 1) throw graph.issue('package-merge-other-types-must-match', ids, 'invalid-model');
    common = [ids[0]!];
  } else {
    const sets = ids.map(closure);
    common = [...sets[0]!]
      .filter((candidate) => {
        graph.spend(candidate);
        return sets.every((s) => s.has(candidate));
      })
      .sort();
  }
  if (!common.length) throw graph.issue('package-merge-types-no-common-supertype', ids, 'invalid-model');
  const minima =
    ids.length === 1
      ? [ids[0]!]
      : common.filter(
          (candidate) =>
            !common.some((other) => {
              graph.spend(other);
              return other !== candidate && closure(other).has(candidate);
            }),
        );
  if (choice !== undefined) {
    if (!common.includes(choice) || (ids.length === 1 && choice !== ids[0]))
      throw graph.issue('package-merge-type-choice-not-conforming', [...ids, choice], 'invalid-model');
    return immutableData({
      types: [...types] as readonly string[],
      commonSupertypes: common,
      minimalCommonSupertypes: minima,
      selected: choice,
      selection: ids.length === 1 ? 'same-type' : 'explicit-common-supertype',
    });
  }
  if (minima.length !== 1)
    throw graph.issue('package-merge-type-selection-required', minima, 'semantic-variation');
  return immutableData({
    types: [...types] as readonly string[],
    commonSupertypes: common,
    minimalCommonSupertypes: minima,
    selected: minima[0]!,
    selection: ids.length === 1 ? 'same-type' : 'unique-minimal-common-supertype',
  });
}
