import { z } from 'zod';
import { assertPassiveQueryData } from '../semantic/passive-query-data.js';
import { NativeReferenceRelations } from '../semantic/relations.js';
import { NativeStoredPropertyIndex } from '../semantic/properties.js';
import { getUmlMetamodelCatalog, type UmlMetamodelCatalog } from '../semantic/catalog.js';
import {
  NativeValueSpecificationIndex,
  type NativeValueQueryName,
} from '../semantic/value-specifications.js';
import { immutableData } from '../semantic/immutable.js';
import {
  parseUmlModelJson,
  readSemanticJson,
  semanticReferenceSchema,
  SemanticReferenceIndex,
  SemanticDataError,
  type SemanticDiagnostic,
  type UmlModelDocument,
  type UmlModelElement,
  type UmlModelReference,
} from '../semantic/resources.js';
import type { UmlModelIdentity } from '../semantic/ownership.js';
import { fumlLiteralSources } from './fuml-literal-sources.js';
export { fumlLiteralSources } from './fuml-literal-sources.js';
const problem = (
  code: string,
  message: string,
  path = '/options/fumlEvaluations',
  category: SemanticDiagnostic['category'] = 'malformed-transport',
) =>
  new SemanticDataError([
    {
      severity: 'error',
      category,
      code,
      path,
      message,
      hint:
        category === 'inconclusive'
          ? 'Supply the required primitive value/type or increase finite work/trace/output limits;no partial evaluation batch is returned.'
          : 'Use the explicit fuml-1.4profile,native251model and passive literal/type references;opaque code remains data.',
    },
  ]);
const positive = z.number().int().min(1).max(Number.MAX_SAFE_INTEGER),
  environmentSchema = z.strictObject({
    profile: z.string().min(1),
    builtInTypes: z.array(semanticReferenceSchema).optional(),
    maxTraceEvents: positive.optional(),
    maxOutputCharacters: positive.optional(),
  });
const classifierChoiceSchema = z.strictObject({
  instance: semanticReferenceSchema,
  first: semanticReferenceSchema,
});
const locusSchema = z.strictObject({
  classifierChoices: z.array(classifierChoiceSchema).max(64).optional(),
  identifier: z.string().min(1).max(1024),
  maxObjects: positive.optional(),
});
export const fumlLiteralRequestSchema = environmentSchema.extend({
  values: z.array(semanticReferenceSchema),
  locus: locusSchema.optional(),
});
export interface FumlClassifierChoice {
  readonly instance: UmlModelReference;
  readonly first: UmlModelReference;
}
export interface FumlLocusOptions {
  readonly classifierChoices?: readonly FumlClassifierChoice[];
  readonly identifier: string;
  readonly maxObjects?: number;
}
export interface FumlLiteralRequest {
  readonly profile: 'fuml-1.4';
  readonly locus?: FumlLocusOptions;
  readonly builtInTypes?: readonly UmlModelReference[];
  readonly values: readonly UmlModelReference[];
  readonly maxTraceEvents?: number;
  readonly maxOutputCharacters?: number;
}
function passive(input: unknown) {
  assertPassiveQueryData(input, 'fUML evaluation', (kind, message) =>
    problem(
      kind === 'budget' ? 'fuml-transport-budget-exhausted' : 'non-passive-fuml-request',
      message,
      '/options/fumlEvaluations',
      kind === 'budget' ? 'inconclusive' : 'malformed-transport',
    ),
  );
}
function profile(name: string) {
  if (name !== 'fuml-1.4')
    throw problem(
      'fuml-profile-unavailable',
      'Execution profile ' + name + ' is unavailable;no version fallback is applied.',
      '/options/fumlEvaluations/profile',
      'unsupported-capability',
    );
}
function limits(builtins: readonly unknown[], values?: readonly unknown[]) {
  if (builtins.length > 64 || (values && values.length > 64))
    throw problem(
      'fuml-request-limit',
      'At most64configured built-in references and64literal evaluations are allowed per atomic batch.',
      '/options/fumlEvaluations',
      'inconclusive',
    );
}
export function parseFumlLiteralRequest(input: unknown): FumlLiteralRequest {
  const data = readSemanticJson(input);
  passive(data);
  const parsed = fumlLiteralRequestSchema.safeParse(data);
  if (!parsed.success)
    throw problem(
      'invalid-fuml-request',
      'Supply {profile:"fuml-1.4",builtInTypes?:references,values:references,maxTraceEvents?,maxOutputCharacters?,locus?:{identifier,maxObjects?}}.',
    );
  profile(parsed.data.profile);
  limits(parsed.data.builtInTypes ?? [], parsed.data.values);
  return immutableData(parsed.data as FumlLiteralRequest);
}
export type FumlPrimitiveValue =
  | { readonly kind: 'BooleanValue'; readonly type: UmlModelIdentity; readonly value: boolean }
  | {
      readonly kind: 'IntegerValue' | 'RealValue' | 'StringValue' | 'UnlimitedNaturalValue';
      readonly type: UmlModelIdentity;
      readonly value: string;
    };
export type FumlLiteralMethod = keyof typeof fumlLiteralSources.methods;
export interface FumlLiteralTraceEvent {
  readonly ordinal: number;
  readonly method: FumlLiteralMethod;
  readonly sourceMethod: string;
  readonly sourcePath: string;
  readonly sourceBodySha256: readonly string[];
}
export interface FumlLiteralEvaluation {
  readonly format: 'inkstick.fuml-literal-evaluation';
  readonly version: 1;
  readonly profile: 'fuml-1.4';
  readonly status: 'evaluated';
  readonly source: UmlModelIdentity;
  readonly environment: { readonly builtInTypes: readonly UmlModelIdentity[] };
  readonly value: FumlPrimitiveValue | null;
  readonly trace: readonly FumlLiteralTraceEvent[];
  readonly semantics: {
    readonly url: string;
    readonly originalSha256: string;
    readonly transportSha256: string;
  };
  readonly modelAdmission: 'unverified';
  readonly fullFumlConformance: false;
  readonly fullExecutor: false;
  readonly fullModelValidation: false;
}
interface Node {
  identity: UmlModelIdentity;
  element: UmlModelElement;
  path: string;
}
const key = (id: UmlModelIdentity) => JSON.stringify([id.resource, id.ref]);
const literalKinds = {
  LiteralBoolean: ['Boolean', 'booleanValue'],
  LiteralInteger: ['Integer', 'integerValue'],
  LiteralReal: ['Real', 'realValue'],
  LiteralString: ['String', 'stringValue'],
  LiteralUnlimitedNatural: ['UnlimitedNatural', 'unlimitedValue'],
  LiteralNull: ['', 'isNull'],
} as const;
/**
 * Map the literal visitors of fUML 1.4 §8.4.2 to native exact-value queries.
 * Calls are recorded with their identities in the normative Semantics model.
 */
export class NativeFumlLiteralEvaluator {
  readonly document: UmlModelDocument;
  readonly relations: NativeReferenceRelations;
  readonly builtInTypes: readonly UmlModelIdentity[];
  readonly maxSteps: number;
  readonly maxTraceEvents: number;
  readonly maxOutputCharacters: number;
  readonly capabilities = immutableData({
    profile: 'fuml-1.4',
    nativeVersion: '2.5.1',
    literalKinds: Object.keys(literalKinds),
    exactNumericTransport: true,
    atomicBatches: true,
    opaqueCodeExecution: false,
    instanceValueEvaluation: false,
    fullExecutor: false,
    fullFumlConformance: false,
    fullModelValidation: false,
  } as const);
  #trustedWork?: (identity: UmlModelIdentity) => void;
  #catalog: UmlMetamodelCatalog;
  #references: SemanticReferenceIndex;
  #nodes = new Map<string, Node>();
  #builtins: readonly Node[];
  constructor(
    input: UmlModelDocument | NativeReferenceRelations,
    options: {
      readonly profile: string;
      readonly builtInTypes?: readonly UmlModelReference[];
      readonly maxSteps?: number;
      readonly maxReferenceFacts?: number;
      readonly maxTraceEvents?: number;
      readonly maxOutputCharacters?: number;
    },
    trustedWork?: (identity: UmlModelIdentity) => void,
  ) {
    this.#trustedWork = trustedWork;
    passive(options);
    const parsed = environmentSchema
      .extend({ maxSteps: positive.optional(), maxReferenceFacts: positive.optional() })
      .safeParse(options);
    if (!parsed.success)
      throw problem(
        'invalid-fuml-environment',
        'Supply a profile and finite positive environment limits with passive built-in type references.',
      );
    const o = parsed.data;
    profile(o.profile);
    limits(o.builtInTypes ?? []);
    this.maxSteps = o.maxSteps ?? 100000;
    this.maxTraceEvents = o.maxTraceEvents ?? 1024;
    this.maxOutputCharacters = o.maxOutputCharacters ?? 1000000;
    this.document = input instanceof NativeReferenceRelations ? input.document : parseUmlModelJson(input);
    if (this.document.umlVersion !== '2.5.1')
      throw problem(
        'fuml-native-version-unavailable',
        'The pinned fUML1.4adapter requires native UML2.5.1;no model migration is implicit.',
        '/umlVersion',
        'unsupported-capability',
      );
    this.relations =
      input instanceof NativeReferenceRelations
        ? input
        : new NativeReferenceRelations(this.document, { maxFacts: o.maxReferenceFacts });
    new NativeStoredPropertyIndex(this.document).assertStoredProperties();
    this.#catalog = getUmlMetamodelCatalog('2.5.1');
    this.#references = new SemanticReferenceIndex(this.document);
    for (const [ri, r] of this.document.resources.entries())
      for (const [ei, element] of r.elements.entries()) {
        const identity = immutableData({ resource: r.uri, ref: element.id });
        this.#nodes.set(key(identity), { identity, element, path: '/resources/' + ri + '/elements/' + ei });
      }
    this.#builtins = (o.builtInTypes ?? []).map((r) => {
      const n = this.#node(r);
      if (!this.#catalog.isSubtypeOf(n.element.metaclass, 'PrimitiveType'))
        throw this.#issue(
          n,
          'fuml-non-primitive-built-in',
          'Configured built-in types must be native PrimitiveTypes.',
          'unsupported-capability',
        );
      return n;
    });
    this.builtInTypes = immutableData(this.#builtins.map((n) => n.identity));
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
        hint: 'Use explicit native literal/PrimitiveType facts and configured built-in references;no full model admission or behavior execution is inferred.',
      },
    ]);
  }
  evaluate(ref: UmlModelReference, from?: string): FumlLiteralEvaluation {
    return this.evaluateMany([ref], from)[0]!;
  }
  evaluateMany(input: readonly UmlModelReference[], from?: string): readonly FumlLiteralEvaluation[] {
    passive(input);
    const parsed = z.array(semanticReferenceSchema).safeParse(input);
    if (!parsed.success)
      throw problem('invalid-fuml-value-references', 'Supply a passive array of native value references.');
    limits(this.builtInTypes, parsed.data);
    let steps = 0,
      events = 0,
      output = 2;
    const spend = (n: Node) => {
      this.#trustedWork?.(n.identity);
      if (++steps > this.maxSteps)
        throw this.#issue(
          n,
          'fuml-work-budget-exhausted',
          'Literal evaluation and reused native queries exceeded the shared ' +
            this.maxSteps +
            '-step budget.',
        );
    };
    if (output > this.maxOutputCharacters)
      throw problem(
        'fuml-output-budget-exhausted',
        'The serialized batch exceeds its output-character budget.',
        '/options/fumlEvaluations',
        'inconclusive',
      );
    const values = new NativeValueSpecificationIndex(this.relations, {
        maxSteps: this.maxSteps,
        maxStringLength: this.maxOutputCharacters,
        consumeWork: (id) => spend(this.#nodes.get(key(id))!),
      }),
      results: FumlLiteralEvaluation[] = [];
    for (const ref of parsed.data) {
      const n = this.#node(ref, from);
      spend(n);
      if (!this.#catalog.isSubtypeOf(n.element.metaclass, 'ValueSpecification'))
        throw this.#issue(
          n,
          'fuml-not-a-value-specification',
          'The evaluation receiver must be a native ValueSpecification.',
          'invalid-model',
        );
      const kind = n.element.metaclass as keyof typeof literalKinds,
        definition = literalKinds[kind];
      if (!definition)
        throw this.#issue(
          n,
          'fuml-value-evaluation-unavailable',
          'The ' + n.element.metaclass + ' evaluation is not implemented by this literal evaluator.',
          'unsupported-capability',
        );
      const trace: FumlLiteralTraceEvent[] = [];
      const call = (method: FumlLiteralMethod) => {
        spend(n);
        if (++events > this.maxTraceEvents)
          throw this.#issue(
            n,
            'fuml-trace-budget-exhausted',
            'The atomic literal batch exceeded its shared trace-event limit.',
          );
        const source = fumlLiteralSources.methods[method];
        trace.push({
          ordinal: events - 1,
          method,
          sourceMethod: source.sourceId,
          sourcePath: source.sourcePath,
          sourceBodySha256: source.bodySha256,
        });
      };
      call('Executor.evaluate');
      call('ExecutionFactory.createEvaluation');
      call('ExecutionFactory.instantiateVisitor');
      call((kind + 'Evaluation.evaluate') as FumlLiteralMethod);
      let value: FumlPrimitiveValue | null = null;
      // LiteralNullEvaluation returns the absence of a Value in fUML 1.4
      // §8.4.2.5. It has no PrimitiveType lookup.
      if (kind !== 'LiteralNull') {
        call('LiteralEvaluation.getType');
        spend(n);
        const types = this.relations.referenceSet(n.identity, 'type');
        if (types.length > 1)
          throw this.#issue(
            n,
            'fuml-literal-type-cardinality',
            'A native literal has multiple Types.',
            'invalid-model',
          );
        let type = types[0] ? this.#node(types[0]) : undefined;
        if (type) {
          spend(type);
          if (!this.#catalog.isSubtypeOf(type.element.metaclass, 'PrimitiveType'))
            throw this.#issue(
              n,
              'fuml-non-primitive-literal-type',
              'The selected fUML literal type cast requires a PrimitiveType.',
              'unsupported-capability',
            );
        } else {
          // LiteralEvaluation.getType in fUML 1.4 §8.4.2.3 prefers the
          // established Type. The factory fallback uses the first exact
          // name in its ordered builtInTypes list.
          call('ExecutionFactory.getBuiltInType');
          for (const candidate of this.#builtins) {
            spend(candidate);
            const name = candidate.element.properties.name?.[0];
            if (typeof name !== 'string')
              throw this.#issue(
                candidate,
                'fuml-built-in-name-inconclusive',
                'The source String.equals call has no name context for this configured PrimitiveType;no later match is inferred.',
              );
            if (name === definition[0]) {
              type = candidate;
              break;
            }
          }
        }
        if (!type)
          throw this.#issue(
            n,
            'fuml-built-in-type-unavailable',
            'No configured PrimitiveType supplies ' + definition[0] + ' for this untyped literal.',
          );
        const scalar = values.query(n.identity, definition[1] as NativeValueQueryName).value;
        spend(n);
        if (scalar.kind === 'null')
          throw this.#issue(
            n,
            'fuml-literal-value-inconclusive',
            'The native literal has no established primitive scalar;no default empty String is invented.',
          );
        const runtimeKind = {
          LiteralBoolean: 'BooleanValue',
          LiteralInteger: 'IntegerValue',
          LiteralReal: 'RealValue',
          LiteralString: 'StringValue',
          LiteralUnlimitedNatural: 'UnlimitedNaturalValue',
        } as const;
        value = { kind: runtimeKind[kind], type: type.identity, value: scalar.value } as FumlPrimitiveValue;
      }
      const result: FumlLiteralEvaluation = {
        format: 'inkstick.fuml-literal-evaluation',
        version: 1,
        profile: 'fuml-1.4',
        status: 'evaluated',
        source: n.identity,
        environment: { builtInTypes: this.builtInTypes },
        value,
        trace,
        semantics: {
          url: fumlLiteralSources.sourceUrl,
          originalSha256: fumlLiteralSources.originalSourceSha256,
          transportSha256: fumlLiteralSources.transportSha256,
        },
        modelAdmission: 'unverified',
        fullFumlConformance: false,
        fullExecutor: false,
        fullModelValidation: false,
      };
      output += JSON.stringify(result).length + (results.length ? 1 : 0);
      if (output > this.maxOutputCharacters)
        throw this.#issue(
          n,
          'fuml-output-budget-exhausted',
          'The serialized atomic batch exceeded its shared output-character limit.',
        );
      results.push(result);
    }
    return immutableData(results);
  }
}
