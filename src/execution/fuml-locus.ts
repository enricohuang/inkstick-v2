import { z } from 'zod';
import { initializeFumlStructuredValue, type FumlStructuredNode } from './fuml-structured.js';
import { fumlActivitySources } from './fuml-activity-sources.js';
import { fumlInvocationSources } from './fuml-invocation-sources.js';
import type { FumlValueTraceEvent } from './fuml-values.js';
import type { FumlParameterValue } from './fuml-parameters.js';
import type { FumlActivityActivationGroup } from './fuml-activity-types.js';
import { getUmlMetamodelCatalog } from '../semantic/catalog.js';
import {
  SemanticDataError,
  SemanticReferenceIndex,
  type SemanticDiagnostic,
  type UmlModelDocument,
  type UmlModelReference,
} from '../semantic/resources.js';
import type { NativeReferenceRelations } from '../semantic/relations.js';
import type { UmlModelIdentity } from '../semantic/ownership.js';
import { assertPassiveQueryData } from '../semantic/passive-query-data.js';
import { immutableData } from '../semantic/immutable.js';
import { parseFumlLiteralRequest, type FumlLocusOptions } from './fuml-literals.js';
import {
  NativeFumlValueEvaluator,
  type FumlValue,
  type FumlValueEvaluation,
  type FumlFeatureValue,
  type FumlRuntimeIdentity,
  type MutableFumlFeatureValue,
} from './fuml-values.js';
export { fumlObjectSources } from './fuml-object-sources.js';
export interface FumlObjectValue {
  readonly kind: 'Object';
  readonly identity: FumlRuntimeIdentity;
  readonly types: readonly UmlModelIdentity[];
  readonly featureValues: readonly FumlFeatureValue[];
}
export interface FumlActivityExecutionValue extends Omit<FumlObjectValue, 'kind'> {
  readonly kind: 'ActivityExecution';
  readonly context: FumlRuntimeIdentity;
  readonly parameterValues: readonly FumlParameterValue[];
  readonly activationGroup: FumlActivityActivationGroup | null;
}
export type FumlExtensionalObject = FumlObjectValue | FumlActivityExecutionValue;
export interface FumlLocusSnapshot {
  readonly format: 'inkstick.fuml-locus';
  readonly version: 1;
  readonly profile: 'fuml-1.4';
  readonly identifier: string;
  readonly extensionalValues: readonly FumlExtensionalObject[];
}
export interface FumlLocusEvaluation {
  readonly format: 'inkstick.fuml-locus-evaluation';
  readonly version: 1;
  readonly profile: 'fuml-1.4';
  readonly evaluations: readonly FumlValueEvaluation[];
  readonly locus: FumlLocusSnapshot;
  readonly modelAdmission: 'unverified';
  readonly fullInstanceValueEvaluation: false;
  readonly fullFumlConformance: false;
  readonly fullExecutor: false;
  readonly fullModelValidation: false;
}
type Environment = ConstructorParameters<typeof NativeFumlValueEvaluator>[1] & {
  readonly locus: FumlLocusOptions;
};
type StagedObject =
  | (Omit<FumlObjectValue, 'featureValues'> & { featureValues: MutableFumlFeatureValue[] })
  | (Omit<FumlActivityExecutionValue, 'featureValues'> & { featureValues: MutableFumlFeatureValue[] });
const issue = (
  code: string,
  message: string,
  category: SemanticDiagnostic['category'] = 'inconclusive',
  identity?: UmlModelIdentity,
  path = '/options/fumlEvaluations/locus',
) =>
  new SemanticDataError([
    {
      severity: 'error',
      category,
      code,
      message,
      path,
      ...(identity ? { resourceUri: identity.resource, elementId: identity.ref } : {}),
      hint: 'Use a nonempty explicit locus identifier and finite work/trace/object/output limits;an unsuccessful call commits no objects or identifiers. Behavior/profile/full execution remains required.',
    },
  ]);
/** Apply the selected fUML 1.4 Locus and factory operations to immutable snapshots. */
export class NativeFumlLocusEvaluator {
  readonly document: UmlModelDocument;
  readonly relations: NativeReferenceRelations;
  readonly identifier: string;
  readonly maxObjects: number;
  readonly maxSteps: number;
  readonly maxOutputCharacters: number;
  readonly capabilities = immutableData({
    profile: 'fuml-1.4',
    nativeVersion: '2.5.1',
    objectInstanceEvaluation: true,
    activityInstanceEvaluation: true,
    uniqueLocusIdentifiers: true,
    persistentSnapshots: true,
    atomicCalls: true,
    behaviorInstanceEvaluation: false,
    fullInstanceValueEvaluation: false,
    fullFumlConformance: false,
    fullExecutor: false,
    fullModelValidation: false,
    opaqueCodeExecution: false,
  } as const);
  #options: Environment;
  #trustedWork?: (id?: UmlModelIdentity) => void;
  #engine: NativeFumlValueEvaluator;
  #choices = new Map<string, UmlModelIdentity>();
  #objects: readonly FumlExtensionalObject[] = [];
  #counter = 0n;
  #snapshot: FumlLocusSnapshot;
  #transaction?: { objects: (FumlExtensionalObject | StagedObject)[]; counter: bigint; steps: number };
  #paths = new Map<string, string>();
  constructor(
    input: UmlModelDocument | NativeReferenceRelations,
    options: Environment,
    trustedWork?: (id?: UmlModelIdentity) => void,
  ) {
    this.#trustedWork = trustedWork;
    assertPassiveQueryData(options, 'fUML locus environment', (kind, message) =>
      issue(
        kind === 'budget' ? 'fuml-transport-budget-exhausted' : 'non-passive-fuml-request',
        message,
        kind === 'budget' ? 'inconclusive' : 'malformed-transport',
      ),
    );
    if (!options || typeof options !== 'object' || Array.isArray(options))
      throw issue(
        'invalid-fuml-locus-environment',
        'Supply a passive execution environment with explicit locus options.',
        'malformed-transport',
      );
    const { locus, ...environment } = options;
    if (locus === undefined)
      throw issue('fuml-locus-required', 'Supply locus:{identifier,maxObjects?}.', 'malformed-transport');
    const request = parseFumlLiteralRequest({ profile: environment.profile, values: [], locus });
    this.identifier = request.locus!.identifier;
    this.maxObjects = request.locus!.maxObjects ?? 1024;
    this.#engine = new NativeFumlValueEvaluator(input, environment, {
      supportsActivityCreation: true,
      selectFirst: (id) => this.#choices.get(JSON.stringify([id.resource, id.ref])),
      consumeWork: (id) => this.#spend(id),
      create: (types, context, call, factory) => {
        const transaction = this.#transaction!;
        if (transaction.objects.length >= this.maxObjects)
          throw this.#problem(
            'fuml-locus-object-budget-exhausted',
            'The complete locus exceeds its ' + this.maxObjects + '-object capacity.',
            context,
          );
        const features: MutableFumlFeatureValue[] = [],
          selected = factory?.activity ? [factory.selected] : types;
        if (factory?.activity) {
          call('ExecutionFactory.createExecution');
          call('ExecutionFactory.instantiateVisitor');
          factory.initialize(features, selected);
        }
        const identity = immutableData({
            locus: this.identifier,
            identifier: this.identifier + '#' + (++transaction.counter).toString(),
          }),
          object: StagedObject = factory?.activity
            ? {
                kind: 'ActivityExecution',
                identity,
                types: selected,
                featureValues: features,
                context: identity,
                parameterValues: [],
                activationGroup: null,
              }
            : { kind: 'Object', identity, types, featureValues: features };
        const add = () => {
          call('Locus.add');
          call('Locus.makeIdentifier');
          if (!transaction.objects.includes(object)) transaction.objects.push(object);
        };
        // The factory and InstanceValueEvaluation add the same ActivityExecution.
        // fUML 1.4 §§8.3.2.8 and 8.5.2.1 preserve one object and identifier.
        if (factory?.activity) add();
        add();
        return {
          value: { kind: 'Reference', referent: identity },
          featureValues: object.featureValues,
          types: object.types,
        };
      },
    });
    this.document = this.#engine.document;
    this.relations = this.#engine.relations;
    this.maxSteps = this.#engine.maxSteps;
    this.maxOutputCharacters = this.#engine.maxOutputCharacters;
    for (const [ri, r] of this.document.resources.entries())
      for (const [ei, e] of r.elements.entries())
        this.#paths.set(JSON.stringify([r.uri, e.id]), '/resources/' + ri + '/elements/' + ei);
    const references = new SemanticReferenceIndex(this.document),
      catalog = getUmlMetamodelCatalog('2.5.1');
    for (const choice of request.locus!.classifierChoices ?? []) {
      const resolve = (ref: UmlModelReference) => {
          const r = references.resolve(
            ref,
            this.document.resources.length === 1 ? this.document.resources[0]!.uri : undefined,
          );
          if (!r.ok) throw new SemanticDataError([r.diagnostic]);
          return r.target;
        },
        instance = resolve(choice.instance),
        first = resolve(choice.first),
        key = JSON.stringify([instance.resource, instance.ref]);
      if (this.#choices.has(key))
        throw issue(
          'fuml-duplicate-classifier-choice',
          'An InstanceSpecification has multiple configured first-classifier choices.',
          'malformed-transport',
          instance,
        );
      const element = this.document.resources
        .find((r) => r.uri === instance.resource)!
        .elements.find((e) => e.id === instance.ref)!;
      if (
        !catalog.isSubtypeOf(element.metaclass, 'InstanceSpecification') ||
        !this.relations
          .referenceSet(instance, 'classifier')
          .some((id) => id.resource === first.resource && id.ref === first.ref)
      )
        throw issue(
          'fuml-classifier-choice-not-member',
          'A first-classifier choice must select an actual classifier of an InstanceSpecification.',
          'invalid-model',
          instance,
        );
      this.#choices.set(key, first);
    }
    this.#options = immutableData(structuredClone(options));
    this.#snapshot = this.#view(this.#objects);
    Object.freeze(this);
  }
  #problem(code: string, message: string, id?: UmlModelIdentity) {
    return issue(
      code,
      message,
      'inconclusive',
      id,
      id ? this.#paths.get(JSON.stringify([id.resource, id.ref])) : undefined,
    );
  }
  #spend(id?: UmlModelIdentity) {
    this.#trustedWork?.(id);
    if (this.#transaction && ++this.#transaction.steps > this.maxSteps)
      throw this.#problem(
        'fuml-work-budget-exhausted',
        'Locus state and nested native evaluation exceeded the shared ' + this.maxSteps + '-step budget.',
        id,
      );
  }
  #view(objects: readonly FumlExtensionalObject[]): FumlLocusSnapshot {
    return immutableData({
      format: 'inkstick.fuml-locus',
      version: 1,
      profile: 'fuml-1.4',
      identifier: this.identifier,
      extensionalValues: objects,
    });
  }
  snapshot(): FumlLocusSnapshot {
    return this.#snapshot;
  }
  /** Internal/session fork:immutable committed state is shared until a child call succeeds. */
  fork(trustedWork?: (id?: UmlModelIdentity) => void): NativeFumlLocusEvaluator {
    const child = new NativeFumlLocusEvaluator(this.relations, this.#options, trustedWork);
    child.#objects = this.#objects;
    child.#counter = this.#counter;
    child.#snapshot = this.#snapshot;
    return child;
  }
  #node(reference: UmlModelReference, from?: string): FumlStructuredNode {
    const found = new SemanticReferenceIndex(this.document).resolve(
      reference,
      from ?? (this.document.resources.length === 1 ? this.document.resources[0]!.uri : undefined),
    );
    if (!found.ok) throw new SemanticDataError([found.diagnostic]);
    const r = this.document.resources.find((r) => r.uri === found.target.resource)!,
      element = r.elements.find((e) => e.id === found.target.ref)!;
    return {
      identity: found.target,
      element,
      path: this.#paths.get(JSON.stringify([found.target.resource, found.target.ref]))!,
    };
  }
  createExecution(
    behavior: UmlModelReference,
    context: FumlRuntimeIdentity | null = null,
    from?: string,
  ): {
    readonly execution: FumlActivityExecutionValue;
    readonly locus: FumlLocusSnapshot;
    readonly trace: readonly FumlValueTraceEvent[];
  } {
    assertPassiveQueryData({ behavior, context }, 'fUML factory request', (kind, message) =>
      issue(
        kind === 'budget' ? 'fuml-transport-budget-exhausted' : 'non-passive-fuml-request',
        message,
        kind === 'budget' ? 'inconclusive' : 'malformed-transport',
      ),
    );
    const type = this.#node(behavior, from),
      catalog = getUmlMetamodelCatalog('2.5.1');
    if (!catalog.isSubtypeOf(type.element.metaclass, 'Behavior'))
      throw issue(
        'fuml-factory-not-behavior',
        'The factory receiver must be a native Behavior.',
        'invalid-model',
        type.identity,
      );
    if (!catalog.isSubtypeOf(type.element.metaclass, 'Activity'))
      throw issue(
        'fuml-factory-behavior-unavailable',
        'This Behavior needs an unimplemented factory visitor or registered primitive prototype.',
        'unsupported-capability',
        type.identity,
      );
    const parsed =
      context === null
        ? null
        : z.strictObject({ locus: z.string().min(1), identifier: z.string().min(1) }).safeParse(context);
    if (parsed && !parsed.success)
      throw issue(
        'invalid-fuml-runtime-context',
        'Supply a runtime Object identity or null.',
        'malformed-transport',
        type.identity,
      );
    const ctx =
      parsed && parsed.success
        ? this.#objects.find(
            (o) => o.identity.locus === parsed.data.locus && o.identity.identifier === parsed.data.identifier,
          )
        : undefined;
    if (context !== null && !ctx)
      throw issue(
        'fuml-runtime-context-unresolved',
        'The runtime context Object is not in this locus.',
        'unresolved-resource',
        type.identity,
      );
    const staged = {
        objects: [...this.#objects] as (FumlExtensionalObject | StagedObject)[],
        counter: this.#counter,
        steps: 0,
      },
      trace: FumlValueTraceEvent[] = [];
    this.#transaction = staged;
    const call = (node: FumlStructuredNode, method: keyof typeof fumlActivitySources.methods) => {
      this.#spend(node.identity);
      if (trace.length >= this.#engine.maxTraceEvents)
        throw this.#problem(
          'fuml-trace-budget-exhausted',
          'Factory initialization exceeds the trace limit.',
          node.identity,
        );
      const source = fumlActivitySources.methods[method];
      trace.push({
        ordinal: trace.length,
        method,
        sourceMethod: source.sourceId,
        sourcePath: source.sourcePath,
        sourceBodySha256: source.bodySha256,
      });
    };
    try {
      for (const o of this.#objects) this.#spend(o.types[0]);
      if (staged.objects.length >= this.maxObjects)
        throw this.#problem(
          'fuml-locus-object-budget-exhausted',
          'The locus object capacity is exhausted.',
          type.identity,
        );
      call(type, 'ExecutionFactory.createExecution');
      call(type, 'ExecutionFactory.instantiateVisitor');
      const features: MutableFumlFeatureValue[] = [];
      initializeFumlStructuredValue({
        features,
        initialTypes: [type],
        viaReference: false,
        object: true,
        context: type,
        relations: this.relations,
        node: (id) => this.#node(id),
        is: (n, t) => catalog.isSubtypeOf(n.element.metaclass, t),
        spend: (n) => this.#spend(n.identity),
        call,
      });
      const identity = immutableData({
          locus: this.identifier,
          identifier: this.identifier + '#' + (++staged.counter).toString(),
        }),
        execution: FumlActivityExecutionValue = {
          kind: 'ActivityExecution',
          identity,
          types: [type.identity],
          featureValues: features,
          context: ctx?.identity ?? identity,
          parameterValues: [],
          activationGroup: null,
        };
      call(type, 'Locus.add');
      call(type, 'Locus.makeIdentifier');
      staged.objects.push(execution);
      const locus = this.#view(staged.objects),
        result = immutableData({ execution, locus, trace });
      if (JSON.stringify(result).length > this.maxOutputCharacters)
        throw this.#problem(
          'fuml-output-budget-exhausted',
          'Factory result and locus exceed the output limit.',
          type.identity,
        );
      this.#objects = staged.objects;
      // Commit the identifier counter with the full locus. Failed batches
      // leave it available for the next successful allocation.
      this.#counter = staged.counter;
      this.#snapshot = locus;
      return result;
    } finally {
      this.#transaction = undefined;
    }
  }
  destroyExecution(identity: FumlRuntimeIdentity): {
    readonly destroyed: {
      readonly identity: FumlRuntimeIdentity;
      readonly types: readonly never[];
      readonly locus: null;
    };
    readonly locus: FumlLocusSnapshot;
    readonly trace: readonly {
      readonly ordinal: number;
      readonly method: string;
      readonly sourceMethod: string;
      readonly sourcePath: string;
      readonly sourceBodySha256: readonly string[];
    }[];
  } {
    assertPassiveQueryData(identity, 'fUML execution identity', (kind, message) =>
      issue(
        kind === 'budget' ? 'fuml-transport-budget-exhausted' : 'non-passive-fuml-request',
        message,
        kind === 'budget' ? 'inconclusive' : 'malformed-transport',
      ),
    );
    const execution = this.#objects.find(
      (o) => o.identity.locus === identity.locus && o.identity.identifier === identity.identifier,
    );
    if (execution?.kind !== 'ActivityExecution')
      throw issue(
        'fuml-runtime-execution-unresolved',
        'Only an existing ActivityExecution created by this locus can be completed.',
        'unresolved-resource',
      );
    const staged = {
      objects: [...this.#objects] as (FumlExtensionalObject | StagedObject)[],
      counter: this.#counter,
      steps: 0,
    };
    this.#transaction = staged;
    try {
      const trace = [];
      for (const method of ['Object.destroy', 'ExtensionalValue.destroy', 'Locus.remove'] as const) {
        this.#spend(execution.types[0]);
        const source = fumlInvocationSources.methods[method];
        trace.push({
          ordinal: trace.length,
          method,
          sourceMethod: source.sourceId,
          sourcePath: source.sourcePath,
          sourceBodySha256: source.bodySha256,
        });
      }
      for (let i = 0; i < staged.objects.length; i++) {
        this.#spend(staged.objects[i]!.types[0]);
        if (staged.objects[i] === execution) {
          staged.objects.splice(i, 1);
          break;
        }
      }
      const locus = this.#view(staged.objects),
        result = immutableData({
          destroyed: { identity: execution.identity, types: [] as never[], locus: null },
          locus,
          trace,
        });
      if (JSON.stringify(result).length > this.maxOutputCharacters)
        throw this.#problem(
          'fuml-output-budget-exhausted',
          'Completion result and retained locus exceed the output limit.',
        );
      this.#objects = staged.objects;
      this.#snapshot = locus;
      return result;
    } finally {
      this.#transaction = undefined;
    }
  }
  evaluate(reference: UmlModelReference, fromResourceUri?: string): FumlLocusEvaluation {
    return this.evaluateMany([reference], fromResourceUri);
  }
  evaluateMany(references: readonly UmlModelReference[], fromResourceUri?: string): FumlLocusEvaluation {
    const staged = {
      objects: [...this.#objects] as (FumlExtensionalObject | StagedObject)[],
      counter: this.#counter,
      steps: 0,
    };
    this.#transaction = staged;
    try {
      for (const object of this.#objects) this.#spend(object.types[0]);
      const evaluations = this.#engine.evaluateMany(references, fromResourceUri);
      // Charge retained and newly created state as part of the same finite call.
      for (const object of staged.objects) {
        this.#spend(object.types[0]);
        const features = [...object.featureValues];
        while (features.length) {
          const feature = features.pop()!;
          this.#spend(feature.feature);
          const values: FumlValue[] = [...feature.values];
          while (values.length) {
            const value = values.pop()!;
            this.#spend(feature.feature);
            if (value.kind === 'DataValue') features.push(...value.featureValues);
          }
        }
      }
      const locus = this.#view(staged.objects),
        result: FumlLocusEvaluation = immutableData({
          format: 'inkstick.fuml-locus-evaluation',
          version: 1,
          profile: 'fuml-1.4',
          evaluations,
          locus,
          modelAdmission: 'unverified',
          fullInstanceValueEvaluation: false,
          fullFumlConformance: false,
          fullExecutor: false,
          fullModelValidation: false,
        });
      if (JSON.stringify(result).length > this.maxOutputCharacters)
        throw this.#problem(
          'fuml-output-budget-exhausted',
          'The complete result and locus snapshot exceed the output-character limit.',
        );
      this.#objects = staged.objects;
      // Commit the identifier counter with the full locus. Failed batches
      // leave it available for the next successful allocation.
      this.#counter = staged.counter;
      this.#snapshot = locus;
      return result;
    } finally {
      this.#transaction = undefined;
    }
  }
}
