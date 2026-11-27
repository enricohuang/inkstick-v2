import { nativeWorkConsumer } from './native-work.js';
import { getUmlMetamodelCatalog, type UmlMetamodelCatalog } from './catalog.js';
import { immutableData } from './immutable.js';
import { NativeReferenceRelations } from './relations.js';
import {
  SemanticDataError,
  SemanticReferenceIndex,
  type UmlModelDocument,
  type UmlModelElement,
  type UmlModelReference,
} from './resources.js';
import type { UmlModelIdentity } from './ownership.js';

interface Node {
  readonly identity: UmlModelIdentity;
  readonly element: UmlModelElement;
  readonly path: string;
}
const key = (id: UmlModelIdentity) => JSON.stringify([id.resource, id.ref]);

/** UML 2.5.1 §18.2.5.5 defines allIncludedUseCases over Include::addition. */
export class NativeUseCaseIndex {
  readonly relations: NativeReferenceRelations;
  readonly document: UmlModelDocument;
  readonly maxSteps: number;
  readonly capabilities = immutableData({
    allIncludedUseCases: true,
    loadedSnapshot: true,
    fullUseCaseSemantics: false,
    fullModelValidation: false,
  } as const);
  #consumeWork?: () => void;
  #catalog: UmlMetamodelCatalog;
  #references: SemanticReferenceIndex;
  #nodes = new Map<string, Node>();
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
          code: 'invalid-usecase-work-budget',
          path: '/options/maxSteps',
          message: 'UseCase analysis needs a positive safe-integer work budget.',
          hint: 'Supply a finite positive maxSteps.',
        },
      ]);
    this.relations =
      input instanceof NativeReferenceRelations
        ? input
        : new NativeReferenceRelations(input, { consumeWork: this.#consumeWork });
    this.document = this.relations.document;
    if (!['2.5', '2.5.1'].includes(this.document.umlVersion))
      throw new SemanticDataError([
        {
          severity: 'error',
          category: 'unsupported-capability',
          code: 'native-usecase-profile-unavailable',
          path: '/umlVersion',
          message: 'Native UseCase query bindings require the pinned UML2.5or2.5.1 profile.',
          hint: 'Keep other native versions required and unverified.',
        },
      ]);
    this.#catalog = getUmlMetamodelCatalog(this.document.umlVersion);
    this.#references = new SemanticReferenceIndex(this.document);
    for (const [ri, r] of this.document.resources.entries())
      for (const [ei, e] of r.elements.entries()) {
        this.#consumeWork?.();
        const identity = immutableData({ resource: r.uri, ref: e.id });
        this.#nodes.set(key(identity), {
          identity,
          element: e,
          path: '/resources/' + ri + '/elements/' + ei,
        });
      }
    Object.freeze(this);
  }
  #node(reference: UmlModelReference, from?: string): Node {
    this.#consumeWork?.();
    const target = this.#references.resolve(reference, from);
    if (!target.ok) throw new SemanticDataError([target.diagnostic]);
    return this.#nodes.get(key(target.target))!;
  }
  allIncludedUseCases(
    reference: UmlModelReference,
    fromResourceUri?: string,
    consumeWork?: () => void,
  ): readonly UmlModelIdentity[] {
    const source = this.#node(reference, fromResourceUri);
    let steps = 0;
    const spend = (node: Node) => {
      this.#consumeWork?.();
      consumeWork?.();
      if (++steps > this.maxSteps)
        throw new SemanticDataError([
          {
            severity: 'error',
            category: 'inconclusive',
            code: 'usecase-work-budget-exhausted',
            path: node.path,
            resourceUri: node.identity.resource,
            elementId: node.identity.ref,
            message: 'Include reachability exceeded its ' + this.maxSteps + '-step budget.',
            hint: 'Increase the explicit work budget;no partial query result was returned.',
          },
        ]);
    };
    spend(source);
    if (!this.#catalog.isSubtypeOf(source.element.metaclass, 'UseCase'))
      throw new SemanticDataError([
        {
          severity: 'error',
          category: 'invalid-model',
          code: 'not-a-native-usecase',
          path: source.path + '/metaclass',
          resourceUri: source.identity.resource,
          elementId: source.identity.ref,
          message: 'allIncludedUseCases requires a native UseCase.',
          hint: 'Classifier inheritance and labels do not establish the UseCase metaclass.',
        },
      ]);
    // Track visited sources separately from reached targets. A path back to
    // the receiver belongs to the closure and fails cannot_include_self (§18.2.5.6).
    const queue = [source],
      seen = new Set<string>(),
      result = new Map<string, UmlModelIdentity>();
    for (let at = 0; at < queue.length; at++) {
      const current = queue[at]!;
      spend(current);
      const id = key(current.identity);
      if (seen.has(id)) continue;
      seen.add(id);
      for (const ref of this.relations.referencePropertySet(current.identity, 'UseCase-include')) {
        const inclusion = this.#node(ref);
        spend(inclusion);
        const additions = this.relations.referencePropertySet(inclusion.identity, 'Include-addition');
        if (additions.length !== 1)
          throw new SemanticDataError([
            {
              severity: 'error',
              category: 'invalid-model',
              code: 'include-addition-cardinality',
              path: inclusion.path + '/properties/addition',
              resourceUri: inclusion.identity.resource,
              elementId: inclusion.identity.ref,
              message: 'A native Include needs exactly one addition.',
              hint: 'Supply the actual included UseCase reference.',
            },
          ]);
        const addition = this.#node(additions[0]!);
        spend(addition);
        const target = key(addition.identity);
        if (!result.has(target)) {
          result.set(target, addition.identity);
          queue.push(addition);
        }
      }
    }
    return immutableData([...result.values()]);
  }
}
