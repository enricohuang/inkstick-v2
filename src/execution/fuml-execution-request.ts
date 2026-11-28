import { z } from 'zod';
import { assertPassiveQueryData } from '../semantic/passive-query-data.js';
import { immutableData } from '../semantic/immutable.js';
import { readSemanticJson, semanticReferenceSchema, SemanticDataError } from '../semantic/resources.js';
import type { FumlActivityInput, FumlExecutionContext } from './fuml-activities.js';
import type { FumlLocusOptions } from './fuml-literals.js';
import type { UmlModelReference } from '../semantic/resources.js';
const positive = z.number().int().min(1).max(Number.MAX_SAFE_INTEGER);
export const fumlExecutionRequestSchema = z.strictObject({
  profile: z.string().min(1),
  behavior: semanticReferenceSchema,
  inputs: z
    .array(
      z.strictObject({
        parameter: semanticReferenceSchema,
        values: z.array(semanticReferenceSchema).max(64),
      }),
    )
    .max(64)
    .optional(),
  context: z
    .union([
      semanticReferenceSchema,
      z.strictObject({ locus: z.string().min(1), identifier: z.string().min(1) }),
      z.null(),
    ])
    .optional(),
  builtInTypes: z.array(semanticReferenceSchema).max(64).optional(),
  locus: z.strictObject({
    identifier: z.string().min(1).max(1024),
    maxObjects: positive.optional(),
    classifierChoices: z
      .array(z.strictObject({ instance: semanticReferenceSchema, first: semanticReferenceSchema }))
      .max(64)
      .optional(),
  }),
  edgeTakePolicy: z.enum(['pdf-1.4-noarg', 'xmi-1.4-noarg']).optional(),
  scheduling: z
    .strictObject({
      nodeOrder: z.array(semanticReferenceSchema).max(1024).optional(),
      edgeOrder: z.array(semanticReferenceSchema).max(1024).optional(),
    })
    .optional(),
  maxSteps: positive.optional(),
  maxReferenceFacts: positive.optional(),
  maxTraceEvents: positive.optional(),
  maxOutputCharacters: positive.optional(),
});
export interface FumlExecutionRequest {
  readonly profile: 'fuml-1.4';
  readonly behavior: UmlModelReference;
  readonly inputs?: readonly FumlActivityInput[];
  readonly context?: FumlExecutionContext;
  readonly builtInTypes?: readonly UmlModelReference[];
  readonly locus: FumlLocusOptions;
  readonly edgeTakePolicy?: 'pdf-1.4-noarg' | 'xmi-1.4-noarg';
  readonly scheduling?: {
    readonly nodeOrder?: readonly UmlModelReference[];
    readonly edgeOrder?: readonly UmlModelReference[];
  };
  readonly maxSteps?: number;
  readonly maxReferenceFacts?: number;
  readonly maxTraceEvents?: number;
  readonly maxOutputCharacters?: number;
}
const fail = (
  code: string,
  message: string,
  category: 'malformed-transport' | 'inconclusive' | 'unsupported-capability' = 'malformed-transport',
) =>
  new SemanticDataError([
    {
      severity: 'error',
      category,
      code,
      message,
      path: '/options/fumlExecution',
      hint: 'Supply a passive fuml-1.4Behavior invocation with explicit locus,ValueSpecification input/context references and finite limits. Only selected Activity behavior is supported;no opaque code executes.',
    },
  ]);
export function parseFumlExecutionRequest(input: unknown): FumlExecutionRequest {
  const data = readSemanticJson(input);
  assertPassiveQueryData(data, 'fUML invocation request', (kind, message) =>
    fail(
      kind === 'budget' ? 'fuml-transport-budget-exhausted' : 'non-passive-fuml-execution',
      message,
      kind === 'budget' ? 'inconclusive' : 'malformed-transport',
    ),
  );
  const parsed = fumlExecutionRequestSchema.safeParse(data);
  if (!parsed.success)
    throw fail(
      'invalid-fuml-execution-request',
      'Supply profile,behavior,locus and optional typed input/context references;unknown fields are rejected.',
    );
  if (parsed.data.profile !== 'fuml-1.4')
    throw fail(
      'fuml-profile-unavailable',
      'The requested execution profile has no implicit fallback.',
      'unsupported-capability',
    );
  return immutableData(parsed.data as FumlExecutionRequest);
}
