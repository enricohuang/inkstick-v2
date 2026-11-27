import { nativeWorkConsumer } from './native-work.js';
import { getUmlMetamodelCatalog } from './catalog.js';
import { createHash } from 'node:crypto';
import { immutableData } from './immutable.js';
import { templateEffectiveCandidate } from './template-effective.js';
import { SemanticDataError, type UmlModelDocument, type UmlModelElement } from './resources.js';
import type { UmlModelIdentity } from './ownership.js';
import type { NativeTemplateTransfer } from './template-transfer.js';
export interface NativeClassifierComposition {
  readonly format: 'inkstick.uml-classifier-composition';
  readonly version: 1;
  readonly umlVersion: UmlModelDocument['umlVersion'];
  readonly status: 'constructed-composition';
  readonly root: UmlModelIdentity;
  readonly intermediates: readonly {
    readonly binding: UmlModelIdentity;
    readonly root: UmlModelIdentity;
    readonly transfer: NativeTemplateTransfer;
  }[];
  readonly generalizations: readonly {
    readonly binding: UmlModelIdentity;
    readonly identity: UmlModelIdentity;
    readonly general: UmlModelIdentity;
  }[];
  readonly evaluationModel: UmlModelDocument;
  readonly boundaryRewrites: readonly {
    readonly binding: UmlModelIdentity;
    readonly copy: UmlModelIdentity;
    readonly property: string;
  }[];
  readonly canonicalModel: false;
  readonly persistent: false;
  readonly fullClassifierCompositionSemantics: false;
  readonly fullTemplateExpansionSemantics: false;
  readonly fullModelValidation: false;
}
const key = (id: UmlModelIdentity) => JSON.stringify([id.resource, id.ref]);
/** UML 2.5.1 §9.3.3.1 combines the declared contents of the bound
 * classifier with one anonymous general per binding, in an evaluation graph. */
export function buildNativeClassifierComposition(
  document: UmlModelDocument,
  root: UmlModelIdentity,
  transfers: readonly NativeTemplateTransfer[],
  spend: () => void,
  options: { readonly consumeWork?: () => void } = {},
): NativeClassifierComposition {
  const consumeWork = nativeWorkConsumer(options.consumeWork);
  const resource = document.resources.find((r) => {
      consumeWork?.();
      return r.uri === root.resource;
    })!,
    bound = resource.elements.find((e) => {
      consumeWork?.();
      return e.id === root.ref;
    })!,
    occupied = new Set(
      resource.elements.map((e) => {
        consumeWork?.();
        return e.id;
      }),
    );
  for (const name of ['general', 'superClass', 'member', 'inheritedMember'])
    if (bound.properties[name] !== undefined)
      throw new SemanticDataError([
        {
          severity: 'error',
          category: 'unsupported-capability',
          code: 'classifier-composition-derived-boundary-unavailable',
          path: '/classifierComposition/properties/' + name,
          resourceUri: root.resource,
          elementId: root.ref,
          message: 'A stored ' + name + ' assertion needs an explicit combined boundary interpretation.',
          hint: 'Retain the native assertion;this read-only query does not silently discard it.',
        },
      ]);
  const ordered = [...transfers].sort((a, b) =>
      key(a.binding) < key(b.binding) ? -1 : key(a.binding) > key(b.binding) ? 1 : 0,
    ),
    generalizations: NativeClassifierComposition['generalizations'][number][] = [],
    boundaryRewrites: NativeClassifierComposition['boundaryRewrites'][number][] = [],
    edges: UmlModelElement[] = [];
  // Preserve the source Classifier identity and its declared parents.
  // These new Generalizations exist only in the evaluation graph.
  let model = document;
  for (const transfer of ordered) {
    spend();
    const candidate = templateEffectiveCandidate(model, transfer, {
      intermediateGeneral: true,
      consumeWork,
    });
    model = candidate.model;
    for (const rewrite of candidate.fragmentBoundaryRewrites)
      boundaryRewrites.push({ binding: transfer.binding, ...rewrite });
    let id =
      'template-general-' +
      createHash('sha256')
        .update(JSON.stringify([root, transfer.binding]))
        .digest('hex');
    while (occupied.has(id)) {
      spend();
      id += '-general';
    }
    occupied.add(id);
    const identity = { resource: root.resource, ref: id };
    generalizations.push({ binding: transfer.binding, identity, general: transfer.root });
    edges.push({ id, metaclass: 'Generalization', properties: { general: [transfer.root] } });
  }
  const evaluationModel = {
    ...model,
    resources: model.resources.map((r) => {
      consumeWork?.();
      return r.uri !== root.resource
        ? r
        : {
            ...r,
            elements: [
              ...r.elements.map((e) => {
                consumeWork?.();
                return e.id !== root.ref
                  ? e
                  : {
                      ...e,
                      properties: {
                        ...e.properties,
                        generalization: [
                          ...(e.properties.generalization ?? []),
                          ...generalizations.map((g) => g.identity),
                        ],
                      },
                    };
              }),
              ...edges,
            ],
          };
    }),
  };
  return immutableData({
    format: 'inkstick.uml-classifier-composition',
    version: 1,
    umlVersion: document.umlVersion,
    status: 'constructed-composition',
    root,
    intermediates: ordered.map((transfer) => ({
      binding: transfer.binding,
      root: transfer.root,
      transfer,
    })),
    generalizations,
    evaluationModel,
    boundaryRewrites,
    canonicalModel: false,
    persistent: false,
    fullClassifierCompositionSemantics: false,
    fullTemplateExpansionSemantics: false,
    fullModelValidation: false,
  });
}
/** A cycle newly introduced into an acyclic source must use at least one synthetic edge. */
export function classifierCompositionCycleBindings(
  composition: NativeClassifierComposition,
  spend: () => void,
): readonly UmlModelIdentity[] {
  const nodes = new Map(
    composition.evaluationModel.resources.flatMap((r) =>
      r.elements.map((e) => [key({ resource: r.uri, ref: e.id }), { uri: r.uri, e }] as const),
    ),
  );
  const resolve = (a: unknown, uri: string): string | undefined =>
    a && typeof a === 'object' && 'ref' in a
      ? key({ resource: 'resource' in a ? String(a.resource) : uri, ref: String(a.ref) })
      : undefined;
  const catalog = getUmlMetamodelCatalog(composition.umlVersion),
    edges = new Map<string, Set<string>>();
  const add = (specific: string, general: string) => {
    const values = edges.get(specific) ?? new Set<string>();
    values.add(general);
    edges.set(specific, values);
  };
  for (const [id, n] of nodes) {
    spend();
    for (const a of n.e.properties.generalization ?? []) {
      const g = nodes.get(resolve(a, n.uri) ?? '');
      if (g)
        for (const p of g.e.properties.general ?? []) {
          spend();
          const target = resolve(p, g.uri);
          if (target) add(id, target);
        }
    }
    if (catalog.isSubtypeOf(n.e.metaclass, 'Generalization'))
      for (const a of n.e.properties.specific ?? [])
        for (const b of n.e.properties.general ?? []) {
          spend();
          const specific = resolve(a, n.uri),
            general = resolve(b, n.uri);
          if (specific && general) add(specific, general);
        }
  }
  const parents = (id: string) => [...(edges.get(id) ?? [])];
  return composition.intermediates
    .filter((i) => {
      const queue = [key(i.root)],
        seen = new Set<string>();
      for (let at = 0; at < queue.length; at++) {
        spend();
        const id = queue[at]!;
        if (id === key(composition.root)) return true;
        if (seen.has(id)) continue;
        seen.add(id);
        queue.push(...parents(id));
      }
      return false;
    })
    .map((i) => i.binding);
}
