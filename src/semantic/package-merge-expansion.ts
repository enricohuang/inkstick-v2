import {
  inspectMergeRedefinitions,
  nativeRedefinitionRoles,
  type NativePackageMergeRedefinitionResolution,
} from './package-merge-redefinitions.js';
import {
  inspectMergeSubsettings,
  type NativePackageMergeSubsettingResolution,
} from './package-merge-subsetting.js';
import { createHash } from 'node:crypto';
import { getUmlMetamodelCatalog } from './catalog.js';
import { NativeMultiplicityIndex } from './multiplicity.js';
import { normalizePackageMergeSpecifics, mergePackageOrderedSequence } from './package-merge-specific.js';
import { selectPackageMergeType, type PackageMergeTypeSelection } from './package-merge-types.js';
import {
  parseNativePackageMergeExpansionOptions,
  type NativePackageMergeExpansionOptions,
  type NativePackageMergeNormalizationOptions,
} from './package-merge-traits.js';
import { nativeDefault } from './defaults.js';
import { immutableData } from './immutable.js';
import { NativeOwnershipIndex, type UmlModelIdentity } from './ownership.js';
import { NativeStoredPropertyIndex } from './properties.js';
import { NativeReferenceRelations } from './relations.js';
import {
  expandPackageMergeTree,
  type PackageMergeCopyNode,
  type PackageMergeExpansionGraph,
} from './package-merge-expansion-graph.js';
import {
  mergePackageMultiplicityTraits,
  mergePackageCharacteristics,
  type PackageMergeTraits,
  type PackageMergeMultiplicityTraits,
} from './package-merge-traits.js';
import { packageIdentityKey as key } from './package-merge-native-graph.js';
import {
  parseUmlModelJson,
  semanticResourceUriSchema,
  SemanticDataError,
  SemanticReferenceIndex,
  type SemanticDiagnostic,
  type UmlModelAtom,
  type UmlModelDocument,
  type UmlModelElement,
  type UmlModelReference,
  type UmlModelResource,
} from './resources.js';

export interface NativePackageMergeTypeResolution {
  readonly element: UmlModelIdentity;
  readonly origins: readonly UmlModelIdentity[];
  readonly sourceTypes: readonly {
    readonly element: UmlModelIdentity;
    readonly type: UmlModelIdentity;
  }[];
  readonly contextualTypes: readonly UmlModelIdentity[];
  readonly commonSupertypes: readonly UmlModelIdentity[];
  readonly minimalCommonSupertypes: readonly UmlModelIdentity[];
  readonly selectedType: UmlModelIdentity;
  readonly selection: PackageMergeTypeSelection['selection'];
}
export interface NativePackageMergeExpansion {
  readonly format: 'inkstick.uml-package-merge-expansion';
  readonly version: 1;
  readonly umlVersion: UmlModelDocument['umlVersion'];
  readonly status: 'constructed-structural-merge';
  readonly receiving: UmlModelIdentity;
  readonly root: UmlModelIdentity;
  readonly resource: UmlModelResource;
  readonly document: UmlModelDocument;
  readonly copies: readonly { readonly source: UmlModelIdentity; readonly copy: UmlModelIdentity }[];
  readonly synthesized: readonly {
    readonly copy: UmlModelIdentity;
    readonly owner: UmlModelIdentity;
    readonly property: 'lowerValue' | 'upperValue';
  }[];
  readonly typeResolutions: readonly NativePackageMergeTypeResolution[];
  readonly matchedTypeConformanceChecked: true;
  readonly redefinitionResolutions?: readonly NativePackageMergeRedefinitionResolution[];
  readonly matchedRedefinitionInvariantsChecked?: true;
  readonly subsettingResolutions?: readonly NativePackageMergeSubsettingResolution[];
  readonly matchedSubsettingInvariantsChecked?: true;
  readonly canonicalModel: true;
  readonly sourceResourcesRetained: true;
  readonly fullPackageMergeSemantics: false;
  readonly fullModelValidation: false;
}
/** A new document revision;the original resources are retained in sourceDocument. */
export interface NativePackageMergeNormalization extends Omit<
  NativePackageMergeExpansion,
  'format' | 'status' | 'sourceResourcesRetained'
> {
  readonly format: 'inkstick.uml-package-merge-normalization';
  readonly status: 'normalized-structural-merge';
  readonly sourceDocument: UmlModelDocument;
  readonly sourceResourcesRetained: false;
  readonly sourceSnapshotRetained: true;
  readonly receivingIdentitiesPreserved: true;
  readonly normalizedResources: readonly UmlModelResource[];
  readonly removedDirectives: readonly UmlModelIdentity[];
}
export type NativePackageMergeResult = NativePackageMergeExpansion | NativePackageMergeNormalization;
interface Access {
  readonly document: UmlModelDocument;
  readonly relations: NativeReferenceRelations;
  readonly ownership: NativeOwnershipIndex;
  readonly maxSteps: number;
  matchedCharacteristics(
    a: UmlModelReference,
    b: UmlModelReference,
  ): { readonly characteristics: PackageMergeTraits };
}
interface Source {
  identity: UmlModelIdentity;
  element: UmlModelElement;
  path: string;
}
interface Frame {
  tree: PackageMergeCopyNode;
  id: string;
  resource: string;
  receiving?: string;
  parent?: Frame;
  children: Frame[];
  scope: Map<string, Frame[]>;
}
const isRef = (a: UmlModelAtom): a is UmlModelReference => typeof a === 'object' && 'ref' in a;
/** A copied canonical structural result. Unsupported combinations fail explicitly;
 * this is not a complete model/constraint compatibility decision procedure. */
export function expandNativePackageMerge(
  access: Access,
  reference: UmlModelReference,
  inputOptions: NativePackageMergeExpansionOptions = {},
): NativePackageMergeExpansion {
  return constructNativePackageMerge(
    access,
    reference,
    inputOptions,
    false,
  ) as NativePackageMergeExpansion;
}
export function normalizeNativePackageMerge(
  access: Access,
  reference: UmlModelReference,
  inputOptions: NativePackageMergeNormalizationOptions = {},
): NativePackageMergeNormalization {
  return constructNativePackageMerge(
    access,
    reference,
    inputOptions,
    true,
  ) as NativePackageMergeNormalization;
}
/**
 * UML 2.5.1 §§12.2.3.2–12.2.3.3 retain the source increments and
 * retarget references to their copied elements in the resulting context.
 * Normalization uses the same plan and keeps the receiver's existing identities.
 */
function constructNativePackageMerge(
  access: Access,
  reference: UmlModelReference,
  inputOptions: NativePackageMergeExpansionOptions,
  normalizing: boolean,
): NativePackageMergeResult {
  const options = parseNativePackageMergeExpansionOptions(inputOptions);
  const doc = access.document,
    catalog = getUmlMetamodelCatalog(doc.umlVersion),
    refs = new SemanticReferenceIndex(doc),
    nodes = new Map<string, Source>();
  let steps = 0;
  for (const [ri, r] of doc.resources.entries())
    for (const [ei, e] of r.elements.entries()) {
      const identity = { resource: r.uri, ref: e.id };
      nodes.set(key(identity), { identity, element: e, path: '/resources/' + ri + '/elements/' + ei });
    }
  const resolve = (r: UmlModelReference, from?: string) => {
    const result = refs.resolve(r, from);
    if (!result.ok) throw new SemanticDataError([result.diagnostic]);
    return key(result.target);
  };
  const rootKey = resolve(reference),
    sourceRoot = nodes.get(rootKey)!;
  const issue = (
    code: string,
    id: string,
    related: readonly string[] = [],
    category: SemanticDiagnostic['category'] = 'unsupported-capability',
    message = code,
  ): SemanticDataError => {
    const n = nodes.get(id) ?? sourceRoot;
    return new SemanticDataError([
      {
        severity: 'error',
        category,
        code,
        path: n.path,
        resourceUri: n.identity.resource,
        elementId: n.identity.ref,
        relatedElements: related.map((id) => nodes.get(id)!.identity),
        message,
        hint:
          category === 'inconclusive'
            ? 'Increase the explicit work limit or reduce this request;no partial result was published.'
            : 'Preserve the source identities and address this native merge obligation;no guessed combination was published.',
      },
    ]);
  };
  const spend = (id = rootKey) => {
    if (++steps > access.maxSteps)
      throw issue('package-merge-expansion-budget-exhausted', id, [], 'inconclusive');
  };
  const scalar = (n: Source, name: string) =>
    n.element.properties[name]?.[0] ??
    nativeDefault(catalog.property(n.element.metaclass, name), catalog);
  const is = (id: string, type: string) => catalog.isSubtypeOf(nodes.get(id)!.element.metaclass, type);
  if (!is(rootKey, 'Package'))
    throw issue('package-merge-package-required', rootKey, [], 'invalid-model');
  const choices = (options.typeChoices ?? []).map((c) => {
    const element = resolve(c.element, sourceRoot.identity.resource),
      n = nodes.get(element)!;
    if (!is(element, 'Property') && !is(element, 'Parameter'))
      throw issue('package-merge-type-choice-element-required', element, [], 'invalid-model');
    const type = resolve(c.type, n.identity.resource);
    if (!is(type, 'Type'))
      throw issue('package-merge-type-choice-type-required', element, [type], 'invalid-model');
    return { element, type };
  });
  const chosenElements = new Set<string>();
  for (const c of choices) {
    if (chosenElements.has(c.element))
      throw issue('duplicate-package-merge-type-choice', c.element, [], 'malformed-transport');
    chosenElements.add(c.element);
  }
  const usedChoices = new Set<number>();
  if (normalizing && options.resourceUri !== undefined)
    throw issue(
      'package-merge-normalization-resource-fixed',
      rootKey,
      [],
      'malformed-transport',
      'Normalization preserves the receiving resource URI;omit resourceUri.',
    );
  const uri = normalizing
    ? sourceRoot.identity.resource
    : (options.resourceUri ??
      'urn:inkstick:package-merge:' +
        createHash('sha256')
          .update(
            JSON.stringify(
              choices.length
                ? [rootKey, doc, [...choices].sort((a, b) => a.element.localeCompare(b.element))]
                : [rootKey, doc],
            ),
          )
          .digest('hex'));
  if (!semanticResourceUriSchema.safeParse(uri).success)
    throw issue('package-merge-result-uri-invalid', rootKey, [], 'malformed-transport');
  if (!normalizing && doc.resources.some((r) => r.uri === uri))
    throw issue('package-merge-result-uri-occupied', rootKey, [], 'edit-conflict');
  const childCache = new Map<string, { role: string; target: string }[]>(),
    mergeCache = new Map<string, string[]>();
  const children = (id: string) => {
    const hit = childCache.get(id);
    if (hit) return hit;
    const n = nodes.get(id)!,
      properties = catalog.properties(n.element.metaclass).filter((p) => p.composite && !p.derived),
      out: { role: string; target: string }[] = [];
    for (const child of access.ownership.ownedElements(n.identity)) {
      spend(id);
      const target = key(child);
      if (is(target, 'PackageMerge')) continue;
      const roles = properties.filter((p) =>
        access.relations.referenceSet(n.identity, p.name).some((r) => key(r) === target),
      );
      // Prefer the most specific stored composite field over its subset ancestors.
      const explicit = roles.filter((p) =>
        n.element.properties[p.name]?.some((a) => isRef(a) && resolve(a, n.identity.resource) === target),
      );
      const role =
        (explicit.length ? explicit : roles).find(
          (p) =>
            !roles.some(
              (q) =>
                q.definition.id !== p.definition.id &&
                (q.subsets.includes(p.definition.id) || q.redefines.includes(p.definition.id)),
            ),
        ) ?? roles[0];
      if (!role) throw issue('package-merge-copy-ownership-role-unavailable', id, [target]);
      out.push({ role: role.name, target });
    }
    // Ownership query order follows source records; canonical planning does not.
    for (const role of new Set(out.map((e) => e.role)))
      if (
        catalog.property(n.element.metaclass, role).ordered &&
        out.filter((e) => e.role === role).length > 1 &&
        !n.element.properties[role]
      )
        throw issue(
          'package-merge-inferred-owned-order-unavailable',
          id,
          [],
          'unsupported-capability',
          'Multiple owned elements have no explicit native ordered containment declaration.',
        );
    out.sort((a, b) => a.role.localeCompare(b.role) || a.target.localeCompare(b.target));
    childCache.set(id, out);
    return out;
  };
  const ownedClosure = (id: string) => {
    const all = new Set<string>(),
      queue = [id];
    for (let at = 0; at < queue.length; at++) {
      spend(id);
      const next = queue[at]!;
      if (all.has(next)) continue;
      all.add(next);
      queue.push(...children(next).map((e) => e.target));
    }
    return all;
  };
  const merges = (id: string) => {
    const hit = mergeCache.get(id);
    if (hit) return hit;
    if (!is(id, 'Package')) return [];
    const n = nodes.get(id)!,
      result: string[] = [];
    for (const merge of access.relations.referenceSet(n.identity, 'packageMerge')) {
      spend(id);
      const target = access.relations.referenceSet(merge, 'mergedPackage')[0];
      if (!target) throw issue('package-merge-target-required', key(merge), [], 'invalid-model');
      result.push(key(target));
    }
    result.sort();
    mergeCache.set(id, result);
    const receiving = ownedClosure(id);
    for (const target of result) {
      const merged = ownedClosure(target);
      for (const member of receiving) {
        const source = nodes.get(member)!;
        for (const values of Object.values(source.element.properties))
          for (const atom of values) {
            spend(member);
            if (isRef(atom)) {
              const to = resolve(atom, source.identity.resource);
              if (merged.has(to) && !receiving.has(to))
                throw issue(
                  'package-merge-receiving-reference-to-merged',
                  member,
                  [to],
                  'invalid-model',
                  'A receiving increment explicitly references an element of the merged increment.',
                );
            }
          }
      }
    }
    return result;
  };
  const sourceRefs = (id: string, field: string) => {
    const n = nodes.get(id)!,
      stored = n.element.properties[field];
    return catalog.property(n.element.metaclass, field).ordered && stored !== undefined
      ? stored.filter(isRef).map((a) => resolve(a, n.identity.resource))
      : access.relations.referenceSet(n.identity, field).map(key);
  };
  const sourceOwner = (id: string) => {
    const owner = access.ownership.ownerOf(nodes.get(id)!.identity);
    return owner ? key(owner) : undefined;
  };
  const classifierMerge = (id: string) => ['Class', 'DataType', 'Association'].some((t) => is(id, t));
  const associationEnd = (id: string) =>
    is(id, 'Property') &&
    sourceRefs(id, 'association').some((a) => sourceRefs(a, 'memberEnd').length === 2);
  const matchKey = (n: PackageMergeCopyNode) => {
    const origin = n.origins[0]!;
    if (is(origin, 'Operation')) return undefined; // contextual signature pass
    if (is(origin, 'Association') && sourceRefs(origin, 'memberEnd').length !== 2) return undefined;
    if (is(origin, 'Parameter')) {
      const owner = sourceOwner(origin);
      if (owner && is(owner, 'Operation')) {
        const dir = scalar(nodes.get(origin)!, 'direction'),
          parameters = sourceRefs(owner, 'ownedParameter').filter(
            (p) => (scalar(nodes.get(p)!, 'direction') === 'return') === (dir === 'return'),
          );
        return JSON.stringify([
          n.metatype,
          dir === 'return' ? 'return' : 'nonreturn',
          parameters.indexOf(origin),
        ]);
      }
    }
    if (!n.name) return undefined;
    return JSON.stringify([n.metatype, n.name]);
  };
  const graph: PackageMergeExpansionGraph = {
    spend,
    issue: (code, id, related) =>
      issue(
        code,
        id,
        related,
        code.includes('cycle') || code.includes('ambiguous')
          ? 'invalid-model'
          : code.includes('depth')
            ? 'inconclusive'
            : 'unsupported-capability',
      ),
    node(id) {
      spend(id);
      const n = nodes.get(id)!,
        owned = children(id);
      if (is(id, 'Package')) {
        const seen = new Map<string, string>();
        for (const edge of owned)
          if (is(edge.target, 'Classifier')) {
            const child = nodes.get(edge.target)!,
              name = scalar(child, 'name');
            if (
              typeof name !== 'string' ||
              !name.length ||
              typeof scalar(n, 'name') !== 'string' ||
              !String(scalar(n, 'name')).length
            )
              throw issue(
                'package-merge-classifier-qualified-name-required',
                edge.target,
                [],
                'invalid-model',
              );
            const k = JSON.stringify([child.element.metaclass, name]);
            if (seen.has(k))
              throw issue(
                'package-merge-ambiguous-classifier',
                edge.target,
                [seen.get(k)!],
                'invalid-model',
              );
            seen.set(k, edge.target);
          }
      }
      const name = catalog.isSubtypeOf(n.element.metaclass, 'NamedElement')
        ? scalar(n, 'name')
        : undefined;
      return {
        id,
        metatype: n.element.metaclass,
        ...(typeof name === 'string' ? { name } : {}),
        children: owned,
        merges: merges(id),
      };
    },
    matchKey,
    combine(a, b, packageRoot) {
      const type = a.metatype,
        origin = a.origins[0]!;
      if (type !== b.metatype)
        throw issue('package-merge-metatype-combination-unavailable', origin, b.origins);
      const receiving = nodes.get(origin)!,
        op = is(origin, 'Operation'),
        parameter = is(origin, 'Parameter');
      if (!(
        is(origin, 'Package') ||
        classifierMerge(origin) ||
        is(origin, 'Property') ||
        op ||
        is(origin, 'EnumerationLiteral') ||
        parameter
      )) {
        const allowed = [
          'Association',
          'Operation',
          'Constraint',
          'Enumeration',
          'EnumerationLiteral',
        ].includes(type);
        throw issue(
          allowed
            ? 'package-merge-specific-transformation-unavailable'
            : 'package-merge-nonmergeable-matching-increments',
          origin,
          b.origins,
          allowed ? 'unsupported-capability' : 'invalid-model',
        );
      }
      if (
        parameter &&
        [...a.origins, ...b.origins].some((id) => {
          const owner = sourceOwner(id);
          return !owner || !is(owner, 'Operation');
        })
      )
        throw issue('package-merge-nonmergeable-matching-increments', origin, b.origins, 'invalid-model');
      if (op)
        for (const id of b.origins)
          if (scalar(nodes.get(id)!, 'isQuery') === true && scalar(receiving, 'isQuery') !== true)
            throw issue('package-merge-query-receiving-required', origin, [id], 'invalid-model');
      if (is(origin, 'Association'))
        for (const merged of b.origins) {
          const ends = sourceRefs(origin, 'memberEnd');
          if (
            new Set(ends.map((id) => scalar(nodes.get(id)!, 'name'))).size !== ends.length ||
            new Set(sourceRefs(merged, 'memberEnd').map((id) => scalar(nodes.get(id)!, 'name'))).size !==
              sourceRefs(merged, 'memberEnd').length
          )
            throw issue('package-merge-association-end-correspondence-unavailable', origin, [merged]);
          if (ends.length !== 2 || sourceRefs(merged, 'memberEnd').length !== 2)
            throw issue('package-merge-binary-association-required', origin, [merged]);
          for (const end of sourceRefs(merged, 'memberEnd')) {
            const n = nodes.get(end)!,
              name = scalar(n, 'name'),
              matches = ends.filter(
                (e) =>
                  scalar(nodes.get(e)!, 'name') === name &&
                  nodes.get(e)!.element.metaclass === n.element.metaclass,
              );
            if (typeof name !== 'string' || !name.length || matches.length !== 1)
              throw issue('package-merge-association-end-correspondence-unavailable', end, ends);
            const target = matches[0]!,
              r = nodes.get(target)!;
            if (scalar(n, 'aggregation') === 'composite' && scalar(r, 'aggregation') !== 'composite')
              throw issue('package-merge-receiving-composite-required', target, [end], 'invalid-model');
            if (sourceOwner(end) === merged && sourceOwner(target) !== origin)
              throw issue(
                'package-merge-receiving-association-owner-required',
                target,
                [end],
                'invalid-model',
              );
          }
        }
      for (const id of [...a.origins, ...b.origins]) {
        const n = nodes.get(id)!;
        for (const field of Object.keys(n.element.properties)) {
          const p = catalog.property(type, field);
          if (
            (field === 'ownedRule' ||
              field === 'profileApplication' ||
              field === 'appliedProfile' ||
              field === 'ownedTemplateSignature' ||
              field === 'templateBinding') &&
            n.element.properties[field]!.length
          )
            throw issue(
              'package-merge-dependent-compatibility-unavailable',
              id,
              [],
              'unsupported-capability',
              'Matching ' +
                type +
                ' has ' +
                p.definition.id +
                ' requiring its specific semantic compatibility interpretation.',
            );
        }
      }
      return is(origin, 'Property') || parameter ? ['lowerValue', 'upperValue'] : [];
    },
  };
  // Identity membership uses actual ownership,including directives/bound literals.
  const receivingIds = new Set<string>(),
    removedDirectives: UmlModelIdentity[] = [];
  if (normalizing) {
    const pending = [rootKey];
    for (let at = 0; at < pending.length; at++) {
      const id = pending[at]!;
      spend(id);
      if (receivingIds.has(id)) continue;
      receivingIds.add(id);
      if (is(id, 'PackageMerge')) removedDirectives.push(nodes.get(id)!.identity);
      pending.push(...access.ownership.ownedElements(nodes.get(id)!.identity).map(key));
    }
  }
  const occupied = new Map(doc.resources.map((r) => [r.uri, new Set(r.elements.map((e) => e.id))]));
  const allocate = (base: string, resource: string): string => {
    let ids = occupied.get(resource);
    if (!ids) {
      ids = new Set();
      occupied.set(resource, ids);
    }
    let id = base,
      suffix = 0;
    while (ids.has(id)) {
      spend(rootKey);
      id = base + '_' + ++suffix;
    }
    ids.add(id);
    return id;
  };
  const claimed = new Set<string>();
  const tree = normalizePackageMergeSpecifics(expandPackageMergeTree(graph, rootKey), graph, {
      is,
      scalar: (id, field) => scalar(nodes.get(id)!, field),
      refs: sourceRefs,
      owner: sourceOwner,
      spend,
      issue: (code, id, related, invalid) =>
        issue(code, id, related, invalid ? 'invalid-model' : 'unsupported-capability'),
    }),
    multiplicity = new NativeMultiplicityIndex(doc),
    frames: Frame[] = [],
    copies: NativePackageMergeExpansion['copies'][number][] = [],
    synthesized: NativePackageMergeExpansion['synthesized'][number][] = [];
  const frame = (tree: PackageMergeCopyNode, parent?: Frame): Frame => {
    spend(tree.origins[0]!);
    const primary = tree.origins[0]!,
      receiving =
        normalizing &&
        receivingIds.has(primary) &&
        (!parent || (parent.receiving !== undefined && sourceOwner(primary) === parent.receiving))
          ? primary
          : undefined;
    if (receiving && claimed.has(receiving))
      throw issue(
        'package-merge-normalization-receiving-identity-conflict',
        primary,
        [receiving],
        'unsupported-capability',
        'One receiving identity would be published in two contexts;no revision was published.',
      );
    const original = receiving ? nodes.get(receiving)!.identity : undefined,
      resource = original?.resource ?? parent?.resource ?? uri,
      id =
        original?.ref ??
        (normalizing ? allocate('merge_' + frames.length, resource) : 'm' + frames.length);
    if (receiving) claimed.add(receiving);
    const f: Frame = { tree, id, resource, receiving, parent, children: [], scope: new Map() };
    frames.push(f);
    f.children = tree.children.map((e) => frame(e.node, f));
    for (const origin of tree.origins) f.scope.set(origin, [f]);
    for (const child of f.children)
      for (const [origin, targets] of child.scope) {
        spend(origin);
        f.scope.set(origin, [...(f.scope.get(origin) ?? []), ...targets]);
      }
    return f;
  };
  const top = frame(tree),
    output = new Map<string, UmlModelElement[]>(),
    typeResolutions: NativePackageMergeTypeResolution[] = [],
    identity = (f: Frame): UmlModelIdentity => ({ resource: f.resource, ref: f.id });
  const emit = (resource: string, e: UmlModelElement) => {
    const values = output.get(resource) ?? [];
    values.push(e);
    output.set(resource, values);
  };
  const relative = (target: UmlModelIdentity, resource: string): UmlModelReference =>
    target.resource === resource ? { ref: target.ref } : target;
  // Resolve copied references in the nearest matching ownership context.
  // When one source is copied in two contexts, fail rather than choosing by ID.
  const rewrite = (atom: UmlModelAtom, source: Source, f: Frame): UmlModelAtom => {
    spend(source.identity.ref ? key(source.identity) : rootKey);
    if (!isRef(atom)) return atom;
    const target = resolve(atom, source.identity.resource);
    for (let scope: Frame | undefined = f; scope; scope = scope.parent) {
      spend(key(source.identity));
      const matches = scope.scope.get(target);
      if (matches?.length === 1) return relative(identity(matches[0]!), f.resource);
      if (matches && matches.length > 1) {
        const retained = normalizing
          ? matches.find((candidate) => candidate.receiving === target)
          : undefined;
        if (retained) return relative(identity(retained), f.resource);
        throw issue('package-merge-reference-context-ambiguous', key(source.identity), [target]);
      }
    }
    return { ...nodes.get(target)!.identity };
  };
  const copyFrames = new Map(frames.map((f) => [key(identity(f)), f])),
    identityFromKey = (id: string): UmlModelIdentity => {
      const [resource, ref] = JSON.parse(id) as [string, string];
      return { resource, ref };
    };
  const typeParents = (id: string): readonly string[] => {
    const f = copyFrames.get(id);
    if (f) {
      const result: string[] = [];
      for (const child of f.children)
        if (is(child.tree.origins[0]!, 'Generalization'))
          for (const origin of child.tree.origins) {
            spend(origin);
            const source = nodes.get(origin)!;
            const parents = sourceRefs(origin, 'general');
            if (!parents.length)
              throw issue(
                'package-merge-type-generalization-target-required',
                origin,
                [],
                'invalid-model',
              );
            for (const parent of parents) {
              const r = rewrite(identityFromKey(parent), source, child) as UmlModelReference;
              result.push(key({ resource: r.resource ?? child.resource, ref: r.ref }));
            }
          }
      return [...new Set(result)];
    }
    const source = nodes.get(id)!;
    if (!catalog.isSubtypeOf(source.element.metaclass, 'Classifier')) return [];
    const result: string[] = [];
    for (const gen of sourceRefs(id, 'generalization')) {
      spend(gen);
      const parents = sourceRefs(gen, 'general');
      if (!parents.length)
        throw issue('package-merge-type-generalization-target-required', gen, [], 'invalid-model');
      result.push(...parents);
    }
    return [...new Set(result)];
  };
  const redefinitionFrames = frames.filter(
    (f) =>
      f.tree.origins.length > 1 &&
      is(f.tree.origins[0]!, 'RedefinableElement') &&
      f.tree.origins.some((id) => sourceRefs(id, 'redefinedElement').length > 0),
  );
  const selectedSources = [...new Set(redefinitionFrames.flatMap((f) => f.tree.origins))],
    sourceStage = selectedSources.length
      ? inspectMergeRedefinitions(
          doc,
          selectedSources.map((id) => nodes.get(id)!.identity),
          {
            maxSteps: access.maxSteps,
            consumeWork: (id) => spend(key(id)),
            diagnostic: (d) => ({
              ...d,
              message: 'PackageMerge source redefinition check: ' + d.message,
            }),
          },
        )
      : undefined;
  const subsettingFrames = frames.filter(
    (f) =>
      f.tree.origins.length > 1 &&
      is(f.tree.origins[0]!, 'Property') &&
      f.tree.origins.some(
        (id) =>
          sourceRefs(id, 'subsettedProperty').length || scalar(nodes.get(id)!, 'isDerivedUnion') === true,
      ),
  );
  const subsettingSources = [...new Set(subsettingFrames.flatMap((f) => f.tree.origins))],
    sourceSubsettings = subsettingSources.length
      ? inspectMergeSubsettings(
          doc,
          subsettingSources.map((id) => nodes.get(id)!.identity),
          {
            maxSteps: access.maxSteps,
            consumeWork: (id) => spend(key(id)),
            diagnostic: (d) => ({ ...d, message: 'PackageMerge source subsetting check: ' + d.message }),
          },
        )
      : undefined;
  const roleCache = new Map<string, ReturnType<typeof nativeRedefinitionRoles>>();
  for (const f of frames) {
    spend(f.tree.origins[0]!);
    const origins = f.tree.origins.map((id) => nodes.get(id)!),
      primary = origins[0]!,
      type = f.tree.metatype,
      matched = origins.length > 1,
      properties: Record<string, UmlModelAtom[]> = {};
    for (const origin of origins) copies.push({ source: origin.identity, copy: identity(f) });
    let typeSelection: PackageMergeTypeSelection | undefined;
    if (matched && (is(f.tree.origins[0]!, 'Property') || is(f.tree.origins[0]!, 'Parameter'))) {
      const sourceTypes = origins.map((s) => {
        const atom = s.element.properties.type?.[0];
        return atom && isRef(atom) ? resolve(atom, s.identity.resource) : undefined;
      });
      const typed = origins.map((s) => {
        const atom = s.element.properties.type?.[0];
        if (!atom || !isRef(atom)) return undefined;
        const r = rewrite(atom, s, f) as UmlModelReference;
        return key({ resource: r.resource ?? f.resource, ref: r.ref });
      });
      const explicit = choices.flatMap((c, i) =>
        f.tree.origins.includes(c.element) ? [{ ...c, index: i }] : [],
      );
      if (explicit.length > 1)
        throw issue(
          'package-merge-type-choice-conflict',
          f.tree.origins[0]!,
          explicit.map((c) => c.element),
          'malformed-transport',
        );
      let choice: string | undefined;
      if (explicit[0]) {
        const c = explicit[0],
          r = rewrite(identityFromKey(c.type), nodes.get(c.element)!, f) as UmlModelReference;
        choice = key({ resource: r.resource ?? f.resource, ref: r.ref });
        usedChoices.add(c.index);
      }
      const externalReentries: { source: string; target: string }[] = [];
      const parents = (id: string) => {
        const result = typeParents(id);
        if (!copyFrames.has(id))
          for (const parent of result) {
            const r = rewrite(identityFromKey(parent), nodes.get(id)!, f) as UmlModelReference;
            if (key({ resource: r.resource ?? f.resource, ref: r.ref }) !== parent)
              externalReentries.push({ source: id, target: parent });
          }
        return result;
      };
      const boundary = () =>
        issue(
          'package-merge-type-external-context-unavailable',
          f.tree.origins[0]!,
          [...new Set(externalReentries.flatMap((r) => [r.source, r.target]))],
          'unsupported-capability',
          'Retained external ancestry re-enters a copied receiving namespace. Complete virtual namespace interpretation is required;no increment type or false rewritten conformance was published.',
        );
      try {
        typeSelection = selectPackageMergeType(
          typed,
          {
            kind: (id) => {
              const meta = copyFrames.get(id)?.tree.metatype ?? nodes.get(id)!.element.metaclass;
              return ['Class', 'DataType'].some((t) => catalog.isSubtypeOf(meta, t))
                ? 'class-or-datatype'
                : 'other';
            },
            parents,
            spend: () => spend(f.tree.origins[0]!),
            issue: (code, related, category) =>
              issue(
                code,
                f.tree.origins[0]!,
                [
                  ...new Set([
                    ...sourceTypes.filter((id): id is string => id !== undefined),
                    ...related.flatMap(
                      (id) => copyFrames.get(id)?.tree.origins ?? (nodes.has(id) ? [id] : []),
                    ),
                  ]),
                ],
                category,
                code + ';contextual candidates=' + JSON.stringify(related.map(identityFromKey)),
              ),
          },
          choice,
        );
      } catch (error) {
        if (
          externalReentries.length &&
          !(
            error instanceof SemanticDataError &&
            error.diagnostics.some(
              (d) =>
                d.code === 'package-merge-type-generalization-cycle' || d.category === 'inconclusive',
            )
          )
        )
          throw boundary();
        throw error;
      }
      if (externalReentries.length) throw boundary();
      typeResolutions.push({
        element: identity(f),
        origins: origins.map((s) => s.identity),
        sourceTypes: origins.map((s, i) => ({
          element: s.identity,
          type: identityFromKey(sourceTypes[i]!),
        })),
        contextualTypes: typed.map((id) => identityFromKey(id!)),
        commonSupertypes: typeSelection.commonSupertypes.map(identityFromKey),
        minimalCommonSupertypes: typeSelection.minimalCommonSupertypes.map(identityFromKey),
        selectedType: identityFromKey(typeSelection.selected),
        selection: typeSelection.selection,
      });
    }
    const transformed = new Set([
      'visibility',
      'isAbstract',
      'isFinalSpecialization',
      'isLeaf',
      'isDerived',
      'isReadOnly',
      'isOrdered',
      'isUnique',
      'isStatic',
    ]);
    if (matched && !is(f.tree.origins[0]!, 'Package'))
      for (const field of new Set(origins.flatMap((n) => Object.keys(n.element.properties)))) {
        const p = catalog.property(type, field);
        if (associationEnd(f.tree.origins[0]!) && field === 'aggregation') {
          const values = origins.map((n) => scalar(n, 'aggregation'));
          if (values.some((v) => v !== values[0]) && values[0] !== 'composite')
            throw issue(
              'package-merge-stored-value-combination-unavailable',
              f.tree.origins[0]!,
              f.tree.origins,
              'unsupported-capability',
              'No selected transformation chooses between these different non-composite aggregation declarations.',
            );
          continue;
        }
        if (
          (is(f.tree.origins[0]!, 'Operation') && field === 'isQuery') ||
          (is(f.tree.origins[0]!, 'Parameter') && field === 'name')
        )
          continue;
        if (p.upper !== 1 || p.composite || transformed.has(field)) continue;
        const values = origins.map(
          (n) =>
            n.element.properties[field] ??
            (() => {
              const value = nativeDefault(p, catalog);
              return value === undefined ? [] : [value];
            })(),
        );
        if (values.some((v) => v.some((a) => typeof a === 'object' && a !== null && 'ref' in a)))
          continue;
        if (values.some((v) => JSON.stringify(v) !== JSON.stringify(values[0])))
          throw issue(
            field === 'isDerivedUnion'
              ? 'package-merge-derived-union-combination-unavailable'
              : 'package-merge-stored-value-combination-unavailable',
            f.tree.origins[0]!,
            f.tree.origins,
            'unsupported-capability',
            'Matching ' +
              p.definition.id +
              ' differs after native default interpretation and needs its specific transformation.',
          );
      }
    for (const source of origins)
      for (const [field, values] of Object.entries(source.element.properties)) {
        spend(key(source.identity));
        const p = catalog.property(type, field);
        if (typeSelection && field === 'type') continue;
        if (subsettingFrames.includes(f) && field === 'subsettedProperty') continue;
        if (
          field === 'packageMerge' ||
          (matched && is(f.tree.origins[0]!, 'Parameter') && field === 'name' && source !== primary)
        )
          continue;
        if (
          !normalizing &&
          f === top &&
          !p.composite &&
          p.opposites.some((id) => catalog.propertyById(id).composite)
        )
          continue;
        if (
          matched &&
          (is(f.tree.origins[0]!, 'Property') || is(f.tree.origins[0]!, 'Parameter')) &&
          (field === 'lowerValue' || field === 'upperValue')
        )
          continue;
        // The resulting package keeps receiving package declarations; its content
        // references still combine through contextual correspondence.
        if (
          is(f.tree.origins[0]!, 'Package') &&
          source !== primary &&
          !p.composite &&
          field !== 'elementImport' &&
          field !== 'packageImport'
        )
          continue;
        const next = values
            .filter(
              (a) =>
                !(p.composite && isRef(a) && is(resolve(a, source.identity.resource), 'PackageMerge')),
            )
            .map((a) => rewrite(a, source, f))
            .filter((a) => {
              if (!isRef(a)) return true;
              const target = copyFrames.get(key({ resource: a.resource ?? f.resource, ref: a.ref }));
              if (!target) return true;
              if (p.composite) return target.parent === f;
              if (p.opposites.some((id) => catalog.propertyById(id).composite))
                return f.parent === target;
              return true;
            }),
          prior = properties[field];
        if (!prior) {
          properties[field] = next;
          continue;
        }
        const union = [...prior];
        for (const atom of next)
          if (!p.unique || !union.some((a) => JSON.stringify(a) === JSON.stringify(atom)))
            union.push(atom);
        if (p.upper === 1 && union.length > 1) {
          if (
            [
              'visibility',
              'isAbstract',
              'isFinalSpecialization',
              'isLeaf',
              'isDerived',
              'isReadOnly',
              'isOrdered',
              'isUnique',
              'isStatic',
            ].includes(field)
          )
            continue;
          if (
            (field === 'name' &&
              (is(f.tree.origins[0]!, 'Package') || is(f.tree.origins[0]!, 'Parameter'))) ||
            (field === 'isQuery' && is(f.tree.origins[0]!, 'Operation')) ||
            (field === 'aggregation' && associationEnd(f.tree.origins[0]!))
          )
            continue;
          throw issue(
            field === 'type'
              ? 'package-merge-type-conformance-unavailable'
              : 'package-merge-stored-value-combination-unavailable',
            key(source.identity),
            f.tree.origins,
            'unsupported-capability',
            'The selected single-valued ' +
              p.definition.id +
              ' needs a further native combination interpretation.',
          );
        }
        properties[field] = union;
      }
    if (typeSelection) {
      const target = identityFromKey(typeSelection.selected);
      properties.type = [relative(target, f.resource)];
    }
    if (subsettingFrames.includes(f)) {
      const targets = new Map<string, UmlModelReference>();
      for (const source of origins)
        for (const target of sourceRefs(key(source.identity), 'subsettedProperty')) {
          spend(target);
          if (scalar(nodes.get(target)!, 'isDerivedUnion') !== true) continue;
          const next = rewrite(identityFromKey(target), source, f) as UmlModelReference;
          targets.set(key({ resource: next.resource ?? f.resource, ref: next.ref }), next);
        }
      properties.subsettedProperty = [...targets.values()];
    }
    if (
      matched &&
      is(f.tree.origins[0]!, 'Package') &&
      origins.every((n) => scalar(n, 'name') === scalar(primary, 'name'))
    )
      properties.visibility = [
        origins.every((n) => scalar(n, 'visibility') === 'private') ? 'private' : 'public',
      ];
    let mergedMultiplicity:
      { lower: string; upper: string; isUnique: boolean; isOrdered: boolean } | undefined;
    if (matched && (classifierMerge(f.tree.origins[0]!) || is(f.tree.origins[0]!, 'Property'))) {
      let traits = access.matchedCharacteristics(primary.identity, primary.identity).characteristics;
      for (const origin of origins.slice(1)) {
        // The native pair adapter attaches exact source origins to incompatibilities.
        access.matchedCharacteristics(primary.identity, origin.identity);
        traits = mergePackageCharacteristics(
          doc.umlVersion as '2.5' | '2.5.1',
          is(f.tree.origins[0]!, 'Property') ? 'property' : 'classifier',
          traits,
          access.matchedCharacteristics(origin.identity, origin.identity).characteristics,
          () => spend(key(origin.identity)),
        );
      }
      for (const [field, value] of Object.entries(traits))
        if (field !== 'lower' && field !== 'upper' && value !== null)
          properties[field] = [value as string | boolean];
      if (is(f.tree.origins[0]!, 'Property')) mergedMultiplicity = traits as typeof mergedMultiplicity;
    }
    if (matched && is(f.tree.origins[0]!, 'Parameter')) {
      const input = (n: Source): PackageMergeMultiplicityTraits => {
        const { lower, upper, isUnique, isOrdered } = multiplicity.multiplicity(n.identity);
        return { lower, upper, isUnique, isOrdered };
      };
      let m = input(primary);
      for (const source of origins.slice(1))
        try {
          m = mergePackageMultiplicityTraits(m, input(source), () => spend(key(source.identity)));
        } catch (error) {
          if (!(error instanceof SemanticDataError)) throw error;
          throw new SemanticDataError(
            error.diagnostics.map((d) => ({
              ...d,
              path: primary.path,
              resourceUri: primary.identity.resource,
              elementId: primary.identity.ref,
              relatedElements: origins.map((n) => n.identity),
            })),
          );
        }
      mergedMultiplicity = m;
      properties.isOrdered = [m.isOrdered];
      properties.isUnique = [m.isUnique];
    }
    if (matched) {
      if (catalog.isSubtypeOf(type, 'NamedElement') && !is(f.tree.origins[0]!, 'Package'))
        properties.visibility = [
          origins.every((n) => scalar(n, 'visibility') === 'private') ? 'private' : 'public',
        ];
      if (catalog.isSubtypeOf(type, 'RedefinableElement'))
        properties.isLeaf = [origins.every((n) => scalar(n, 'isLeaf') === true)];
      if (catalog.properties(type).some((p) => p.name === 'isDerived'))
        properties.isDerived = [origins.some((n) => scalar(n, 'isDerived') === true)];
    }
    if (mergedMultiplicity)
      for (const field of ['lowerValue', 'upperValue'] as const) {
        const value = mergedMultiplicity[field === 'lowerValue' ? 'lower' : 'upper'],
          meta = field === 'lowerValue' ? 'LiteralInteger' : 'LiteralUnlimitedNatural',
          receiving = f.receiving ? nodes.get(f.receiving) : undefined,
          old = receiving ? sourceRefs(key(receiving.identity), field)[0] : undefined,
          bound = old ? nodes.get(old) : undefined;
        if (bound && bound.element.metaclass !== meta)
          throw issue(
            'package-merge-normalization-bound-kind-unavailable',
            old!,
            [],
            'unsupported-capability',
            'The existing receiving bound needs its own value transformation to preserve its identity.',
          );
        const boundResource = bound?.identity.resource ?? f.resource,
          id =
            bound?.identity.ref ??
            (normalizing ? allocate(f.id + '_' + field, boundResource) : f.id + '_' + field);
        if (bound) copies.push({ source: bound.identity, copy: { resource: boundResource, ref: id } });
        properties[field] = [relative({ resource: boundResource, ref: id }, f.resource)];
        emit(boundResource, {
          id,
          metaclass: meta,
          properties: {
            ...bound?.element.properties,
            value: [value === '*' ? { unlimited: '*' } : { integer: value }],
          },
        });
        synthesized.push({
          copy: { resource: boundResource, ref: id },
          owner: identity(f),
          property: field,
        });
      }
    if (matched && is(f.tree.origins[0]!, 'Enumeration')) {
      const sequences = origins.map((n) =>
        (n.element.properties.ownedLiteral ?? []).map((a) => rewrite(a, n, f)),
      );
      properties.ownedLiteral = [
        ...mergePackageOrderedSequence(
          sequences,
          JSON.stringify,
          () => spend(f.tree.origins[0]!),
          () =>
            issue(
              'package-merge-enumeration-order-conflict',
              f.tree.origins[0]!,
              f.tree.origins,
              'invalid-model',
            ),
        ),
      ];
    }
    // Materialize inferred ownership using the actual effective composite role.
    for (let i = 0; i < f.children.length; i++) {
      const role = f.tree.children[i]!.role,
        child = f.children[i]!,
        p = catalog.property(type, role),
        prior = properties[role] ?? [];
      if (
        !prior.some(
          (a) => isRef(a) && a.ref === child.id && (a.resource ?? f.resource) === child.resource,
        )
      )
        properties[role] = [...prior, relative(identity(child), f.resource)];
      if (p.upper === 1 && properties[role]!.length > 1)
        throw issue(
          'package-merge-result-composite-cardinality',
          f.tree.origins[0]!,
          [],
          'invalid-model',
        );
    }
    if (redefinitionFrames.includes(f)) {
      let roles = roleCache.get(type);
      if (!roles) {
        roles = nativeRedefinitionRoles(catalog, type, () => spend(f.tree.origins[0]!));
        roleCache.set(type, roles);
      }
      for (const role of roles) {
        if (role.derived && !origins.some((n) => n.element.properties[role.name] !== undefined)) continue;
        const values: UmlModelAtom[] = [];
        for (const source of origins)
          for (const target of sourceRefs(key(source.identity), role.name)) {
            const next = rewrite(identityFromKey(target), source, f);
            if (!values.some((a) => JSON.stringify(a) === JSON.stringify(next))) values.push(next);
          }
        if (values.length || properties[role.name] !== undefined) properties[role.name] = values;
      }
    }
    emit(f.resource, { id: f.id, metaclass: type, properties });
  }
  for (const [i, c] of choices.entries())
    if (!usedChoices.has(i))
      throw issue('unused-package-merge-type-choice', c.element, [], 'invalid-model');
  const removed = new Set(removedDirectives.map(key)),
    normalizedResources: UmlModelResource[] = [];
  // Existing records remain in their resource and order;merged-only records append.
  // Unchanged descendants of reused bound literals retain their physical identities.
  const resources = normalizing
    ? doc.resources.map((source) => {
        const replacements = new Map((output.get(source.uri) ?? []).map((e) => [e.id, e]));
        if (!replacements.size && !removedDirectives.some((id) => id.resource === source.uri))
          return source;
        const elements = [
          ...source.elements.flatMap((e) => {
            if (removed.has(key({ resource: source.uri, ref: e.id }))) return [];
            const replacement = replacements.get(e.id);
            replacements.delete(e.id);
            return [replacement ?? e];
          }),
          ...replacements.values(),
        ];
        const result = { uri: source.uri, elements };
        normalizedResources.push(result);
        return result;
      })
    : [...doc.resources, { uri, elements: output.get(uri) ?? [] }];
  const resource = resources.find((r) => r.uri === uri)!,
    document = parseUmlModelJson({ ...doc, resources });
  new NativeStoredPropertyIndex(document).assertStoredProperties();
  new NativeOwnershipIndex(document);
  const resultDiagnostic = (family: string, d: SemanticDiagnostic): SemanticDiagnostic => {
    const resultId =
        d.resourceUri && d.elementId ? { resource: d.resourceUri, ref: d.elementId } : undefined,
      f = resultId ? copyFrames.get(key(resultId)) : undefined,
      source = f
        ? nodes.get(f.tree.origins[0]!)!
        : ((resultId ? nodes.get(key(resultId)) : undefined) ?? sourceRoot),
      related = [
        ...(d.relatedElements ?? []),
        ...(f?.tree.origins.map((id) => nodes.get(id)!.identity) ?? []),
        ...(resultId ? [resultId] : []),
      ];
    return {
      ...d,
      path: source.path,
      resourceUri: source.identity.resource,
      elementId: source.identity.ref,
      relatedElements: [...new Map(related.map((id) => [key(id), id])).values()],
      message: 'PackageMerge resulting ' + family + ' check: ' + d.message,
    };
  };
  // The transform can change Type and ownership around a reused link.
  // Record the selected source and result checks against their actual identities.
  let redefinitionResolutions: NativePackageMergeRedefinitionResolution[] | undefined;
  if (sourceStage) {
    const resultStage = inspectMergeRedefinitions(document, redefinitionFrames.map(identity), {
      maxSteps: access.maxSteps,
      consumeWork: (id) =>
        spend(copyFrames.get(key(id))?.tree.origins[0] ?? (nodes.has(key(id)) ? key(id) : rootKey)),
      diagnostic: (d) => resultDiagnostic('redefinition', d),
    });
    redefinitionResolutions = redefinitionFrames.map((f) => {
      const origins = f.tree.origins.map((id) => nodes.get(id)!.identity),
        sourceChecks = sourceStage.decisions.filter((d) => f.tree.origins.includes(key(d.redefining))),
        resultChecks = resultStage.decisions.filter((d) => key(d.redefining) === key(identity(f)));
      return {
        element: identity(f),
        origins,
        sourceTargets: origins.map((element) => ({
          element,
          targets: sourceChecks.filter((d) => key(d.redefining) === key(element)).map((d) => d.redefined),
        })),
        resultTargets: resultChecks.map((d) => d.redefined),
        sourceChecks,
        resultChecks,
        scope: 'matched-elements-native-invariants',
        fullRedefinitionSemantics: false,
        constraintCompatibilityChecked: false,
      };
    });
  }
  let subsettingResolutions: NativePackageMergeSubsettingResolution[] | undefined;
  if (sourceSubsettings) {
    const resultStage = inspectMergeSubsettings(document, subsettingFrames.map(identity), {
      maxSteps: access.maxSteps,
      consumeWork: (id) =>
        spend(copyFrames.get(key(id))?.tree.origins[0] ?? (nodes.has(key(id)) ? key(id) : rootKey)),
      diagnostic: (d) => resultDiagnostic('subsetting', d),
    });
    subsettingResolutions = subsettingFrames.map((f) => {
      const origins = f.tree.origins.map((id) => nodes.get(id)!.identity),
        sourceChecks = sourceSubsettings.decisions.filter((d) =>
          f.tree.origins.includes(key(d.property)),
        ),
        resultChecks = resultStage.decisions.filter((d) => key(d.property) === key(identity(f)));
      return {
        element: identity(f),
        origins,
        sourceTargets: origins.map((element) => {
          const targets = sourceChecks
            .filter((d) => key(d.property) === key(element))
            .map((d) => d.target);
          return {
            element,
            targets,
            derivedUnionTargets: targets.filter(
              (t) => scalar(nodes.get(key(t))!, 'isDerivedUnion') === true,
            ),
          };
        }),
        resultTargets: resultChecks.map((d) => d.target),
        sourceChecks,
        resultChecks,
        transformation: '12.2.3.6/T5',
        scope: 'matched-properties-static-subsetting',
        fullDerivedUnionSemantics: false,
        constraintCompatibilityChecked: false,
      };
    });
  }
  const proofFields = {
    ...(redefinitionResolutions
      ? { redefinitionResolutions, matchedRedefinitionInvariantsChecked: true as const }
      : {}),
    ...(subsettingResolutions
      ? { subsettingResolutions, matchedSubsettingInvariantsChecked: true as const }
      : {}),
  };
  const common = {
    ...proofFields,
    version: 1 as const,
    umlVersion: doc.umlVersion,
    receiving: sourceRoot.identity,
    root: identity(top),
    resource,
    document,
    copies,
    synthesized,
    typeResolutions,
    matchedTypeConformanceChecked: true as const,
    canonicalModel: true as const,
    fullPackageMergeSemantics: false as const,
    fullModelValidation: false as const,
  };
  if (normalizing)
    return immutableData({
      ...common,
      format: 'inkstick.uml-package-merge-normalization',
      status: 'normalized-structural-merge',
      sourceDocument: doc,
      sourceResourcesRetained: false,
      sourceSnapshotRetained: true,
      receivingIdentitiesPreserved: true,
      normalizedResources,
      removedDirectives,
    });
  return immutableData({
    ...proofFields,
    format: 'inkstick.uml-package-merge-expansion',
    version: 1,
    umlVersion: doc.umlVersion,
    status: 'constructed-structural-merge',
    receiving: sourceRoot.identity,
    root: identity(top),
    resource,
    document,
    copies,
    synthesized,
    typeResolutions,
    matchedTypeConformanceChecked: true,
    canonicalModel: true,
    sourceResourcesRetained: true,
    fullPackageMergeSemantics: false,
    fullModelValidation: false,
  });
}
