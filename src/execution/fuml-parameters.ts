import { z } from 'zod';
import { NativeFumlLiteralEvaluator } from './fuml-literals.js';
import type { FumlValue, FumlFeatureValue } from './fuml-values.js';
import { fumlParameterSources } from './fuml-parameter-sources.js';
import { getUmlMetamodelCatalog } from '../semantic/catalog.js';
import { nativeDefault } from '../semantic/defaults.js';
import { immutableData } from '../semantic/immutable.js';
import { assertPassiveQueryData } from '../semantic/passive-query-data.js';
import {
  SemanticDataError,
  SemanticReferenceIndex,
  semanticReferenceSchema,
  type SemanticDiagnostic,
  type UmlModelDocument,
  type UmlModelReference,
  type UmlModelElement,
} from '../semantic/resources.js';
import type { NativeReferenceRelations } from '../semantic/relations.js';
import type { UmlModelIdentity } from '../semantic/ownership.js';
export { fumlParameterSources } from './fuml-parameter-sources.js';
export interface FumlParameterValue {
  readonly parameter: UmlModelIdentity;
  readonly values: readonly FumlValue[];
}
export type FumlParameterCommand =
  | { readonly op: 'set'; readonly parameter: UmlModelReference; readonly values: readonly FumlValue[] }
  | { readonly op: 'get' | 'copy'; readonly parameter: UmlModelReference }
  | { readonly op: 'outputs' };
export interface FumlParameterSnapshot {
  readonly format: 'inkstick.fuml-execution-parameters';
  readonly version: 1;
  readonly profile: 'fuml-1.4';
  readonly parameterValues: readonly FumlParameterValue[];
}
export type FumlParameterMethod = keyof typeof fumlParameterSources.methods;
export interface FumlParameterTraceEvent {
  readonly ordinal: number;
  readonly method: FumlParameterMethod;
  readonly sourceMethod: string;
  readonly sourcePath: string;
  readonly sourceBodySha256: readonly string[];
}
export type FumlParameterOutcome =
  | { readonly op: 'set' | 'get' | 'copy'; readonly value: FumlParameterValue | null }
  | { readonly op: 'outputs'; readonly value: readonly FumlParameterValue[] };
export interface FumlParameterOperations {
  readonly format: 'inkstick.fuml-parameter-operations';
  readonly version: 1;
  readonly profile: 'fuml-1.4';
  readonly results: readonly FumlParameterOutcome[];
  readonly snapshot: FumlParameterSnapshot;
  readonly trace: readonly FumlParameterTraceEvent[];
  readonly semantics: {
    readonly url: string;
    readonly originalSha256: string;
    readonly transportSha256: string;
  };
  readonly modelAdmission: 'unverified';
  readonly fullExecutor: false;
  readonly fullFumlConformance: false;
  readonly fullModelValidation: false;
}
export interface FumlParameterHost {
  readonly consumeWork?: () => void;
  readonly onTrace?: (event: FumlParameterTraceEvent) => void;
  readonly preserveFrozenValueIdentity?: boolean;
}
type Environment = Omit<ConstructorParameters<typeof NativeFumlLiteralEvaluator>[1], 'builtInTypes'>;
interface Node {
  identity: UmlModelIdentity;
  element: UmlModelElement;
  path: string;
}
const key = (id: UmlModelIdentity) => JSON.stringify([id.resource, id.ref]),
  idSchema = z.strictObject({ resource: z.string().min(1), ref: z.string().min(1) }),
  runtimeSchema = z.strictObject({ locus: z.string().min(1).max(1024), identifier: z.string().min(1) });
const commandSchema = z.discriminatedUnion('op', [
  z.strictObject({ op: z.literal('set'), parameter: semanticReferenceSchema, values: z.array(z.unknown()) }),
  z.strictObject({ op: z.literal('get'), parameter: semanticReferenceSchema }),
  z.strictObject({ op: z.literal('copy'), parameter: semanticReferenceSchema }),
  z.strictObject({ op: z.literal('outputs') }),
]);
const primitiveKinds = [
  'BooleanValue',
  'IntegerValue',
  'RealValue',
  'StringValue',
  'UnlimitedNaturalValue',
] as const;
const issue = (
  code: string,
  message: string,
  category: SemanticDiagnostic['category'] = 'malformed-transport',
  node?: Node,
) =>
  new SemanticDataError([
    {
      severity: 'error',
      category,
      code,
      message,
      path: node?.path ?? '/fumlParameters',
      ...(node ? { resourceUri: node.identity.resource, elementId: node.identity.ref } : {}),
      hint: 'Supply passive typed Values and native Parameter references. Each call is atomic and bounded. This backend service does not admit a complete invocation,Behavior model or heap.',
    },
  ]);
/** fUML 1.4 §§8.8.2.7 and 8.8.2.13 define these Execution and ParameterValue operations. */
export class NativeFumlExecutionParameters {
  readonly document: UmlModelDocument;
  readonly relations: NativeReferenceRelations;
  readonly maxSteps: number;
  readonly maxTraceEvents: number;
  readonly maxOutputCharacters: number;
  readonly capabilities = immutableData({
    profile: 'fuml-1.4',
    nativeVersion: '2.5.1',
    parameterLookup: true,
    parameterReplacement: true,
    outputParameterFiltering: true,
    parameterValueCopy: true,
    atomicCalls: true,
    immutableSnapshots: true,
    collectionIterationPolicy: 'insertion',
    nativeCollectionOrder: false,
    fullInvocationAdmission: false,
    heapReferenceAdmission: false,
    activityExecution: false,
    fullExecutor: false,
    fullFumlConformance: false,
    fullModelValidation: false,
    opaqueCodeExecution: false,
  } as const);
  #host?: FumlParameterHost;
  #references: SemanticReferenceIndex;
  #catalog = getUmlMetamodelCatalog('2.5.1');
  #nodes = new Map<string, Node>();
  #snapshot: FumlParameterSnapshot;
  constructor(
    input: UmlModelDocument | NativeReferenceRelations,
    options: Environment,
    trustedHost?: FumlParameterHost,
  ) {
    this.#host = trustedHost;
    const engine = new NativeFumlLiteralEvaluator(input, options);
    this.document = engine.document;
    this.relations = engine.relations;
    this.maxSteps = engine.maxSteps;
    this.maxTraceEvents = engine.maxTraceEvents;
    this.maxOutputCharacters = engine.maxOutputCharacters;
    this.#references = new SemanticReferenceIndex(this.document);
    for (const [ri, r] of this.document.resources.entries())
      for (const [ei, element] of r.elements.entries()) {
        const identity = { resource: r.uri, ref: element.id };
        this.#nodes.set(key(identity), { identity, element, path: '/resources/' + ri + '/elements/' + ei });
      }
    this.#snapshot = this.#view([]);
    Object.freeze(this);
  }
  #view(parameterValues: readonly FumlParameterValue[]): FumlParameterSnapshot {
    return immutableData({
      format: 'inkstick.fuml-execution-parameters',
      version: 1,
      profile: 'fuml-1.4',
      parameterValues,
    });
  }
  #node(ref: UmlModelReference, from?: string): Node {
    const r = this.#references.resolve(
      ref,
      from ?? (this.document.resources.length === 1 ? this.document.resources[0]!.uri : undefined),
    );
    if (!r.ok) throw new SemanticDataError([r.diagnostic]);
    return this.#nodes.get(key(r.target))!;
  }
  snapshot(): FumlParameterSnapshot {
    return this.#snapshot;
  }
  setParameterValue(
    parameter: UmlModelReference,
    values: readonly FumlValue[],
    from?: string,
  ): FumlParameterOperations {
    return this.apply([{ op: 'set', parameter, values }], from);
  }
  getParameterValue(parameter: UmlModelReference, from?: string): FumlParameterOperations {
    return this.apply([{ op: 'get', parameter }], from);
  }
  getOutputParameterValues(): FumlParameterOperations {
    return this.apply([{ op: 'outputs' }]);
  }
  copyParameterValue(parameter: UmlModelReference, from?: string): FumlParameterOperations {
    return this.apply([{ op: 'copy', parameter }], from);
  }
  apply(input: readonly FumlParameterCommand[], from?: string): FumlParameterOperations {
    assertPassiveQueryData(
      input,
      'fUML parameter commands',
      (kind, message) =>
        issue(
          kind === 'budget' ? 'fuml-transport-budget-exhausted' : 'non-passive-fuml-parameters',
          message,
          kind === 'budget' ? 'inconclusive' : 'malformed-transport',
        ),
      { maxDepth: 64 },
    );
    if (!Array.isArray(input) || input.length > 64)
      throw issue(
        'fuml-parameter-command-limit',
        'Supply at most64 passive parameter operations.',
        'inconclusive',
      );
    let steps = 0;
    const trace: FumlParameterTraceEvent[] = [],
      results: FumlParameterOutcome[] = [],
      state = this.#snapshot.parameterValues.map((p) => ({ ...p }));
    const spend = (node?: Node) => {
      this.#host?.consumeWork?.();
      if (++steps > this.maxSteps)
        throw issue(
          'fuml-work-budget-exhausted',
          'Parameter state,validation and copying exceeded the shared ' + this.maxSteps + '-step budget.',
          'inconclusive',
          node,
        );
    };
    const call = (method: FumlParameterMethod) => {
      spend();
      if (trace.length >= this.maxTraceEvents)
        throw issue(
          'fuml-trace-budget-exhausted',
          'Parameter operations exceeded their shared trace-event budget.',
          'inconclusive',
        );
      const source = fumlParameterSources.methods[method];
      const event = {
        ordinal: trace.length,
        method,
        sourceMethod: source.sourceId,
        sourcePath: source.sourcePath,
        sourceBodySha256: source.bodySha256,
      };
      trace.push(event);
      this.#host?.onTrace?.(event);
    };
    const typed = (ref: UmlModelReference, type: string) => {
      const n = this.#node(ref, from);
      spend(n);
      if (!this.#catalog.isSubtypeOf(n.element.metaclass, type))
        throw issue(
          'fuml-parameter-value-type',
          'Expected a native ' + type + ',found ' + n.element.metaclass + '.',
          'invalid-model',
          n,
        );
      return n.identity;
    };
    // The fUML parameter collections use unique runtime object membership.
    // Within one command, repeated DTO identity denotes the same Value instance.
    const admit = (raw: unknown, memo: Map<object, FumlValue>, depth = 0): FumlValue => {
      spend();
      if (depth > 32)
        throw issue(
          'fuml-value-depth-exhausted',
          'Runtime Value expansion exceeded32levels.',
          'inconclusive',
        );
      if (!raw || typeof raw !== 'object' || Array.isArray(raw))
        throw issue(
          'invalid-fuml-runtime-value',
          'Supply an actual typed Value;null represents absence and is not a Value.',
        );
      const old = memo.get(raw);
      if (old) return old;
      const r = raw as Record<string, unknown>,
        kind = r.kind;
      let out: FumlValue;
      if (primitiveKinds.includes(kind as (typeof primitiveKinds)[number])) {
        const parsed = z
          .strictObject({
            kind: z.enum(primitiveKinds),
            type: idSchema,
            value: kind === 'BooleanValue' ? z.boolean() : z.string(),
          })
          .safeParse(raw);
        if (!parsed.success)
          throw issue(
            'invalid-fuml-runtime-value',
            'Primitive Values require exact passive scalar/type fields.',
          );
        const p = parsed.data;
        typed(p.type, 'PrimitiveType');
        if (
          (p.kind === 'IntegerValue' && !/^-?(0|[1-9]\d*)$/.test(String(p.value))) ||
          (p.kind === 'UnlimitedNaturalValue' &&
            p.value !== '*' &&
            !/^(0|[1-9]\d*)$/.test(String(p.value))) ||
          (p.kind === 'RealValue' && !/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(String(p.value)))
        )
          throw issue(
            'invalid-fuml-runtime-value',
            'Numeric Values require an exact finite decimal lexeme (or UnlimitedNatural *).',
          );
        out = p as FumlValue;
      } else if (kind === 'Reference') {
        const p = z.strictObject({ kind: z.literal('Reference'), referent: runtimeSchema }).safeParse(raw);
        if (!p.success)
          throw issue(
            'invalid-fuml-runtime-value',
            'A Reference requires a qualified runtime referent identity.',
          );
        out = p.data;
      } else if (kind === 'EnumerationValue') {
        const p = z
          .strictObject({ kind: z.literal('EnumerationValue'), type: idSchema, literal: idSchema })
          .safeParse(raw);
        if (!p.success)
          throw issue(
            'invalid-fuml-runtime-value',
            'EnumerationValue requires exact type and literal identities.',
          );
        typed(p.data.type, 'Enumeration');
        typed(p.data.literal, 'EnumerationLiteral');
        if (
          !this.relations
            .referenceSet(p.data.literal, 'classifier')
            .some((id) => key(id) === key(p.data.type))
        )
          throw issue(
            'fuml-enumeration-type-required',
            'Enumeration literal must belong to its declared Enumeration.',
            'invalid-model',
            this.#node(p.data.literal),
          );
        out = p.data;
      } else if (kind === 'DataValue') {
        const p = z
          .strictObject({ kind: z.literal('DataValue'), type: idSchema, featureValues: z.array(z.unknown()) })
          .safeParse(raw);
        if (!p.success)
          throw issue('invalid-fuml-runtime-value', 'DataValue requires a type and feature values.');
        typed(p.data.type, 'DataType');
        const features: FumlFeatureValue[] = [],
          seen = new Set<object>();
        for (const f of p.data.featureValues) {
          spend();
          if (f && typeof f === 'object' && seen.has(f)) continue;
          const q = z
            .strictObject({
              feature: idSchema,
              position: z.string().regex(/^-?(0|[1-9]\d*)$/),
              values: z.array(z.unknown()),
            })
            .safeParse(f);
          if (!q.success)
            throw issue(
              'invalid-fuml-runtime-value',
              'FeatureValue requires exact feature,position and ordered values.',
            );
          seen.add(f as object);
          typed(q.data.feature, 'StructuralFeature');
          features.push({
            feature: q.data.feature,
            position: q.data.position,
            values: q.data.values.map((v) => admit(v, memo, depth + 1)),
          });
        }
        out = { kind: 'DataValue', type: p.data.type, featureValues: features };
      } else
        throw issue(
          'fuml-runtime-value-unavailable',
          'Runtime Value kind ' + String(kind) + ' is not supported.',
          'unsupported-capability',
        );
      memo.set(raw, out);
      return out;
    };
    const get = (parameter: UmlModelIdentity) => {
      call('Execution.getParameterValue');
      for (const p of state) {
        spend();
        if (key(p.parameter) === key(parameter)) return p;
      }
      return null;
    };
    const copy = (value: FumlValue): FumlValue => {
      spend();
      if (value.kind === 'DataValue') {
        call('DataValue.copy');
        call('CompoundValue.copy');
        call('Value.copy');
        call('DataValue.new_');
        return {
          kind: 'DataValue',
          type: value.type,
          featureValues: value.featureValues.map((f) => {
            call('FeatureValue.copy');
            return { feature: f.feature, position: f.position, values: f.values.map(copy) };
          }),
        };
      }
      if (value.kind === 'Reference') {
        call('Reference.copy');
        call('Value.copy');
        call('Reference.new_');
        return { kind: 'Reference', referent: value.referent };
      }
      if (value.kind === 'EnumerationValue') {
        call('EnumerationValue.copy');
        call('Value.copy');
        call('EnumerationValue.new_');
        return { ...value };
      }
      call((value.kind + '.copy') as FumlParameterMethod);
      call('PrimitiveValue.copy');
      call('Value.copy');
      call((value.kind + '.new_') as FumlParameterMethod);
      return { ...value };
    };
    // Existing state participates in this call's bound even for an empty request.
    for (const p of state) {
      spend();
      for (const v of p.values) admit(v, new Map());
    }
    for (const raw of input) {
      spend();
      const p = commandSchema.safeParse(raw);
      if (!p.success)
        throw issue(
          'invalid-fuml-parameter-command',
          'Use set/get/copy with a Parameter reference,or outputs without other fields.',
        );
      const c = p.data;
      if (c.op === 'outputs') {
        call('Execution.getOutputParameterValues');
        const outputs: FumlParameterValue[] = [];
        for (const pv of state) {
          const n = this.#node(pv.parameter);
          spend(n);
          const direction =
            n.element.properties.direction?.[0] ??
            nativeDefault(this.#catalog.property(n.element.metaclass, 'direction'), this.#catalog);
          // fUML 1.4 §8.8.2.7 selects inout, out and return ParameterValues.
          if (['inout', 'out', 'return'].includes(String(direction))) outputs.push({ ...pv });
        }
        results.push({ op: c.op, value: outputs });
        continue;
      }
      const parameter = typed(c.parameter, 'Parameter');
      if (c.op === 'set') {
        const memo = new Map<object, FumlValue>(),
          seen = new Set<object>(),
          values: FumlValue[] = [];
        for (const rawValue of c.values) {
          spend();
          if (rawValue && typeof rawValue === 'object' && seen.has(rawValue)) continue;
          const v = admit(rawValue, memo);
          seen.add(rawValue as object);
          if (this.#host?.preserveFrozenValueIdentity) {
            if (!Object.isFrozen(rawValue))
              throw issue(
                'fuml-trusted-value-not-frozen',
                'Trusted internal Values must already be immutable.',
              );
            values.push(rawValue as FumlValue);
          } else values.push(v);
        }
        call('Execution.setParameterValue');
        const existing = get(parameter);
        if (existing) existing.values = values;
        else state.push({ parameter, values });
        results.push({ op: 'set', value: { parameter, values } });
      } else {
        const existing = get(parameter);
        if (c.op === 'get') results.push({ op: 'get', value: existing ? { ...existing } : null });
        else {
          if (existing) call('ParameterValue.copy');
          results.push({
            op: 'copy',
            value: existing ? { parameter: existing.parameter, values: existing.values.map(copy) } : null,
          });
        }
      }
    }
    const snapshot = this.#view(state),
      result: FumlParameterOperations = immutableData({
        format: 'inkstick.fuml-parameter-operations',
        version: 1,
        profile: 'fuml-1.4',
        results,
        snapshot,
        trace,
        semantics: {
          url: fumlParameterSources.sourceUrl,
          originalSha256: fumlParameterSources.originalSourceSha256,
          transportSha256: fumlParameterSources.transportSha256,
        },
        modelAdmission: 'unverified',
        fullExecutor: false,
        fullFumlConformance: false,
        fullModelValidation: false,
      });
    if (JSON.stringify(result).length > this.maxOutputCharacters)
      throw issue(
        'fuml-output-budget-exhausted',
        'Complete parameter results,state and trace exceed the output-character budget.',
        'inconclusive',
      );
    // Publish only after the complete result, trace and snapshot fit the budget.
    this.#snapshot = snapshot;
    return result;
  }
}
