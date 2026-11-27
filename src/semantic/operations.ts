import { nativeWorkConsumer } from './native-work.js';
import { orderedNativeSubset } from './ordered.js';
import { NativeBehaviorIndex } from './behaviors.js';
import { NativeOclIndex } from './ocl.js';
import { getUmlMetamodelCatalog, type UmlMetamodelCatalog } from './catalog.js';
import { nativeDefault } from './defaults.js';
import { immutableData } from './immutable.js';
import { NativeMultiplicityIndex } from './multiplicity.js';
import { NativeReferenceRelations } from './relations.js';
import type { UmlModelIdentity } from './ownership.js';
import {
  SemanticDataError,
  SemanticReferenceIndex,
  type SemanticDiagnostic,
  type UmlModelAtom,
  type UmlModelDocument,
  type UmlModelElement,
  type UmlModelReference,
} from './resources.js';

interface Node {
  readonly identity: UmlModelIdentity;
  readonly element: UmlModelElement;
  readonly path: string;
}
const key = (id: UmlModelIdentity) => JSON.stringify([id.resource, id.ref]);
export interface NativeOperationSignature {
  readonly operation: UmlModelIdentity;
  readonly parameters: readonly UmlModelIdentity[];
  readonly inputParameters: readonly UmlModelIdentity[];
  readonly outputParameters: readonly UmlModelIdentity[];
  readonly returnParameters: readonly UmlModelIdentity[];
  readonly type?: UmlModelIdentity;
  readonly lower?: string;
  readonly upper?: string;
  readonly isOrdered: boolean;
  readonly isUnique: boolean;
}
export interface NativeOperationReport {
  readonly status: 'pass-facet' | 'invalid' | 'inconclusive';
  readonly operations: number;
  readonly behavioralFeatures: number;
  readonly parameters: number;
  readonly diagnostics: readonly SemanticDiagnostic[];
  readonly fullModelValidation: false;
}

/** Read Operation signatures and Parameter predicates from UML 2.5.1 §§9.6 and 9.9.11–9.9.13. */
export class NativeOperationIndex {
  readonly relations: NativeReferenceRelations;
  readonly document: UmlModelDocument;
  readonly maxSteps: number;
  readonly capabilities = immutableData({
    orderedParameterQueries: true,
    returnType: true,
    returnBounds: true,
    parameterFlagRules: true,
    abstractMethodRule: true,
    methodParameterCount: true,
    methodPairUniqueness: true,
    behaviorContextQueries: true,
    nativeOclCore: true,
    passiveClassRule: true,
    classBehaviorSpecificationRule: true,
    derivedReturnAssertions: true,
    redefinitionConsistency: false,
    overloadDistinguishability: false,
    parameterStringDefault: false,
    methodContractExecution: false,
    fullOperationSemantics: false,
    fullBehaviorSemantics: false,
    fullModelValidation: false,
  } as const);
  #consumeWork?: () => void;
  #consumeIndexWork?: () => void;
  #catalog: UmlMetamodelCatalog;
  #references: SemanticReferenceIndex;
  #multiplicities: NativeMultiplicityIndex;
  #nodes = new Map<string, Node>();
  #types = new Map<string, boolean>();
  #report?: NativeOperationReport;
  #behaviors?: NativeBehaviorIndex;
  #ocl?: NativeOclIndex;
  constructor(
    input: UmlModelDocument | NativeReferenceRelations,
    options: {
      readonly maxSteps?: number;
      readonly maxReferenceFacts?: number;
      readonly consumeWork?: () => void;
      readonly consumeIndexWork?: () => void;
    } = {},
  ) {
    this.maxSteps = options.maxSteps ?? 100000;
    this.#consumeWork = nativeWorkConsumer(options.consumeWork);
    this.#consumeIndexWork = options.consumeIndexWork;
    if (options.consumeIndexWork !== undefined && typeof options.consumeIndexWork !== 'function')
      throw new SemanticDataError([
        {
          severity: 'error',
          category: 'malformed-transport',
          code: 'native-work-consumer-options',
          path: '/options/consumeIndexWork',
          message: 'consumeIndexWork must be a trusted host callback.',
          hint: 'Use a host function for Operation index work or omit this option;consumeWork retains selected-query accounting.',
        },
      ]);
    if (!Number.isSafeInteger(this.maxSteps) || this.maxSteps < 1)
      throw new SemanticDataError([
        {
          severity: 'error',
          category: 'malformed-transport',
          code: 'invalid-operation-work-budget',
          path: '',
          message: 'Operation work budget must be a positive safe integer.',
          hint: 'Supply an explicit positive maxSteps limit.',
        },
      ]);
    this.relations =
      input instanceof NativeReferenceRelations && options.maxReferenceFacts === undefined
        ? input
        : new NativeReferenceRelations(input instanceof NativeReferenceRelations ? input.document : input, {
            maxFacts: options.maxReferenceFacts,
            consumeWork: this.#consumeIndexWork,
          });
    this.document = this.relations.document;
    this.#catalog = getUmlMetamodelCatalog(this.document.umlVersion);
    this.#references = new SemanticReferenceIndex(this.document);
    this.#multiplicities = new NativeMultiplicityIndex(this.document, {
      consumeWork: this.#consumeIndexWork,
    });
    for (const [ri, resource] of this.document.resources.entries())
      for (const [ei, element] of resource.elements.entries()) {
        this.#consumeIndexWork?.();
        const identity = immutableData({ resource: resource.uri, ref: element.id });
        this.#nodes.set(key(identity), { identity, element, path: '/resources/' + ri + '/elements/' + ei });
      }
    Object.freeze(this);
  }
  #is(node: Node, type: string): boolean {
    const id = JSON.stringify([node.element.metaclass, type]);
    let result = this.#types.get(id);
    if (result === undefined) {
      result = this.#catalog.isSubtypeOf(node.element.metaclass, type);
      this.#types.set(id, result);
    }
    return result;
  }
  #issue(
    node: Node,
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
      path: node.path + (field ? '/properties/' + field : '/metaclass'),
      resourceUri: node.identity.resource,
      elementId: node.identity.ref,
      hint:
        category === 'inconclusive'
          ? 'Supply the explicit native parameter sequence/evaluable bounds or increase the work budget;no complete result was inferred.'
          : 'Repair native operation/parameter roles,flags or assertions;opaque bodies remain passive and diagram captions do not supply signature facts.',
    };
  }
  #node(reference: UmlModelReference, fromResourceUri?: string): Node {
    this.#consumeIndexWork?.();
    const result = this.#references.resolve(reference, fromResourceUri);
    if (!result.ok) throw new SemanticDataError([result.diagnostic]);
    return this.#nodes.get(key(result.target))!;
  }
  #typed(reference: UmlModelReference, type: string, fromResourceUri?: string): Node {
    const node = this.#node(reference, fromResourceUri);
    if (!this.#is(node, type))
      throw new SemanticDataError([
        this.#issue(
          node,
          '',
          'not-a-native-' + type.toLowerCase(),
          node.element.metaclass + ' is not a native ' + type + '.',
        ),
      ]);
    return node;
  }
  #scalar(node: Node, name: string): UmlModelAtom | undefined {
    const stored = node.element.properties[name];
    return stored === undefined
      ? nativeDefault(this.#catalog.property(node.element.metaclass, name), this.#catalog)
      : stored[0];
  }
  #work(node: Node): () => void {
    let steps = 0;
    return () => {
      this.#consumeIndexWork?.();
      this.#consumeWork?.();
      if (++steps > this.maxSteps)
        throw new SemanticDataError([
          this.#issue(
            node,
            'ownedParameter',
            'operation-work-budget-exhausted',
            'Operation query exceeded its ' + this.maxSteps + '-step budget.',
            'inconclusive',
          ),
        ]);
    };
  }
  #selected(
    node: Node,
    directions?: ReadonlySet<string>,
    spend = this.#work(node),
  ): readonly UmlModelIdentity[] {
    const members = this.relations.referenceSet(node.identity, 'ownedParameter'),
      selected: UmlModelIdentity[] = [];
    for (const member of members) {
      spend();
      if (!directions || directions.has(this.#scalar(this.#node(member), 'direction') as string))
        selected.push(member);
    }
    return orderedNativeSubset({
      members: selected,
      stored: node.element.properties.ownedParameter,
      spend,
      resolve: (atom) => this.#node(atom as UmlModelReference, node.identity.resource).identity,
      missingOrder: () =>
        new SemanticDataError([
          this.#issue(
            node,
            'ownedParameter',
            'operation-parameter-order-inconclusive',
            'Multiple selected Parameters have no explicit native ownedParameter sequence.',
            'inconclusive',
          ),
        ]),
    });
  }
  parameters(reference: UmlModelReference, fromResourceUri?: string): readonly UmlModelIdentity[] {
    return this.#selected(this.#typed(reference, 'BehavioralFeature', fromResourceUri));
  }
  inputParameters(reference: UmlModelReference, fromResourceUri?: string): readonly UmlModelIdentity[] {
    return this.#selected(
      this.#typed(reference, 'BehavioralFeature', fromResourceUri),
      new Set(['in', 'inout']),
    );
  }
  outputParameters(reference: UmlModelReference, fromResourceUri?: string): readonly UmlModelIdentity[] {
    return this.#selected(
      this.#typed(reference, 'BehavioralFeature', fromResourceUri),
      new Set(['out', 'inout', 'return']),
    );
  }
  returnResult(reference: UmlModelReference, fromResourceUri?: string): readonly UmlModelIdentity[] {
    return this.#selected(this.#typed(reference, 'Operation', fromResourceUri), new Set(['return']));
  }
  type(reference: UmlModelReference, fromResourceUri?: string): UmlModelIdentity | undefined {
    return this.relations.referenceSet(
      this.#typed(reference, 'Operation', fromResourceUri).identity,
      'type',
    )[0];
  }
  isOrdered(reference: UmlModelReference, fromResourceUri?: string): boolean {
    const result = this.returnResult(reference, fromResourceUri)[0];
    return result ? this.#scalar(this.#node(result), 'isOrdered') === true : false;
  }
  isUnique(reference: UmlModelReference, fromResourceUri?: string): boolean {
    const result = this.returnResult(reference, fromResourceUri)[0];
    return result ? this.#scalar(this.#node(result), 'isUnique') === true : true;
  }
  lower(reference: UmlModelReference, fromResourceUri?: string): string | undefined {
    const result = this.returnResult(reference, fromResourceUri)[0];
    return result ? this.#multiplicities.lowerBound(result) : undefined;
  }
  upper(reference: UmlModelReference, fromResourceUri?: string): string | undefined {
    const result = this.returnResult(reference, fromResourceUri)[0];
    return result ? this.#multiplicities.upperBound(result) : undefined;
  }
  signature(reference: UmlModelReference, fromResourceUri?: string): NativeOperationSignature {
    const node = this.#typed(reference, 'Operation', fromResourceUri),
      spend = this.#work(node),
      parameters = this.#selected(node, undefined, spend);
    const inputs: UmlModelIdentity[] = [],
      outputs: UmlModelIdentity[] = [],
      returns: UmlModelIdentity[] = [];
    for (const parameter of parameters) {
      spend();
      const direction = this.#scalar(this.#node(parameter), 'direction');
      if (direction === 'in' || direction === 'inout') inputs.push(parameter);
      if (direction === 'out' || direction === 'inout' || direction === 'return') outputs.push(parameter);
      if (direction === 'return') returns.push(parameter);
    }
    // UML 2.5.1 §9.9.11 derives return metadata from the single return Parameter.
    // Keep ordinary out parameters in the output list without using their bounds here.
    const result = returns[0],
      type = this.relations.referenceSet(node.identity, 'type')[0];
    const lower = result ? this.#multiplicities.lowerBound(result) : undefined,
      upper = result ? this.#multiplicities.upperBound(result) : undefined;
    return immutableData({
      operation: node.identity,
      parameters,
      inputParameters: inputs,
      outputParameters: outputs,
      returnParameters: returns,
      ...(type ? { type } : {}),
      ...(lower === undefined ? {} : { lower }),
      ...(upper === undefined ? {} : { upper }),
      isOrdered: result ? this.#scalar(this.#node(result), 'isOrdered') === true : false,
      isUnique: result ? this.#scalar(this.#node(result), 'isUnique') === true : true,
    });
  }
  behaviors(): NativeBehaviorIndex {
    return (this.#behaviors ??= new NativeBehaviorIndex(this.relations, {
      maxSteps: this.maxSteps,
      consumeIndexWork: this.#consumeIndexWork,
    }));
  }
  ocl(): NativeOclIndex {
    return (this.#ocl ??= new NativeOclIndex(this.relations, {
      maxSteps: this.maxSteps,
      consumeWork: this.#consumeIndexWork,
    }));
  }
  inspect(): NativeOperationReport {
    if (this.#report) return this.#report;
    const diagnostics: SemanticDiagnostic[] = [];
    let operations = 0,
      behavioralFeatures = 0,
      parameters = 0,
      steps = 0;
    for (const node of this.#nodes.values()) {
      this.#consumeIndexWork?.();
      const parameter = this.#is(node, 'Parameter'),
        feature = this.#is(node, 'BehavioralFeature');
      if (!parameter && !feature) continue;
      if (++steps > this.maxSteps) {
        diagnostics.push(
          this.#issue(
            node,
            '',
            'operation-work-budget-exhausted',
            'Operation analysis exceeded its ' + this.maxSteps + '-step budget.',
            'inconclusive',
          ),
        );
        break;
      }
      try {
        if (feature) {
          behavioralFeatures++;
          try {
            this.parameters(node.identity);
          } catch (error) {
            if (!(error instanceof SemanticDataError)) throw error;
            diagnostics.push(...error.diagnostics);
          }
          if (
            this.#scalar(node, 'isAbstract') === true &&
            this.relations.referenceSet(node.identity, 'method').length
          )
            diagnostics.push(
              this.#issue(
                node,
                'method',
                'BehavioralFeature-abstract_no_method',
                'An abstract BehavioralFeature cannot have a method Behavior.',
              ),
            );
          if (this.#is(node, 'Operation')) {
            operations++;
            if (
              this.relations.referenceSet(node.identity, 'bodyCondition').length &&
              this.#scalar(node, 'isQuery') !== true
            )
              diagnostics.push(
                this.#issue(
                  node,
                  'isQuery',
                  'Operation-only_body_for_query',
                  'An Operation with a bodyCondition must be a query.',
                ),
              );
            for (const name of ['isOrdered', 'isUnique', 'lower', 'upper'] as const) {
              const stored = node.element.properties[name];
              if (stored === undefined) continue;
              const expected = this[name](node.identity),
                actual = stored[0];
              const equal =
                expected === undefined
                  ? stored.length === 0
                  : typeof expected === 'boolean'
                    ? stored.length === 1 && actual === expected
                    : stored.length === 1 &&
                      actual &&
                      typeof actual === 'object' &&
                      ('integer' in actual
                        ? BigInt(actual.integer).toString() === expected
                        : 'unlimited' in actual && expected === '*');
              if (!equal)
                diagnostics.push(
                  this.#issue(
                    node,
                    name,
                    'Operation-' + name + '.1-spec',
                    'Stored Operation.' + name + ' disagrees with the return Parameter derived value.',
                  ),
                );
            }
          }
        }
        if (parameter) {
          parameters++;
          const direction = this.#scalar(node, 'direction'),
            effect = this.#scalar(node, 'effect'),
            exception = this.#scalar(node, 'isException') === true,
            stream = this.#scalar(node, 'isStream') === true;
          if (
            (effect === 'delete' && direction !== 'in' && direction !== 'inout') ||
            (effect === 'create' && direction !== 'out' && direction !== 'inout' && direction !== 'return')
          )
            diagnostics.push(
              this.#issue(
                node,
                'effect',
                'Parameter-in_and_out',
                'The create/delete Parameter effect is incompatible with its direction.',
              ),
            );
          if (exception && (direction === 'in' || direction === 'inout'))
            diagnostics.push(
              this.#issue(
                node,
                'isException',
                'Parameter-not_exception',
                'An exception Parameter cannot have in or inout direction.',
              ),
            );
          if (exception && stream)
            diagnostics.push(
              this.#issue(
                node,
                'isStream',
                'Parameter-stream_and_exception',
                'A Parameter cannot be both stream and exception.',
              ),
            );
          const type = this.relations.referenceSet(node.identity, 'type')[0];
          if (effect !== undefined && (!type || this.#is(this.#node(type), 'DataType')))
            diagnostics.push(
              this.#issue(
                node,
                'effect',
                'Parameter-object_effect',
                'A DataType or native-null Parameter Type requires an absent object effect under the source OCL implication.',
              ),
            );
          if (
            this.relations.referenceSet(node.identity, 'end').length &&
            !this.relations.associationEndSet(node.identity, 'collaboration').length
          )
            diagnostics.push(
              this.#issue(
                node,
                'end',
                'Parameter-connector_end',
                'A Parameter used as a Connector end must be a Collaboration role.',
              ),
            );
          const behavior = stream
            ? this.relations.associationEndSet(node.identity, 'behavior')[0]
            : undefined;
          if (behavior && this.#scalar(this.#node(behavior), 'isReentrant') === true)
            diagnostics.push(
              this.#issue(
                node,
                'isStream',
                'Parameter-reentrant_behaviors',
                'A stream Parameter owned by a Behavior requires that Behavior to be non-reentrant.',
              ),
            );
          diagnostics.push(...this.#multiplicities.inspect(node.identity).diagnostics);
        }
      } catch (error) {
        if (!(error instanceof SemanticDataError)) throw error;
        diagnostics.push(...error.diagnostics);
      }
    }
    diagnostics.push(...this.behaviors().inspectMethods().diagnostics);
    diagnostics.push(...this.ocl().inspectRules().diagnostics);
    return (this.#report = immutableData({
      status: diagnostics.some((d) => d.category === 'invalid-model')
        ? 'invalid'
        : diagnostics.length
          ? 'inconclusive'
          : 'pass-facet',
      operations,
      behavioralFeatures,
      parameters,
      diagnostics,
      fullModelValidation: false,
    }));
  }
  assertOperations(): void {
    const report = this.inspect();
    if (report.diagnostics.length) throw new SemanticDataError(report.diagnostics);
  }
}
