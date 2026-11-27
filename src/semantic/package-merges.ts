import { nativeWorkConsumer } from './native-work.js';
import { getUmlMetamodelCatalog, type UmlMetamodelCatalog } from './catalog.js';
import { nativeDefault } from './defaults.js';
import { immutableData } from './immutable.js';
import { NativeOwnershipIndex, type UmlModelIdentity } from './ownership.js';
import { NativeReferenceRelations } from './relations.js';
import { NativeMultiplicityIndex } from './multiplicity.js';
import {
  nativePackageMergeGraph,
  assertNativePackageMergeTopology,
  packageIdentityKey as key,
} from './package-merge-native-graph.js';
import { packageMergeOrder } from './package-merge-graph.js';
import {
  mergePackageCharacteristics, type PackageMergeTraits,
  type NativePackageMergeExpansionOptions, type NativePackageMergeNormalizationOptions,
} from './package-merge-traits.js';
import {
  expandNativePackageMerge, normalizeNativePackageMerge,
  type NativePackageMergeExpansion, type NativePackageMergeNormalization,
} from './package-merge-expansion.js';
import {
  SemanticDataError,
  SemanticReferenceIndex,
  type UmlModelDocument,
  type UmlModelReference,
  type UmlModelElement,
} from './resources.js';
export interface NativePackageMergeTraitProjection {
  readonly format: 'inkstick.uml-package-merge-traits';
  readonly version: 1;
  readonly umlVersion: '2.5' | '2.5.1';
  readonly status: 'projected-characteristics';
  readonly receiving: UmlModelIdentity;
  readonly merged: UmlModelIdentity;
  readonly metaclass: string;
  readonly name: string;
  readonly receivingTraits: PackageMergeTraits;
  readonly mergedTraits: PackageMergeTraits;
  readonly characteristics: PackageMergeTraits;
  readonly canonicalModel: false;
  readonly typeConformanceChecked: false;
  readonly constraintCompatibilityChecked: false;
  readonly redefinitionCompatibilityChecked: false;
  readonly fullPackageMergeSemantics: false;
  readonly fullModelValidation: false;
}
interface Node {
  identity: UmlModelIdentity;
  e: UmlModelElement;
  path: string;
}
/**
 * Resolve each matched pair's exact versioned characteristic defaults
 * and retain both origins. UML 2.5.1 §12.2.3.3 gives a same-record
 * match its existing characteristics under the exact-copy rule.
 */
export class NativePackageMergeIndex {
  readonly document: UmlModelDocument;
  readonly relations: NativeReferenceRelations;
  readonly ownership: NativeOwnershipIndex;
  readonly maxSteps: number;
  readonly capabilities = immutableData({
    topologyConstraints: true,
    matchedScalarCharacteristics: true,
    completeMatchSelection: false,
    contextualDeepCopy: true,
    structuralPackageExpansion: true,
    matchedRedefinitionInvariants: true,
    matchedSubsettingInvariants: true,
    propertySubsettingTransformation: true,
    identityPreservingNormalization: true,
    fullPackageMergeSemantics: false,
    fullModelValidation: false,
  } as const);
  #consumeWork?: () => void;
  #catalog: UmlMetamodelCatalog;
  #references: SemanticReferenceIndex;
  #nodes = new Map<string, Node>();
  #multiplicity: NativeMultiplicityIndex;
  constructor(
    input: UmlModelDocument | NativeReferenceRelations,
    options: { readonly maxSteps?: number; readonly consumeWork?: () => void } = {},
  ) {
    this.#consumeWork = nativeWorkConsumer(options.consumeWork);
    this.maxSteps = options.maxSteps ?? 100000;
    if (!Number.isSafeInteger(this.maxSteps) || this.maxSteps < 1)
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
    this.relations =
      input instanceof NativeReferenceRelations
        ? input
        : new NativeReferenceRelations(input, { consumeWork: this.#consumeWork });
    this.document = this.relations.document;
    this.ownership = new NativeOwnershipIndex(this.document, { consumeWork: this.#consumeWork });
    assertNativePackageMergeTopology(this.document, (id) => this.ownership.ownerOf(id), this.maxSteps, {
      consumeWork: this.#consumeWork,
    });
    this.#catalog = getUmlMetamodelCatalog(this.document.umlVersion);
    this.#references = new SemanticReferenceIndex(this.document);
    this.#multiplicity = new NativeMultiplicityIndex(this.document, { consumeWork: this.#consumeWork });
    for (const [ri, r] of this.document.resources.entries())
      for (const [ei, e] of r.elements.entries()) {
        this.#consumeWork?.();
        const identity = immutableData({ resource: r.uri, ref: e.id });
        this.#nodes.set(key(identity), { identity, e, path: '/resources/' + ri + '/elements/' + ei });
      }
    Object.freeze(this);
  }
  #node(reference: UmlModelReference, from?: string): Node {
    this.#consumeWork?.();
    const r = this.#references.resolve(reference, from);
    if (!r.ok) throw new SemanticDataError([r.diagnostic]);
    return this.#nodes.get(key(r.target))!;
  }
  expand(
    reference: UmlModelReference,
    options: NativePackageMergeExpansionOptions = {},
  ): NativePackageMergeExpansion {
    return expandNativePackageMerge(this, reference, options);
  }
  normalize(
    reference: UmlModelReference,
    options: NativePackageMergeNormalizationOptions = {},
  ): NativePackageMergeNormalization {
    return normalizeNativePackageMerge(this, reference, options);
  }
  dependencyOrder(reference: UmlModelReference, from?: string): readonly UmlModelIdentity[] {
    const root = this.#node(reference, from);
    if (!this.#catalog.isSubtypeOf(root.e.metaclass, 'Package'))
      throw new SemanticDataError([
        {
          severity: 'error',
          category: 'invalid-model',
          code: 'package-merge-package-required',
          path: root.path,
          resourceUri: root.identity.resource,
          elementId: root.identity.ref,
          message: 'Merge dependency order requires a native Package.',
          hint: 'Use its actual model reference.',
        },
      ]);
    const adapter = nativePackageMergeGraph(
        this.document,
        (id) => this.ownership.ownerOf(id),
        this.maxSteps,
        { consumeWork: this.#consumeWork },
      ),
      order = packageMergeOrder(adapter.graph),
      seen = new Set<string>(),
      queue = [key(root.identity)];
    for (let at = 0; at < queue.length; at++) {
      const id = queue[at]!;
      adapter.graph.spend(id);
      if (seen.has(id)) continue;
      seen.add(id);
      queue.push(...adapter.graph.merges(id).map((e) => e.target));
    }
    return immutableData(order.filter((id) => seen.has(id)).map(adapter.identity));
  }
  matchedCharacteristics(
    receiving: UmlModelReference,
    merged: UmlModelReference,
    from?: string,
  ): NativePackageMergeTraitProjection {
    const a = this.#node(receiving, from),
      b = this.#node(merged, from);
    let steps = 0;
    const spend = () => {
      this.#consumeWork?.();
      if (++steps > this.maxSteps)
        throw new SemanticDataError([
          {
            severity: 'error',
            category: 'inconclusive',
            code: 'package-merge-work-budget-exhausted',
            path: a.path,
            resourceUri: a.identity.resource,
            elementId: a.identity.ref,
            message:
              'Characteristic analysis exceeded its work budget;no partial projection was returned.',
            hint: 'Increase the explicit maxSteps.',
          },
        ]);
    };
    const scalar = (n: Node, name: string) => {
      spend();
      const values = n.e.properties[name];
      return values === undefined
        ? nativeDefault(this.#catalog.property(n.e.metaclass, name), this.#catalog)
        : values[0];
    };
    if (a.e.metaclass !== b.e.metaclass)
      throw new SemanticDataError([
        {
          severity: 'error',
          category: 'invalid-model',
          code: 'package-merge-pair-not-matching',
          path: a.path,
          resourceUri: a.identity.resource,
          elementId: a.identity.ref,
          relatedElements: [b.identity],
          message: 'The selected characteristic pair has different metatypes.',
          hint: 'Use an actual same-metatype candidate pair;no name lookup or metatype coercion is attempted.',
        },
      ]);
    const kind = this.#catalog.isSubtypeOf(a.e.metaclass, 'Property')
      ? 'property'
      : ['Class', 'DataType', 'Association'].some((type) =>
            this.#catalog.isSubtypeOf(a.e.metaclass, type),
          )
        ? 'classifier'
        : undefined;
    if (!kind)
      throw new SemanticDataError([
        {
          severity: 'error',
          category: 'unsupported-capability',
          code: 'package-merge-trait-kind-unavailable',
          path: a.path,
          resourceUri: a.identity.resource,
          elementId: a.identity.ref,
          message: 'This metatype requires its full specific merge/copy interpretation.',
          hint: 'Retain the source;no generic classifier fallback is applied.',
        },
      ]);
    const name = scalar(a, 'name'),
      otherName = scalar(b, 'name');
    if (
      typeof name !== 'string' ||
      name.length === 0 ||
      name !== otherName ||
      a.e.metaclass !== b.e.metaclass
    )
      throw new SemanticDataError([
        {
          severity: 'error',
          category: 'invalid-model',
          code: 'package-merge-pair-not-matching',
          path: a.path,
          resourceUri: a.identity.resource,
          elementId: a.identity.ref,
          relatedElements: [b.identity],
          message: 'This selected projection needs the same nonempty name and exact metatype.',
          hint: 'Use an actual candidate pair;complete namespace/signature matching remains required.',
        },
      ]);
    const input = (n: Node): PackageMergeTraits => {
      const visibility = scalar(n, 'visibility');
      const out: Record<string, unknown> = { visibility: visibility ?? null };
      const bool = (name: string) => {
        const value = scalar(n, name);
        if (typeof value !== 'boolean')
          throw new SemanticDataError([
            {
              severity: 'error',
              category: 'unsupported-capability',
              code: 'package-merge-boolean-default-unavailable',
              path: n.path + '/properties/' + name,
              resourceUri: n.identity.resource,
              elementId: n.identity.ref,
              message: 'The exact native Boolean/default is unavailable.',
              hint: 'Keep this native interpretation open;no false default is guessed.',
            },
          ]);
        return value;
      };
      if (kind === 'classifier') {
        out.isAbstract = bool('isAbstract');
        out.isFinalSpecialization = bool('isFinalSpecialization');
      } else {
        for (const field of ['isDerived', 'isStatic', 'isReadOnly']) out[field] = bool(field);
        spend();
        const m = this.#multiplicity.multiplicity(n.identity);
        Object.assign(out, {
          isUnique: m.isUnique,
          isOrdered: m.isOrdered,
          lower: m.lower,
          upper: m.upper,
        });
      }
      out.isLeaf = bool('isLeaf');
      return out as unknown as PackageMergeTraits;
    };
    try {
      const receivingTraits = input(a),
        mergedTraits = input(b),
        characteristics =
          key(a.identity) === key(b.identity)
            ? receivingTraits
            : mergePackageCharacteristics(
                this.document.umlVersion as '2.5' | '2.5.1',
                kind,
                receivingTraits,
                mergedTraits,
                spend,
              );
      return immutableData({
        format: 'inkstick.uml-package-merge-traits',
        version: 1,
        umlVersion: this.document.umlVersion as '2.5' | '2.5.1',
        status: 'projected-characteristics',
        receiving: a.identity,
        merged: b.identity,
        metaclass: a.e.metaclass,
        name,
        receivingTraits,
        mergedTraits,
        characteristics,
        canonicalModel: false,
        typeConformanceChecked: false,
        constraintCompatibilityChecked: false,
        redefinitionCompatibilityChecked: false,
        fullPackageMergeSemantics: false,
        fullModelValidation: false,
      });
    } catch (error) {
      if (!(error instanceof SemanticDataError)) throw error;
      throw new SemanticDataError(
        error.diagnostics.map((d) => ({
          ...d,
          ...(d.resourceUri
            ? {}
            : {
                resourceUri: a.identity.resource,
                elementId: a.identity.ref,
                path:
                  a.path +
                  (d.path.startsWith('/packageMergeTraits')
                    ? d.path.replace('/packageMergeTraits', '/properties')
                    : ''),
              }),
          relatedElements: [...(d.relatedElements ?? []), a.identity, b.identity],
        })),
      );
    }
  }
}
