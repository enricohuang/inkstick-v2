import { nativeIndexWorkConsumer } from './native-work.js';
import {
  nativeContainingStateMachine,
  nativeStateRedefinitionContext,
  nativeBehavioralContext,
  nativeBehavioralConsistency,
  type BehavioralRedefinitionGraph,
  type BehavioralRedefinitionEdition,
} from './behavioral-redefinition-queries.js';
import { redefinitionContextValid } from './redefinition-context.js';
import { nativeKindRedefinitionConsistency, nativeContainingActivity } from './redefinition-kind-queries.js';
import { propertyRedefinitionConsistent } from './property-redefinition-traits.js';
import { getUmlMetamodelCatalog, type UmlMetamodelCatalog, type MetamodelDefinition } from './catalog.js';
import { nativeDefault } from './defaults.js';
import { immutableData } from './immutable.js';
import { NativeReferenceRelations } from './relations.js';
import { NativeStoredPropertyIndex } from './properties.js';
import { NativeClassifierIndex } from './classifiers.js';
import { NativeMultiplicityIndex } from './multiplicity.js';
import { NativeOperationIndex } from './operations.js';
import {
  parseUmlModelJson,
  SemanticDataError,
  SemanticReferenceIndex,
  type SemanticDiagnostic,
  type UmlModelDocument,
  type UmlModelReference,
  type UmlModelElement,
  type UmlModelAtom,
} from './resources.js';
import type { UmlModelIdentity } from './ownership.js';
interface Node {
  identity: UmlModelIdentity;
  element: UmlModelElement;
  path: string;
}
type Work = (node: Node) => void;
const key = (id: UmlModelIdentity) => JSON.stringify([id.resource, id.ref]);
export interface NativeRedefinitionDecision {
  readonly redefining: UmlModelIdentity;
  readonly redefined: UmlModelIdentity;
  readonly nonLeaf: boolean;
  readonly contextValid?: boolean;
  readonly consistent?: boolean;
  readonly consistencyQuery?: string;
  readonly consistencyOwner?: string;
  readonly consistencySourcePath?: string;
}
export interface NativeRedefinitionReport {
  readonly status: 'pass-facet' | 'invalid' | 'inconclusive';
  readonly elements: number;
  readonly checkedRedefinitions: number;
  readonly decisions: readonly NativeRedefinitionDecision[];
  readonly diagnostics: readonly SemanticDiagnostic[];
  readonly rules: readonly string[];
  readonly fullRedefinitionSemantics: false;
  readonly fullModelValidation: false;
}
/** Native dispatch and redefinition constraints from UML 2.5.1 §9.9.18. */
export class NativeRedefinitionIndex {
  readonly document: UmlModelDocument;
  readonly relations: NativeReferenceRelations;
  readonly maxSteps: number;
  readonly capabilities = immutableData({
    baseContextValidity: true,
    baseConsistency: true,
    propertyConsistency: true,
    operationConsistency: true,
    redefinitionInvariants: true,
    selectedElementInspection: true,
    sharedWorkBudget: true,
    selectedBehavioralQueries: true,
    behavioralOverrides: false,
    fullRedefinitionSemantics: false,
    fullModelValidation: false,
  } as const);
  #consumeIndexWork?: () => void;
  #catalog: UmlMetamodelCatalog;
  #references: SemanticReferenceIndex;
  #nodes = new Map<string, Node>();
  #queries: readonly MetamodelDefinition[];
  #dispatchCache = new Map<string, MetamodelDefinition>();
  #multiplicity: NativeMultiplicityIndex;
  #operations: NativeOperationIndex;
  #classifiers?: NativeClassifierIndex;
  #classifierSetupSteps = 0;
  #report?: NativeRedefinitionReport;
  #consumeWork?: (identity: UmlModelIdentity) => void;
  constructor(
    input: UmlModelDocument | NativeReferenceRelations,
    options: {
      readonly maxSteps?: number;
      readonly consumeWork?: (identity: UmlModelIdentity) => void;
      readonly consumeIndexWork?: () => void;
    } = {},
  ) {
    this.#consumeIndexWork = nativeIndexWorkConsumer(options.consumeIndexWork);
    this.maxSteps = options.maxSteps ?? 100000;
    if (!Number.isSafeInteger(this.maxSteps) || this.maxSteps < 1)
      throw new SemanticDataError([
        {
          severity: 'error',
          category: 'malformed-transport',
          code: 'invalid-redefinition-work-budget',
          path: '/options/maxSteps',
          message: 'Redefinition queries need a positive safe-integer work budget.',
          hint: 'Supply a finite positive maxSteps.',
        },
      ]);
    if (options.consumeWork !== undefined && typeof options.consumeWork !== 'function')
      throw new SemanticDataError([
        {
          severity: 'error',
          category: 'malformed-transport',
          code: 'invalid-redefinition-work-consumer',
          path: '/options/consumeWork',
          message: 'consumeWork must be a trusted host callback.',
          hint: 'Use host code for budget accounting;model JSON remains passive.',
        },
      ]);
    this.#consumeWork = options.consumeWork;
    this.document = input instanceof NativeReferenceRelations ? input.document : parseUmlModelJson(input);
    if (!['2.5', '2.5.1'].includes(this.document.umlVersion))
      throw new SemanticDataError([
        {
          severity: 'error',
          category: 'unsupported-capability',
          code: 'native-redefinition-profile-unavailable',
          path: '/umlVersion',
          message: 'Redefinition query bindings require native UML2.5or2.5.1.',
          hint: 'Keep the native edition;no modern fallback or migration is applied.',
        },
      ]);
    this.relations =
      input instanceof NativeReferenceRelations
        ? input
        : new NativeReferenceRelations(this.document, { consumeWork: this.#consumeIndexWork });
    new NativeStoredPropertyIndex(this.document, {
      consumeWork: this.#consumeIndexWork,
    }).assertStoredProperties();
    this.#catalog = getUmlMetamodelCatalog(this.document.umlVersion);
    this.#references = new SemanticReferenceIndex(this.document);
    this.#multiplicity = new NativeMultiplicityIndex(this.document, { consumeWork: this.#consumeIndexWork });
    this.#operations = new NativeOperationIndex(this.relations, {
      maxSteps: this.maxSteps,
      consumeIndexWork: this.#consumeIndexWork,
    });
    this.#queries = this.#catalog
      .definitions(undefined, 'UML')
      .filter(
        (d) =>
          d.kind === 'Operation' &&
          ['isConsistentWith', 'isRedefinitionContextValid'].includes(d.facts?.name ?? ''),
      );
    for (const [ri, r] of this.document.resources.entries())
      for (const [ei, e] of r.elements.entries()) {
        this.#consumeIndexWork?.();
        const identity = immutableData({ resource: r.uri, ref: e.id });
        this.#nodes.set(key(identity), {
          identity,
          element: e,
          path: '/resources/' + ri + '/elements/' + ei,
        });
      }
    Object.freeze(this);
  }
  #issue(
    n: Node,
    code: string,
    message: string,
    category: SemanticDiagnostic['category'] = 'invalid-model',
    related?: Node,
  ): SemanticDiagnostic {
    return {
      severity: 'error',
      category,
      code,
      path: n.path,
      resourceUri: n.identity.resource,
      elementId: n.identity.ref,
      ...(related ? { relatedElements: [related.identity] } : {}),
      message,
      hint:
        category === 'inconclusive'
          ? 'Increase the explicit work limit or supply evaluable native bounds;no validity was inferred.'
          : category === 'unsupported-capability'
            ? 'This exact native override remains required;no base-class or other-version body was substituted.'
            : 'Repair the located native redefinition,context,type or parameter facts;names and captions do not supply them.',
    };
  }
  #node(r: UmlModelReference, from?: string): Node {
    this.#consumeIndexWork?.();
    const result = this.#references.resolve(r, from);
    if (!result.ok) throw new SemanticDataError([result.diagnostic]);
    return this.#nodes.get(key(result.target))!;
  }
  #is(n: Node, type: string): boolean {
    this.#consumeIndexWork?.();
    return this.#catalog.isSubtypeOf(n.element.metaclass, type);
  }
  #typed(r: UmlModelReference, from?: string): Node {
    const n = this.#node(r, from);
    if (!this.#is(n, 'RedefinableElement'))
      throw new SemanticDataError([
        this.#issue(n, 'not-a-redefinable-element', 'A native RedefinableElement is required.'),
      ]);
    return n;
  }
  #work(): Work {
    let steps = 0;
    return (n) => {
      this.#consumeIndexWork?.();
      this.#consumeWork?.(n.identity);
      if (++steps > this.maxSteps)
        throw new SemanticDataError([
          this.#issue(
            n,
            'redefinition-work-budget-exhausted',
            'Native redefinition analysis exceeded its ' + this.maxSteps + '-step budget.',
            'inconclusive',
          ),
        ]);
    };
  }
  #rawRefs(n: Node, field: string, spend: Work): readonly Node[] {
    spend(n);
    return this.relations.referenceSet(n.identity, field).map((r) => {
      spend(n);
      return this.#node(r);
    });
  }
  #refs(n: Node, field: string, spend: Work): readonly Node[] {
    if (
      field === 'redefinitionContext' &&
      (['Region', 'State', 'Transition'].some((type) => this.#is(n, type)) ||
        (this.document.umlVersion === '2.5.1' && this.#is(n, 'Vertex')))
    )
      return nativeStateRedefinitionContext(
        key(n.identity),
        this.document.umlVersion as BehavioralRedefinitionEdition,
        this.#behaviorGraph(spend),
      ).map((id) => this.#nodes.get(id)!);
    return this.#rawRefs(n, field, spend);
  }
  #behaviorGraph(spend: Work): BehavioralRedefinitionGraph {
    return {
      is: (id, type) => this.#is(this.#nodes.get(id)!, type),
      exact: (id, type) => this.#nodes.get(id)!.element.metaclass === type,
      refs: (id, field) => {
        const n = this.#nodes.get(id)!;
        return field === 'general'
          ? this.#rawRefs(n, 'generalization', spend)
              .flatMap((gen) => this.#rawRefs(gen, 'general', spend))
              .map((n) => key(n.identity))
          : this.#rawRefs(n, field, spend).map((n) => key(n.identity));
      },
      scalar: (id, field) => this.#scalar(this.#nodes.get(id)!, field),
      ancestors: (id) => {
        const n = this.#nodes.get(id)!;
        return this.#classifierIndex(n, spend)
          .allParents(n.identity, undefined, () => spend(n))
          .map(key);
      },
      spend: (id) => spend(this.#nodes.get(id)!),
      issue: (code, id, related, unsupported) =>
        new SemanticDataError([
          this.#issue(
            this.#nodes.get(id)!,
            code,
            code === 'behavioral-region-state-feature-unavailable'
              ? 'Native2.5.1Region context navigates state.redefinedState,but the native State feature is redefinedVertex.'
              : code === 'behavioral-transition-source-feature-unavailable'
                ? 'Native2.5.1Transition consistency navigates source.redefinedTransition,but its Vertex receiver has no such feature.'
                : code === 'behavioral-vertex-unbound-source-parameter'
                  ? 'Native2.5.1Vertex consistency uses unbound redefinedElement;its parameter is redefiningElement.'
                  : 'Native behavioral query requires valid semantic receivers,cardinality,casts and acyclic ownership.',
            unsupported ? 'unsupported-capability' : 'invalid-model',
            related[0] ? this.#nodes.get(related[0]) : undefined,
          ),
        ]),
    };
  }
  /** UML 2.5.1 §14.5.13.6 allows a Vertex with no containing StateMachine. */
  containingStateMachine(reference: UmlModelReference, from?: string): UmlModelIdentity | undefined {
    const n = this.#node(reference, from),
      id = nativeContainingStateMachine(key(n.identity), this.#behaviorGraph(this.#work()));
    return id === undefined ? undefined : this.#nodes.get(id)!.identity;
  }
  /** Native nullable ActivityNode query, including Action-qualified delegation. */
  containingActivity(reference: UmlModelReference, from?: string): UmlModelIdentity | undefined {
    const n = this.#node(reference, from),
      id = nativeContainingActivity(key(n.identity), this.#behaviorGraph(this.#work()));
    return id === undefined ? undefined : this.#nodes.get(id)!.identity;
  }
  redefinitionContexts(reference: UmlModelReference, from?: string): readonly UmlModelIdentity[] {
    return immutableData(
      this.#refs(this.#typed(reference, from), 'redefinitionContext', this.#work()).map((n) => n.identity),
    );
  }

  #scalar(n: Node, field: string): UmlModelAtom | undefined {
    this.#consumeIndexWork?.();
    return (
      n.element.properties[field]?.[0] ??
      nativeDefault(this.#catalog.property(n.element.metaclass, field), this.#catalog)
    );
  }
  // UML 2.5.1 §9.9.18.7 dispatches isConsistentWith on the original element.
  // The runtime metaclass selects the closest defined override.
  #dispatch(n: Node, name: string, spend: Work): MetamodelDefinition {
    const k = n.element.metaclass + ':' + name,
      hit = this.#dispatchCache.get(k);
    if (hit) {
      spend(n);
      return hit;
    }
    const candidates = this.#queries.filter((d) => d.facts?.name === name && d.owner && this.#is(n, d.owner)),
      most = candidates.filter(
        (d) =>
          !candidates.some(
            (other) => other.owner !== d.owner && this.#catalog.isSubtypeOf(other.owner!, d.owner!),
          ),
      );
    for (const _ of candidates) spend(n);
    if (most.length !== 1)
      throw new SemanticDataError([
        this.#issue(
          n,
          'redefinition-query-dispatch-unavailable',
          'Native ' + name + ' has no unique most-specific source operation.',
          'unsupported-capability',
        ),
      ]);
    const selected = most[0]!;
    this.#dispatchCache.set(k, selected);
    return selected;
  }
  #classifierIndex(n: Node, spend: Work): NativeClassifierIndex {
    if (!this.#classifiers) {
      let cost = 0;
      this.#classifiers = new NativeClassifierIndex(this.relations, {
        maxSteps: this.maxSteps,
        consumeWork: this.#consumeIndexWork,
        initializeWork: () => {
          spend(n);
          cost++;
        },
      });
      this.#classifierSetupSteps = cost;
    } else for (let i = 0; i < this.#classifierSetupSteps; i++) spend(n);
    return this.#classifiers;
  }
  #context(redefining: Node, redefined: Node, spend: Work): boolean {
    const definition = this.#dispatch(redefining, 'isRedefinitionContextValid', spend),
      query = definition.id;
    const behavioral = nativeBehavioralContext(
      definition.owner ?? '',
      key(redefining.identity),
      key(redefined.identity),
      this.document.umlVersion as BehavioralRedefinitionEdition,
      this.#behaviorGraph(spend),
    );
    if (behavioral !== undefined) return behavioral;
    if (query !== 'RedefinableElement-isRedefinitionContextValid')
      throw new SemanticDataError([
        this.#issue(
          redefining,
          'redefinition-context-override-unavailable',
          'Native ' + query + ' requires its version-specific behavioral interpretation.',
          'unsupported-capability',
          redefined,
        ),
      ]);
    const contexts = this.#refs(redefining, 'redefinitionContext', spend),
      parents = this.#refs(redefined, 'redefinitionContext', spend);
    return redefinitionContextValid(
      contexts.map((c) => key(c.identity)),
      parents.map((p) => key(p.identity)),
      {
        ancestors: (id) => {
          const c = this.#nodes.get(id)!;
          return this.#classifierIndex(c, spend)
            .allParents(c.identity, undefined, () => spend(c))
            .map(key);
        },
        spend: (id) => spend(this.#nodes.get(id)!),
      },
    );
  }
  isRedefinitionContextValid(
    redefining: UmlModelReference,
    redefined: UmlModelReference,
    from?: string,
  ): boolean {
    return this.#context(this.#typed(redefining, from), this.#typed(redefined, from), this.#work());
  }
  #conforms(a: Node, b: Node, spend: Work): boolean {
    const left = this.#refs(a, 'type', spend)[0],
      right = this.#refs(b, 'type', spend)[0];
    if (!left || !right)
      throw new SemanticDataError([
        this.#issue(
          a,
          'redefinition-null-type',
          'The native query navigates conformsTo on an absent Type and has an invalid OCL value.',
          'invalid-model',
          b,
        ),
      ]);
    if (!this.#is(left, 'Classifier') || !this.#is(right, 'Classifier'))
      throw new SemanticDataError([
        this.#issue(
          a,
          'redefinition-type-conformance-unavailable',
          'The exact Type.conformsTo override is not implemented.',
          'unsupported-capability',
          b,
        ),
      ]);
    return this.#classifierIndex(left, spend).conformsTo(left.identity, right.identity, undefined, () =>
      spend(left),
    );
  }
  #consistent(redefined: Node, redefining: Node, spend: Work): boolean {
    const definition = this.#dispatch(redefined, 'isConsistentWith', spend),
      query = definition.id;
    if (
      (definition.references?.precondition?.length ?? 0) > 0 &&
      !this.#context(redefining, redefined, spend)
    )
      throw new SemanticDataError([
        this.#issue(
          redefining,
          query + '-pre',
          'The native consistency precondition requires redefiningElement.isRedefinitionContextValid(self).',
          'invalid-model',
          redefined,
        ),
      ]);
    spend(redefined);
    const kind = nativeKindRedefinitionConsistency(
      definition.owner ?? '',
      key(redefined.identity),
      key(redefining.identity),
      this.document.umlVersion as BehavioralRedefinitionEdition,
      this.#behaviorGraph(spend),
    );
    if (kind !== undefined) return kind;
    const behavioral = nativeBehavioralConsistency(
      definition.owner ?? '',
      key(redefined.identity),
      key(redefining.identity),
      this.document.umlVersion as BehavioralRedefinitionEdition,
      this.#behaviorGraph(spend),
    );
    if (behavioral !== undefined) return behavioral;
    if (query === 'RedefinableElement-isConsistentWith') return false;
    if (query === 'Property-isConsistentWith') {
      if (!this.#is(redefining, 'Property')) return false;
      if (!this.#conforms(redefining, redefined, spend)) return false;
      const a = this.#multiplicity.multiplicity(redefined.identity),
        b = this.#multiplicity.multiplicity(redefining.identity);
      spend(redefined);
      spend(redefining);
      // The published body in UML 2.5.1 §9.9.17.7 compares lowerBound
      // again inside the upper-bound guard. Preserve that expression.
      return propertyRedefinitionConsistent(
        this.document.umlVersion,
        {
          lower: a.lower,
          derived: this.#scalar(redefined, 'isDerived') === true,
          composite: this.#scalar(redefined, 'aggregation') === 'composite',
        },
        {
          lower: b.lower,
          derived: this.#scalar(redefining, 'isDerived') === true,
          composite: this.#scalar(redefining, 'aggregation') === 'composite',
        },
        true,
      );
    }
    if (query === 'Operation-isConsistentWith') {
      if (!this.#is(redefining, 'Operation')) return false;
      const a = this.#operations.parameters(redefined.identity),
        b = this.#operations.parameters(redefining.identity);
      for (const _ of [...a, ...b]) spend(redefined);
      if (a.length !== b.length) return false;
      for (let i = 0; i < a.length; i++) {
        const original = this.#node(a[i]!),
          replacement = this.#node(b[i]!);
        spend(replacement);
        if (
          ['isUnique', 'isOrdered', 'direction'].some(
            (field) => this.#scalar(original, field) !== this.#scalar(replacement, field),
          )
        )
          return false;
        if (!this.#conforms(replacement, original, spend) && !this.#conforms(original, replacement, spend))
          return false;
        const direction = this.#scalar(replacement, 'direction');
        if (
          (direction === 'in' || direction === 'inout') &&
          !this.#multiplicity.compatibleWith(original.identity, replacement.identity)
        )
          return false;
        if (
          (direction === 'out' || direction === 'return' || direction === 'inout') &&
          !this.#multiplicity.compatibleWith(replacement.identity, original.identity)
        )
          return false;
      }
      return true;
    }
    throw new SemanticDataError([
      this.#issue(
        redefined,
        'redefinition-consistency-override-unavailable',
        'Native ' + query + ' requires its own version-specific interpretation.',
        'unsupported-capability',
        redefining,
      ),
    ]);
  }
  /** Receiver is the redefined element,as in re.isConsistentWith(self). */
  isConsistentWith(redefined: UmlModelReference, redefining: UmlModelReference, from?: string): boolean {
    return this.#consistent(this.#typed(redefined, from), this.#typed(redefining, from), this.#work());
  }
  inspect(): NativeRedefinitionReport {
    return (this.#report ??= this.#inspect());
  }
  /** Selection uses the same native rules without changing the whole-model cache. */
  inspectReferences(references: readonly UmlModelReference[]): NativeRedefinitionReport {
    return this.#inspect(references);
  }
  #inspect(references?: readonly UmlModelReference[]): NativeRedefinitionReport {
    const diagnostics: SemanticDiagnostic[] = [],
      decisions: NativeRedefinitionDecision[] = [],
      spend = this.#work();
    let elements = 0,
      checkedRedefinitions = 0;
    try {
      const subjects =
        references === undefined
          ? [...this.#nodes.values()].filter((n) => this.#is(n, 'RedefinableElement'))
          : [
              ...new Map(
                references.map((r) => {
                  const n = this.#typed(r);
                  spend(n);
                  return [key(n.identity), n] as const;
                }),
              ).values(),
            ];
      for (const n of subjects) {
        spend(n);
        elements++;
        for (const target of this.#refs(n, 'redefinedElement', spend)) {
          checkedRedefinitions++;
          const nonLeaf = this.#scalar(target, 'isLeaf') !== true;
          let contextValid: boolean | undefined,
            consistent: boolean | undefined,
            consistencyQuery: string | undefined;
          if (!nonLeaf)
            diagnostics.push(
              this.#issue(
                n,
                'RedefinableElement-non_leaf_redefinition',
                'A redefined target must not be a leaf.',
                'invalid-model',
                target,
              ),
            );
          try {
            contextValid = this.#context(n, target, spend);
            if (!contextValid)
              diagnostics.push(
                this.#issue(
                  n,
                  'RedefinableElement-redefinition_context_valid',
                  'The redefining context must satisfy the exact native allParents/includesAll query.',
                  'invalid-model',
                  target,
                ),
              );
            else {
              consistencyQuery = this.#dispatch(target, 'isConsistentWith', spend).id;
              consistent = this.#consistent(target, n, spend);
              if (!consistent)
                diagnostics.push(
                  this.#issue(
                    n,
                    'RedefinableElement-redefinition_consistent',
                    'The redefined target rejects the redefining element under its native consistency body.',
                    'invalid-model',
                    target,
                  ),
                );
            }
          } catch (error) {
            if (!(error instanceof SemanticDataError)) throw error;
            if (error.diagnostics.some((d) => d.code === 'redefinition-work-budget-exhausted')) throw error;
            diagnostics.push(...error.diagnostics);
          }
          decisions.push({
            redefining: n.identity,
            redefined: target.identity,
            nonLeaf,
            ...(contextValid === undefined ? {} : { contextValid }),
            ...(consistent === undefined ? {} : { consistent }),
            ...(consistencyQuery
              ? {
                  consistencyQuery,
                  consistencyOwner: this.#dispatch(target, 'isConsistentWith', spend).owner ?? '',
                  consistencySourcePath: this.#dispatch(target, 'isConsistentWith', spend).sourcePath,
                }
              : {}),
          });
        }
      }
    } catch (error) {
      if (!(error instanceof SemanticDataError)) throw error;
      diagnostics.push(...error.diagnostics);
    }
    const inconclusive = diagnostics.some(
      (d) => d.category === 'inconclusive' || d.category === 'unsupported-capability',
    );
    return immutableData({
      status: diagnostics.some((d) => d.category === 'invalid-model')
        ? 'invalid'
        : inconclusive
          ? 'inconclusive'
          : 'pass-facet',
      elements,
      checkedRedefinitions,
      decisions,
      diagnostics,
      rules: [
        'RedefinableElement-redefinition_consistent',
        'RedefinableElement-redefinition_context_valid',
        'RedefinableElement-non_leaf_redefinition',
      ],
      fullRedefinitionSemantics: false,
      fullModelValidation: false,
    });
  }
  assertRedefinitions(): void {
    const report = this.inspect();
    if (report.diagnostics.length) throw new SemanticDataError(report.diagnostics);
  }
}
