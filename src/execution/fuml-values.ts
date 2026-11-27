import { initializeFumlStructuredValue } from './fuml-structured.js';
import { fumlActivitySources } from './fuml-activity-sources.js';
import {
  NativeFumlLiteralEvaluator,
  parseFumlLiteralRequest,
  type FumlLiteralEvaluation,
  type FumlPrimitiveValue,
} from './fuml-literals.js';
import { fumlValueSources } from './fuml-value-sources.js';
import { getUmlMetamodelCatalog } from '../semantic/catalog.js';
import { NativeClassifierIndex } from '../semantic/classifiers.js';
import { orderedNativeSubset } from '../semantic/ordered.js';
import { immutableData } from '../semantic/immutable.js';
import {
  SemanticDataError,
  SemanticReferenceIndex,
  type SemanticDiagnostic,
  type UmlModelElement,
  type UmlModelReference,
  type UmlModelDocument,
} from '../semantic/resources.js';
import type { NativeReferenceRelations } from '../semantic/relations.js';
import type { UmlModelIdentity } from '../semantic/ownership.js';
export { fumlValueSources } from './fuml-value-sources.js';
export type FumlValue = FumlPrimitiveValue | FumlDataValue | FumlEnumerationValue | FumlReferenceValue;
export interface FumlRuntimeIdentity {
  readonly locus: string;
  readonly identifier: string;
}
export interface FumlReferenceValue {
  readonly kind: 'Reference';
  readonly referent: FumlRuntimeIdentity;
}
export interface MutableFumlFeatureValue {
  feature: UmlModelIdentity;
  values: FumlValue[];
  position: '0';
}
export interface FumlObjectEvaluationHost {
  readonly supportsActivityCreation?: boolean;
  readonly consumeWork?: (identity: UmlModelIdentity) => void;
  selectFirst?(instance: UmlModelIdentity): UmlModelIdentity | undefined;
  create(
    types: readonly UmlModelIdentity[],
    context: UmlModelIdentity,
    call: (method: FumlValueMethod) => void,
    factory?: {
      readonly activity: boolean;
      readonly selected: UmlModelIdentity;
      initialize(features: MutableFumlFeatureValue[], types: readonly UmlModelIdentity[]): void;
    },
  ): {
    readonly value: FumlReferenceValue;
    readonly featureValues: MutableFumlFeatureValue[];
    readonly types?: readonly UmlModelIdentity[];
  };
}
export interface FumlFeatureValue {
  readonly feature: UmlModelIdentity;
  readonly values: readonly FumlValue[];
  readonly position: string;
}
export interface FumlDataValue {
  readonly kind: 'DataValue';
  readonly type: UmlModelIdentity;
  readonly featureValues: readonly FumlFeatureValue[];
}
export interface FumlEnumerationValue {
  readonly kind: 'EnumerationValue';
  readonly type: UmlModelIdentity;
  readonly literal: UmlModelIdentity;
}
export type FumlValueMethod = keyof typeof fumlActivitySources.methods;
export interface FumlValueTraceEvent {
  readonly classifierChoice?: {
    readonly instance: UmlModelIdentity;
    readonly candidates: readonly UmlModelIdentity[];
    readonly selected: UmlModelIdentity;
    readonly policy: 'explicit';
  };
  readonly ordinal: number;
  readonly method: FumlValueMethod;
  readonly sourceMethod: string;
  readonly sourcePath: string;
  readonly sourceBodySha256: readonly string[];
}
export interface FumlInstanceEvaluation extends Omit<FumlLiteralEvaluation, 'format' | 'value' | 'trace'> {
  readonly format: 'inkstick.fuml-value-evaluation';
  readonly value: FumlValue;
  readonly trace: readonly FumlValueTraceEvent[];
}
export type FumlValueEvaluation = FumlLiteralEvaluation | FumlInstanceEvaluation;
interface Node {
  identity: UmlModelIdentity;
  element: UmlModelElement;
  path: string;
}
const key = (id: UmlModelIdentity) => JSON.stringify([id.resource, id.ref]);
type Environment = ConstructorParameters<typeof NativeFumlLiteralEvaluator>[1];
/** Evaluate the supported branches of fUML 1.4 §8.5.2.1 with qualified native facts. */
export class NativeFumlValueEvaluator {
  readonly document: UmlModelDocument;
  readonly relations: NativeReferenceRelations;
  readonly builtInTypes: readonly UmlModelIdentity[];
  readonly maxSteps: number;
  readonly maxTraceEvents: number;
  readonly maxOutputCharacters: number;
  readonly capabilities = immutableData({
    profile: 'fuml-1.4',
    nativeVersion: '2.5.1',
    literalEvaluation: true,
    dataValueEvaluation: true,
    enumerationValueEvaluation: true,
    objectInstanceEvaluation: false,
    behaviorInstanceEvaluation: false,
    fullInstanceValueEvaluation: false,
    fullExecutor: false,
    fullFumlConformance: false,
    fullModelValidation: false,
    atomicBatches: true,
    opaqueCodeExecution: false,
  } as const);
  #host?: FumlObjectEvaluationHost;
  #literal: NativeFumlLiteralEvaluator;
  #references: SemanticReferenceIndex;
  #nodes = new Map<string, Node>();
  #consume?: (id: UmlModelIdentity) => void;
  #catalog = getUmlMetamodelCatalog('2.5.1');
  constructor(
    input: UmlModelDocument | NativeReferenceRelations,
    options: Environment,
    trustedHost?: FumlObjectEvaluationHost,
  ) {
    this.#host = trustedHost;
    this.#literal = new NativeFumlLiteralEvaluator(input, options, (id) => this.#consume?.(id));
    this.document = this.#literal.document;
    this.relations = this.#literal.relations;
    this.builtInTypes = this.#literal.builtInTypes;
    this.maxSteps = this.#literal.maxSteps;
    this.maxTraceEvents = this.#literal.maxTraceEvents;
    this.maxOutputCharacters = this.#literal.maxOutputCharacters;
    this.#references = new SemanticReferenceIndex(this.document);
    for (const [ri, r] of this.document.resources.entries())
      for (const [ei, element] of r.elements.entries()) {
        const identity = immutableData({ resource: r.uri, ref: element.id });
        this.#nodes.set(key(identity), { identity, element, path: '/resources/' + ri + '/elements/' + ei });
      }
    Object.freeze(this);
  }
  #node(ref: UmlModelReference, from?: string): Node {
    const found = this.#references.resolve(
      ref,
      from ?? (this.document.resources.length === 1 ? this.document.resources[0]!.uri : undefined),
    );
    if (!found.ok) throw new SemanticDataError([found.diagnostic]);
    return this.#nodes.get(key(found.target))!;
  }
  #is(n: Node, type: string) {
    return this.#catalog.isSubtypeOf(n.element.metaclass, type);
  }
  #issue(n: Node, code: string, message: string, category: SemanticDiagnostic['category'] = 'inconclusive') {
    return new SemanticDataError([
      {
        severity: 'error',
        category,
        code,
        message,
        path: n.path,
        resourceUri: n.identity.resource,
        elementId: n.identity.ref,
        hint: 'Supply native instance/classifier/slot facts and finite limits;object/locus/behavior execution and full model/profile admission remain explicit pending capabilities.',
      },
    ]);
  }
  evaluate(ref: UmlModelReference, from?: string): FumlValueEvaluation {
    return this.evaluateMany([ref], from)[0]!;
  }
  evaluateMany(input: readonly UmlModelReference[], from?: string): readonly FumlValueEvaluation[] {
    const request = parseFumlLiteralRequest({ profile: 'fuml-1.4', values: input });
    let steps = 0,
      events = 0,
      output = 2,
      classifiers: NativeClassifierIndex | undefined;
    const results: FumlValueEvaluation[] = [],
      active = new Set<string>();
    const spend = (n: Node) => {
      this.#host?.consumeWork?.(n.identity);
      if (++steps > this.maxSteps)
        throw this.#issue(
          n,
          'fuml-work-budget-exhausted',
          'Nested value evaluation/native queries exceeded the shared ' + this.maxSteps + '-step budget.',
        );
    };
    const sorted = (ids: readonly UmlModelIdentity[]) =>
      [...ids].sort((a, b) => (key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0));
    const append = (n: Node, trace: FumlValueTraceEvent[], event: Omit<FumlValueTraceEvent, 'ordinal'>) => {
      if (++events > this.maxTraceEvents)
        throw this.#issue(
          n,
          'fuml-trace-budget-exhausted',
          'The atomic nested batch exceeded its shared trace-event limit.',
        );
      trace.push({ ...event, ordinal: events - 1 });
    };
    const call = (n: Node, trace: FumlValueTraceEvent[], method: FumlValueMethod) => {
      spend(n);
      const s = fumlActivitySources.methods[method];
      append(n, trace, {
        method,
        sourceMethod: s.sourceId,
        sourcePath: s.sourcePath,
        sourceBodySha256: s.bodySha256,
      });
    };
    const literal = (n: Node, trace: FumlValueTraceEvent[]) => {
      const r = this.#literal.evaluate(n.identity);
      for (const e of r.trace) append(n, trace, e);
      return r;
    };
    const evaluate = (n: Node, trace: FumlValueTraceEvent[], depth: number): FumlValue | null => {
      if (n.element.metaclass !== 'InstanceValue') return literal(n, trace).value;
      spend(n);
      if (depth > 64)
        throw this.#issue(
          n,
          'fuml-value-depth-exhausted',
          'By-value expansion exceeded64nested InstanceValue visits.',
        );
      for (const method of [
        'Executor.evaluate',
        'ExecutionFactory.createEvaluation',
        'ExecutionFactory.instantiateVisitor',
        'InstanceValueEvaluation.evaluate',
      ] as const)
        call(n, trace, method);
      const instanceEvent = trace[trace.length - 1]!;
      const instances = this.relations.referenceSet(n.identity, 'instance');
      if (instances.length !== 1)
        throw this.#issue(
          n,
          'fuml-instance-reference-cardinality',
          'InstanceValue requires exactly one InstanceSpecification.',
          'invalid-model',
        );
      const instance = this.#node(instances[0]!);
      spend(instance);
      if (this.relations.referenceSet(instance.identity, 'specification').length)
        throw this.#issue(
          instance,
          'fuml-instance-specification-excluded',
          'InstanceSpecification.specification is excluded from the selected fUML syntax;it is not executed.',
          'unsupported-capability',
        );
      const types = sorted(this.relations.referenceSet(instance.identity, 'classifier')).map((id) =>
        this.#node(id),
      );
      for (const type of types) spend(type);
      if (!types.length)
        throw this.#issue(
          instance,
          'fuml-instance-type-inconclusive',
          'The source first-classifier access has no classifier context.',
        );
      if (!(
        types.every((t) => this.#is(t, 'Class')) ||
        (types.length === 1 && this.#is(types[0]!, 'DataType'))
      ))
        throw this.#issue(
          instance,
          'fuml-instance-specification-possible-classifiers',
          'fUML requires all Class classifiers or exactly one DataType classifier.',
          'invalid-model',
        );
      let type = types[0]!;
      const hasBehavior = types.some((t) => this.#is(t, 'Behavior'));
      if (hasBehavior && this.#host) {
        if (types.length > 1) {
          const first = this.#host.selectFirst?.(instance.identity);
          if (!first)
            throw this.#issue(
              instance,
              'fuml-classifier-choice-required',
              'The unordered classifier set can select different Class/Behavior branches;provide locus.classifierChoices for this InstanceSpecification.',
            );
          const selected = types.find((t) => key(t.identity) === key(first));
          if (!selected)
            throw this.#issue(
              instance,
              'fuml-classifier-choice-not-member',
              'The selected first Classifier is not in this InstanceSpecification.classifier.',
              'invalid-model',
            );
          type = selected;
          (instanceEvent as { classifierChoice?: FumlValueTraceEvent['classifierChoice'] }).classifierChoice =
            {
              instance: instance.identity,
              candidates: types.map((t) => t.identity),
              selected: type.identity,
              policy: 'explicit',
            };
        }
      }
      if (this.#is(instance, 'EnumerationLiteral')) {
        if (!this.#is(type, 'Enumeration'))
          throw this.#issue(
            instance,
            'fuml-enumeration-type-required',
            'The EnumerationLiteral evaluation requires its Enumeration type.',
            'invalid-model',
          );
        return { kind: 'EnumerationValue', type: type.identity, literal: instance.identity };
      }
      const object = !this.#is(type, 'DataType');
      if (object) {
        if (
          this.#is(type, 'Behavior') &&
          !(this.#host?.supportsActivityCreation && this.#is(type, 'Activity'))
        )
          throw this.#issue(
            instance,
            'fuml-behavior-instance-unavailable',
            this.#is(type, 'OpaqueBehavior')
              ? 'OpaqueBehavior creation requires a registered primitive execution prototype;model code remains passive.'
              : 'This Behavior requires an unimplemented execution-factory visitor/profile.',
            'unsupported-capability',
          );
        if (!this.#host)
          throw this.#issue(
            instance,
            'fuml-object-instance-unavailable',
            'Class instances require an explicit NativeFumlLocusEvaluator or fumlEvaluations.locus context.',
            'unsupported-capability',
          );
      }
      if (active.has(key(instance.identity)))
        throw this.#issue(
          instance,
          object ? 'fuml-recursive-instance-value-inconclusive' : 'fuml-recursive-data-value-inconclusive',
          'Recursive InstanceSpecification expansion has no finite completed evaluation.',
        );
      active.add(key(instance.identity));
      try {
        classifiers ??= new NativeClassifierIndex(this.relations, {
          maxSteps: this.maxSteps,
          initializeWork: () => spend(instance),
        });
        const initialize = (
          features: MutableFumlFeatureValue[],
          initialTypes: readonly Node[],
          viaReference: boolean,
        ) =>
          initializeFumlStructuredValue({
            features,
            initialTypes,
            viaReference,
            object,
            context: instance,
            relations: this.relations,
            node: (id) => this.#node(id),
            is: (n, type) => this.#is(n, type),
            spend,
            call: (n, method) => call(n, trace, method),
          });
        const created = object
            ? this.#host!.create(
                types.map((t) => t.identity),
                instance.identity,
                (method) => call(instance, trace, method),
                {
                  activity: this.#is(type, 'Activity'),
                  selected: type.identity,
                  initialize: (features, targets) => {
                    initialize(
                      features,
                      targets.map((id) => this.#node(id)),
                      false,
                    );
                  },
                },
              )
            : undefined,
          features: MutableFumlFeatureValue[] = created?.featureValues ?? [],
          set = initialize(
            features,
            created?.types ? created.types.map((id) => this.#node(id)) : types,
            object,
          );
        const slots = sorted(this.relations.referenceSet(instance.identity, 'slot')),
          seen = new Set<string>();
        let slottable: Set<string> | undefined;
        for (const slotId of slots) {
          const slot = this.#node(slotId);
          spend(slot);
          const defining = this.relations.referenceSet(slot.identity, 'definingFeature');
          if (defining.length !== 1)
            throw this.#issue(
              slot,
              'fuml-slot-defining-feature-cardinality',
              'A Slot requires exactly one defining StructuralFeature.',
              'invalid-model',
            );
          const feature = defining[0]!,
            id = key(feature);
          if (seen.has(id))
            throw this.#issue(
              slot,
              'fuml-duplicate-slot-feature',
              'An InstanceSpecification cannot define two slots for the same feature.',
              'invalid-model',
            );
          seen.add(id);
          slottable ??= new Set(
            types
              .flatMap((t) => classifiers!.allSlottableFeatures(t.identity, undefined, () => spend(slot)))
              .map(key),
          );
          if (!slottable.has(id))
            throw this.#issue(
              slot,
              'fuml-slot-feature-not-slottable',
              'The slot definingFeature is not slottable for the instance classifier.',
              'invalid-model',
            );
          // fUML 1.4 §8.5.2.1 visits Slot values in their stored order and
          // omits absent runtime values while keeping each actual feature.
          const members = this.relations.referenceSet(slot.identity, 'value'),
            ordered = orderedNativeSubset({
              members,
              stored: slot.element.properties.value,
              resolve: (atom) => this.#node(atom as UmlModelReference, slot.identity.resource).identity,
              spend: () => spend(slot),
              missingOrder: () =>
                this.#issue(
                  slot,
                  'fuml-slot-value-order-inconclusive',
                  'The native ordered Slot.value sequence is not established.',
                ),
            }),
            values: FumlValue[] = [];
          for (const id_ of ordered) {
            spend(slot);
            const v = evaluate(this.#node(id_), trace, depth + 1);
            if (v !== null) values.push(v);
          }
          set(feature, values);
        }
        return created?.value ?? { kind: 'DataValue', type: type.identity, featureValues: features };
      } finally {
        active.delete(key(instance.identity));
      }
    };
    this.#consume = (id) => spend(this.#nodes.get(key(id))!);
    try {
      for (const ref of request.values) {
        const n = this.#node(ref, from),
          trace: FumlValueTraceEvent[] = [];
        let result: FumlValueEvaluation;
        if (n.element.metaclass !== 'InstanceValue') {
          const r = literal(n, trace);
          result = { ...r, trace: trace as FumlLiteralEvaluation['trace'] };
        } else {
          const value = evaluate(n, trace, 0)!;
          result = {
            format: 'inkstick.fuml-value-evaluation',
            version: 1,
            profile: 'fuml-1.4',
            status: 'evaluated',
            source: n.identity,
            environment: { builtInTypes: this.builtInTypes },
            value,
            trace,
            semantics: {
              url: fumlValueSources.sourceUrl,
              originalSha256: fumlValueSources.originalSourceSha256,
              transportSha256: fumlValueSources.transportSha256,
            },
            modelAdmission: 'unverified',
            fullFumlConformance: false,
            fullExecutor: false,
            fullModelValidation: false,
          };
        }
        output += JSON.stringify(result).length + (results.length ? 1 : 0);
        if (output > this.maxOutputCharacters)
          throw this.#issue(
            n,
            'fuml-output-budget-exhausted',
            'The serialized atomic nested batch exceeded its output-character limit.',
          );
        results.push(result);
      }
      if (output > this.maxOutputCharacters)
        throw new SemanticDataError([
          {
            severity: 'error',
            category: 'inconclusive',
            code: 'fuml-output-budget-exhausted',
            path: '/options/fumlEvaluations',
            message: 'The serialized empty batch exceeds its output-character limit.',
            hint: 'Increase maxOutputCharacters.',
          },
        ]);
      return immutableData(results);
    } finally {
      this.#consume = undefined;
    }
  }
}
