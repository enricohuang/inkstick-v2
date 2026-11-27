import { nativeWorkConsumer } from './native-work.js';
import { getUmlMetamodelCatalog } from './catalog.js';
import { immutableData } from './immutable.js';
import {
  SemanticDataError,
  SemanticReferenceIndex,
  type UmlModelDocument,
  type UmlModelReference,
} from './resources.js';
import type { UmlModelIdentity } from './ownership.js';
import { packageMergeOrder, type PackageMergeGraph } from './package-merge-graph.js';
export const packageIdentityKey = (id: UmlModelIdentity) => JSON.stringify([id.resource, id.ref]);
/** Canonical native adapter;the graph kernel has no dependency on this transport. */
export function nativePackageMergeGraph(
  document: UmlModelDocument,
  ownerOf: (id: UmlModelIdentity) => UmlModelIdentity | undefined,
  maxSteps = 100000,
  options: { readonly consumeWork?: () => void } = {},
): {
  readonly graph: PackageMergeGraph;
  readonly identity: (id: string) => UmlModelIdentity;
  readonly mergeCount: number;
} {
  const consumeWork = nativeWorkConsumer(options.consumeWork);
  if (!Number.isSafeInteger(maxSteps) || maxSteps < 1)
    throw new SemanticDataError([
      {
        severity: 'error',
        category: 'malformed-transport',
        code: 'invalid-package-merge-work-budget',
        path: '/options/maxSteps',
        message: 'Package merge work needs a positive safe integer.',
        hint: 'Supply a finite positive work limit.',
      },
    ]);
  const catalog = getUmlMetamodelCatalog(document.umlVersion),
    references = new SemanticReferenceIndex(document),
    nodes = new Map(
      document.resources.flatMap((r, ri) =>
        r.elements.map((e, ei) => {
          consumeWork?.();
          const identity = immutableData({ resource: r.uri, ref: e.id });
          return [
            packageIdentityKey(identity),
            { identity, e, path: '/resources/' + ri + '/elements/' + ei },
          ] as const;
        }),
      ),
    ),
    subtypes = new Map<string, boolean>();
  const is = (kind: string, type: string) => {
    consumeWork?.();
    const k = JSON.stringify([kind, type]);
    let value = subtypes.get(k);
    if (value === undefined) {
      value = catalog.isSubtypeOf(kind, type);
      subtypes.set(k, value);
    }
    return value;
  };
  const resolve = (ref: UmlModelReference, from?: string) => {
    consumeWork?.();
    const r = references.resolve(ref, from);
    if (!r.ok) throw new SemanticDataError([r.diagnostic]);
    return nodes.get(packageIdentityKey(r.target))!;
  };
  const descriptions: Record<string, string> = {
    'package-merge-cycle': 'There can be no cycles in the PackageMerge directed graph.',
    'package-merge-containing-package': 'A Package cannot merge a Package in which it is contained.',
    'package-merge-contained-package': 'A Package cannot merge a Package that it contains.',
    'package-merge-parent-cycle': 'The package nesting graph contains a cycle.',
    'package-merge-parent-unavailable': 'A nesting package is unavailable in this graph.',
    'package-merge-target-unavailable': 'The merged Package is unavailable in this graph.',
  };
  const fail = (
    code: string,
    id: string,
    related: readonly string[],
    message = descriptions[code] ?? code,
  ) => {
    const n = nodes.get(id);
    return new SemanticDataError([
      {
        severity: 'error',
        category: code === 'package-merge-work-budget-exhausted' ? 'inconclusive' : 'invalid-model',
        code,
        path: (n?.path ?? '') + (n && is(n.e.metaclass, 'PackageMerge') ? '/properties/mergedPackage' : ''),
        resourceUri: n?.identity.resource,
        elementId: n?.identity.ref,
        message,
        hint: 'Repair native merge/nesting references,or increase an exhausted explicit budget;no copied model or completed merge is inferred.',
        relatedElements: [...new Set(related)].flatMap((k) => (nodes.has(k) ? [nodes.get(k)!.identity] : [])),
      },
    ]);
  };
  const packages = [...nodes].filter(([, n]) => is(n.e.metaclass, 'Package')).map(([id]) => id),
    packageSet = new Set(packages),
    merges = new Map<string, { id: string; target: string }[]>();
  let mergeCount = 0,
    steps = 0;
  for (const [id, node] of nodes)
    if (is(node.e.metaclass, 'PackageMerge')) {
      const owner = ownerOf(node.identity),
        receiver = owner && packageIdentityKey(owner);
      if (!receiver || !packageSet.has(receiver))
        throw fail(
          'package-merge-receiver-required',
          id,
          [],
          'PackageMerge needs its actual receiving Package owner.',
        );
      const values = node.e.properties.mergedPackage,
        atom = values?.[0];
      if (values?.length !== 1 || !atom || typeof atom !== 'object' || !('ref' in atom))
        throw fail(
          'package-merge-target-required',
          id,
          [receiver],
          'PackageMerge needs exactly one mergedPackage reference.',
        );
      const target = resolve(atom, node.identity.resource),
        targetKey = packageIdentityKey(target.identity);
      if (!packageSet.has(targetKey))
        throw fail(
          'package-merge-target-not-package',
          id,
          [receiver, targetKey],
          'mergedPackage must reference a native Package.',
        );
      const list = merges.get(receiver) ?? [];
      list.push({ id, target: targetKey });
      merges.set(receiver, list);
      mergeCount++;
    }
  return {
    graph: {
      packages: () => packages,
      parent: (id) => {
        const owner = ownerOf(nodes.get(id)!.identity),
          key = owner && packageIdentityKey(owner);
        return key && packageSet.has(key) ? key : undefined;
      },
      merges: (id) => merges.get(id) ?? [],
      spend: (id) => {
        consumeWork?.();
        if (++steps > maxSteps)
          throw fail(
            'package-merge-work-budget-exhausted',
            id,
            [],
            'Package merge analysis exceeded its ' +
              maxSteps +
              '-step budget;no partial result was published.',
          );
      },
      issue: fail,
    },
    identity: (id) => nodes.get(id)!.identity,
    mergeCount,
  };
}

export function assertNativePackageMergeTopology(
  document: UmlModelDocument,
  ownerOf: (id: UmlModelIdentity) => UmlModelIdentity | undefined,
  maxSteps?: number,
  options: { readonly consumeWork?: () => void } = {},
): void {
  const consumeWork = nativeWorkConsumer(options.consumeWork);
  if (
    !document.resources.some((r) =>
      r.elements.some((e) => {
        consumeWork?.();
        return e.metaclass === 'PackageMerge';
      }),
    )
  )
    return;
  const adapter = nativePackageMergeGraph(document, ownerOf, maxSteps, { consumeWork });
  packageMergeOrder(adapter.graph);
}
