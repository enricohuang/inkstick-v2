import { nativeIndexWorkConsumer } from './native-work.js';
import { orderedNativeSubset } from './ordered.js';
import { nativeDefault } from './defaults.js';
import { getUmlMetamodelCatalog, type UmlMetamodelCatalog } from './catalog.js';
import { immutableData } from './immutable.js';
import { NativeReferenceRelations } from './relations.js';
import type { UmlModelIdentity } from './ownership.js';
import {
  SemanticDataError,
  SemanticReferenceIndex,
  type SemanticDiagnostic,
  type UmlModelDocument,
  type UmlModelElement,
  type UmlModelReference,
} from './resources.js';
interface Node {
  readonly identity: UmlModelIdentity;
  readonly element: UmlModelElement;
  readonly path: string;
}
type Work = () => void;
const key = (id: UmlModelIdentity) => JSON.stringify([id.resource, id.ref]);
export interface NativeBehaviorMethodReport {
  readonly status: 'pass-facet' | 'invalid' | 'inconclusive';
  readonly behaviors: number;
  readonly methods: number;
  readonly diagnostics: readonly SemanticDiagnostic[];
  readonly fullBehaviorSemantics: false;
  readonly fullMethodMatching: false;
  readonly fullModelValidation: false;
}
/** UML 2.5.1 §§13.2.3 and 13.4.2 describe Behavior context and method predicates. */
export class NativeBehaviorIndex {
  readonly relations: NativeReferenceRelations;
  readonly document: UmlModelDocument;
  readonly maxSteps: number;
  readonly capabilities = immutableData({
    context: true,
    contextInverse: true,
    firstBehavioredClassifier: true,
    orderedParameters: true,
    methodParameterCount: true,
    methodPairUniqueness: true,
    literalFeaturePredicateQuery: true,
    completeFeatureInvariant: false,
    fullBehaviorSemantics: false,
    fullMethodMatching: false,
    fullModelValidation: false,
  } as const);
  #consumeIndexWork?: () => void;
  #catalog: UmlMetamodelCatalog;
  #references: SemanticReferenceIndex;
  #nodes = new Map<string, Node>();
  #types = new Map<string, boolean>();
  #report?: NativeBehaviorMethodReport;
  #consumeWork?: (id: UmlModelIdentity) => void;
  constructor(
    input: UmlModelDocument | NativeReferenceRelations,
    options: {
      readonly maxSteps?: number;
      readonly consumeWork?: (id: UmlModelIdentity) => void;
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
          code: 'invalid-behavior-work-budget',
          path: '/options/maxSteps',
          message: 'Behavior queries require a positive safe-integer work limit.',
          hint: 'Supply a positive finite maxSteps.',
        },
      ]);
    if (options.consumeWork !== undefined && typeof options.consumeWork !== 'function')
      throw new SemanticDataError([
        {
          severity: 'error',
          category: 'malformed-transport',
          code: 'invalid-behavior-work-consumer',
          path: '/options/consumeWork',
          message: 'consumeWork must be a host function.',
          hint: 'Supply a host callback or omit consumeWork.',
        },
      ]);
    this.#consumeWork = options.consumeWork;
    this.relations =
      input instanceof NativeReferenceRelations
        ? input
        : new NativeReferenceRelations(input, {
            maxDerivationSteps: this.maxSteps,
            consumeWork: this.#consumeIndexWork,
          });
    this.document = this.relations.document;
    this.#catalog = getUmlMetamodelCatalog(this.document.umlVersion);
    this.#references = new SemanticReferenceIndex(this.document);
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
  #is(n: Node, type: string): boolean {
    this.#consumeIndexWork?.();
    const k = n.element.metaclass + ':' + type;
    let v = this.#types.get(k);
    if (v === undefined) {
      v = this.#catalog.isSubtypeOf(n.element.metaclass, type);
      this.#types.set(k, v);
    }
    return v;
  }
  #node(r: UmlModelReference, from?: string): Node {
    this.#consumeIndexWork?.();
    const v = this.#references.resolve(r, from);
    if (!v.ok) throw new SemanticDataError([v.diagnostic]);
    return this.#nodes.get(key(v.target))!;
  }
  #issue(
    n: Node,
    field: string,
    code: string,
    message: string,
    category: SemanticDiagnostic['category'] = 'invalid-model',
  ): SemanticDiagnostic {
    return {
      severity: 'error',
      category,
      code,
      message,
      path: n.path + (field ? '/properties/' + field : ''),
      resourceUri: n.identity.resource,
      elementId: n.identity.ref,
      hint:
        category === 'inconclusive'
          ? 'Provide the native parameter order or increase the explicit work limit;no complete query result was inferred.'
          : 'Repair native method ownership,specification or parameter membership;opaque bodies remain passive and labels do not establish context.',
    };
  }
  #behavior(r: UmlModelReference, from?: string): Node {
    const n = this.#node(r, from);
    if (!this.#is(n, 'Behavior'))
      throw new SemanticDataError([
        this.#issue(n, '', 'not-a-native-behavior', 'This query requires a native Behavior.'),
      ]);
    return n;
  }
  #work(n: Node): Work {
    let steps = 0;
    return () => {
      this.#consumeIndexWork?.();
      this.#consumeWork?.(n.identity);
      if (++steps > this.maxSteps)
        throw new SemanticDataError([
          this.#issue(
            n,
            '',
            'behavior-work-budget-exhausted',
            'Behavior query exceeded its ' + this.maxSteps + '-step budget.',
            'inconclusive',
          ),
        ]);
    };
  }
  #refs(n: Node, field: string, spend: Work): readonly UmlModelIdentity[] {
    spend();
    const rs = this.relations.referenceSet(n.identity, field);
    for (const _ of rs) spend();
    return rs;
  }
  #context(n: Node, spend: Work): UmlModelIdentity | undefined {
    return this.#refs(n, 'context', spend)[0];
  }
  context(r: UmlModelReference, from?: string): UmlModelIdentity | undefined {
    const n = this.#behavior(r, from);
    return this.#context(n, this.#work(n));
  }
  firstBehavioredClassifier(from: UmlModelReference, fromResourceUri?: string): UmlModelIdentity | undefined {
    const start = this.#node(from, fromResourceUri),
      spend = this.#work(start),
      seen = new Set<string>();
    let n: Node | undefined = start;
    while (n) {
      spend();
      if (seen.has(key(n.identity)))
        throw new SemanticDataError([
          this.#issue(
            n,
            'owner',
            'Element-not_own_self',
            'Cyclic ownership cannot establish a first BehavioredClassifier.',
          ),
        ]);
      seen.add(key(n.identity));
      if (this.#is(n, 'BehavioredClassifier')) return n.identity;
      const owner: UmlModelIdentity | undefined = this.#refs(n, 'owner', spend)[0];
      n = owner ? this.#node(owner) : undefined;
    }
    return undefined;
  }
  // UML 2.5.1 §13.4.2.7 filters the ordered ownedParameter association.
  // The relation index can recover its membership from inverses.
  #selected(n: Node, directions?: ReadonlySet<string>, spend = this.#work(n)): readonly UmlModelIdentity[] {
    const members = this.#refs(n, 'ownedParameter', spend).filter((r) => {
      spend();
      if (!directions) return true;
      const p = this.#node(r),
        direction =
          p.element.properties.direction?.[0] ??
          nativeDefault(this.#catalog.property(p.element.metaclass, 'direction'), this.#catalog);
      return directions.has(direction as string);
    });
    return orderedNativeSubset({
      members,
      stored: n.element.properties.ownedParameter,
      spend,
      resolve: (a) => this.#node(a as UmlModelReference, n.identity.resource).identity,
      missingOrder: () =>
        new SemanticDataError([
          this.#issue(
            n,
            'ownedParameter',
            'behavior-parameter-order-inconclusive',
            'Multiple selected Behavior Parameters have no explicit native ownedParameter sequence.',
            'inconclusive',
          ),
        ]),
    });
  }
  parameters(r: UmlModelReference, from?: string): readonly UmlModelIdentity[] {
    return this.#selected(this.#behavior(r, from));
  }
  inputParameters(r: UmlModelReference, from?: string): readonly UmlModelIdentity[] {
    return this.#selected(this.#behavior(r, from), new Set(['in', 'inout']));
  }
  outputParameters(r: UmlModelReference, from?: string): readonly UmlModelIdentity[] {
    return this.#selected(this.#behavior(r, from), new Set(['out', 'inout', 'return']));
  }
  // The native parameters_match predicate in UML 2.5.1 §13.4.2.8
  // compares parameter cardinality. Full Operation signatures have separate checks.
  #parametersMatch(n: Node, spend: Work): boolean {
    const specification = this.#refs(n, 'specification', spend)[0];
    return (
      !specification ||
      this.#refs(n, 'ownedParameter', spend).length ===
        this.#refs(this.#node(specification), 'ownedParameter', spend).length
    );
  }
  parametersMatch(r: UmlModelReference, from?: string): boolean {
    const n = this.#behavior(r, from);
    return this.#parametersMatch(n, this.#work(n));
  }
  #mostOneBehavior(n: Node, spend: Work): boolean {
    const specification = this.#refs(n, 'specification', spend)[0];
    if (!specification) return true;
    const context = this.#context(n, spend);
    if (!context)
      throw new SemanticDataError([
        this.#issue(
          n,
          'specification',
          'Behavior-most_one_behavior',
          'A method with a specification has no context;the native context.ownedBehavior navigation cannot evaluate to true.',
        ),
      ]);
    let count = 0;
    for (const b of this.#refs(this.#node(context), 'ownedBehavior', spend)) {
      spend();
      const s = this.#refs(this.#node(b), 'specification', spend)[0];
      if (s && key(s) === key(specification)) count++;
    }
    return count === 1;
  }
  mostOneBehavior(r: UmlModelReference, from?: string): boolean {
    const n = this.#behavior(r, from);
    return this.#mostOneBehavior(n, this.#work(n));
  }
  /** Literal native body only;its prose/all-Behavior applicability stays open. */
  featureOfContextClassifier(r: UmlModelReference, from?: string): boolean {
    const n = this.#behavior(r, from),
      spend = this.#work(n),
      context = this.#context(n, spend),
      specification = this.#refs(n, 'specification', spend)[0];
    if (!context)
      throw new SemanticDataError([
        this.#issue(
          n,
          'context',
          'behavior-feature-context-null',
          'The native feature predicate navigates a null context;no Boolean or inherited-feature substitute was inferred.',
          'inconclusive',
        ),
      ]);
    return this.#refs(this.#node(context), 'feature', spend).some(
      (f) => specification !== undefined && key(f) === key(specification),
    );
  }
  inspectMethods(): NativeBehaviorMethodReport {
    if (this.#report) return this.#report;
    const diagnostics: SemanticDiagnostic[] = [];
    let behaviors = 0,
      methods = 0,
      steps = 0;
    for (const n of this.#nodes.values())
      if (this.#is(n, 'Behavior')) {
        behaviors++;
        const spend = () => {
          this.#consumeIndexWork?.();
          this.#consumeWork?.(n.identity);
          if (++steps > this.maxSteps)
            throw new SemanticDataError([
              this.#issue(
                n,
                '',
                'behavior-work-budget-exhausted',
                'Method analysis exceeded its ' + this.maxSteps + '-step budget.',
                'inconclusive',
              ),
            ]);
        };
        try {
          if (!this.#refs(n, 'specification', spend).length) continue;
          methods++;
          if (!this.#parametersMatch(n, spend))
            diagnostics.push(
              this.#issue(
                n,
                'ownedParameter',
                'Behavior-parameters_match',
                'A method Behavior must have the same number of ownedParameters as its specification. Exact type/direction matching is not formalized by this native rule.',
              ),
            );
          if (!this.#mostOneBehavior(n, spend))
            diagnostics.push(
              this.#issue(
                n,
                'specification',
                'Behavior-most_one_behavior',
                'The context must own exactly one Behavior for this specification.',
              ),
            );
        } catch (e) {
          if (!(e instanceof SemanticDataError)) throw e;
          diagnostics.push(...e.diagnostics);
          if (e.diagnostics.some((d) => d.category === 'inconclusive')) break;
        }
      }
    return (this.#report = immutableData({
      status: diagnostics.some((d) => d.category === 'invalid-model')
        ? 'invalid'
        : diagnostics.length
          ? 'inconclusive'
          : 'pass-facet',
      behaviors,
      methods,
      diagnostics,
      fullBehaviorSemantics: false,
      fullMethodMatching: false,
      fullModelValidation: false,
    }));
  }
  assertMethods(): void {
    const r = this.inspectMethods();
    if (r.diagnostics.length) throw new SemanticDataError(r.diagnostics);
  }
}
