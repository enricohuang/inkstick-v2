import { z } from 'zod';
import { nativeProfileDefinitionSchema } from './profile-builder.js';
import { NativeProfileRepository } from './profile-repository.js';
import { NativeProfileApplicationIndex } from './profile-applications.js';
import { immutableData } from './immutable.js';
import {
  readSemanticJson,
  parseUmlModelJson,
  SemanticDataError,
  semanticAtomSchema,
  semanticResourceUriSchema,
  type UmlModelDocument,
} from './resources.js';

const identity = z.strictObject({ resource: semanticResourceUriSchema, ref: z.string().min(1) });
const value = z.strictObject({ property: identity, values: z.array(semanticAtomSchema) });
const edits = z.array(
  z.discriminatedUnion('op', [
    z.strictObject({ op: z.literal('define'), definition: nativeProfileDefinitionSchema }),
    z.strictObject({
      op: z.literal('apply-profile'),
      id: z.string().min(1),
      package: identity,
      profile: identity,
    }),
    z.strictObject({
      op: z.literal('apply-stereotype'),
      id: z.string().min(1),
      resource: semanticResourceUriSchema,
      profile: identity,
      stereotype: identity,
      base: identity,
      baseProperties: z.array(identity).min(1).optional(),
      values: z.array(value).optional(),
    }),
    z.strictObject({
      op: z.literal('set-tag'),
      instance: identity,
      property: identity,
      values: z.array(semanticAtomSchema).optional(),
    }),
    z.strictObject({ op: z.literal('remove-stereotype'), instance: identity }),
    z.strictObject({ op: z.literal('unapply-profile'), application: identity }),
    z.strictObject({ op: z.literal('delete-base'), base: identity }),
  ]),
);
/** Parse the versioned passive Profile edit request. */
export const nativeProfileEditRequestSchema = z.strictObject({
  format: z.literal('inkstick.profile-edit'),
  version: z.literal(1),
  model: z.unknown(),
  edits,
  completeApplications: z.boolean().optional(),
});
export type NativeProfileEditRequest = z.input<typeof nativeProfileEditRequestSchema>;
export interface NativeProfileEditResult {
  readonly format: 'inkstick.profile-edit-result';
  readonly version: 1;
  readonly status: 'applied';
  readonly operations: number;
  readonly model: UmlModelDocument;
  readonly fullModelValidation: false;
  readonly completeApplications?: true;
}

/** Apply every operation to one native transaction and return its validated snapshot. */
export function editNativeProfiles(
  input: unknown,
  options: {
    readonly sourceName?: string;
    readonly maxEdits?: number;
    readonly maxReferenceFacts?: number;
    readonly maxClassifierSteps?: number;
  } = {},
): NativeProfileEditResult {
  const source = { name: options.sourceName };
  try {
    const raw = readSemanticJson(input, options),
      maxEdits = options.maxEdits ?? 64;
    if (!Number.isSafeInteger(maxEdits) || maxEdits < 1)
      throw new SemanticDataError([
        {
          severity: 'error',
          category: 'malformed-transport',
          code: 'profile-edit-budget',
          path: '/options/maxEdits',
          message: 'maxEdits must be a positive safe integer.',
          hint: 'Use the default64 or a positive operation budget.',
        },
      ]);
    if (
      raw &&
      typeof raw === 'object' &&
      Array.isArray((raw as { edits?: unknown }).edits) &&
      (raw as { edits: unknown[] }).edits.length > maxEdits
    )
      throw new SemanticDataError([
        {
          severity: 'error',
          category: 'inconclusive',
          code: 'profile-edit-limit',
          path: '/edits',
          message: `Profile edits exceed the ${maxEdits}-operation budget.`,
          hint: 'Submit fewer operations per atomic request; no edits were published.',
        },
      ]);
    const parsed = nativeProfileEditRequestSchema.safeParse(raw);
    if (!parsed.success)
      throw new SemanticDataError(
        parsed.error.issues.map((i) => ({
          severity: 'error',
          category: 'malformed-transport',
          code: 'profile-edit-shape',
          path: '/' + i.path.map((p) => String(p).replaceAll('~', '~0').replaceAll('/', '~1')).join('/'),
          message: i.message,
          hint: 'Use a version1 inkstick.profile-edit request with a canonical model and documented operations.',
        })),
      );
    const model = parseUmlModelJson(parsed.data.model, options);
    // An empty request has no carrier-creation side effect on an old v1 model.
    if (!parsed.data.edits.length) {
      if (parsed.data.completeApplications === true)
        new NativeProfileApplicationIndex(model, {
          maxSteps: options.maxClassifierSteps,
          maxReferenceFacts: options.maxReferenceFacts,
          completeApplications: true,
        }).assertApplications();
      return immutableData({
        format: 'inkstick.profile-edit-result',
        version: 1,
        status: 'applied',
        operations: 0,
        model,
        fullModelValidation: false,
        ...(parsed.data.completeApplications ? { completeApplications: true as const } : {}),
      });
    }
    const repository = new NativeProfileRepository(model, options),
      transaction = repository.beginTransaction({
        completeProfileApplications: parsed.data.completeApplications,
      });
    for (const [i, edit] of parsed.data.edits.entries()) {
      try {
        switch (edit.op) {
          case 'define':
            transaction.defineProfile(edit.definition);
            break;
          case 'apply-profile':
            transaction.applyProfile(edit);
            break;
          case 'apply-stereotype':
            transaction.applyStereotype(edit);
            break;
          case 'set-tag':
            transaction.setTaggedValues(edit.instance, edit.property, edit.values);
            break;
          case 'remove-stereotype':
            transaction.removeStereotype(edit.instance);
            break;
          case 'unapply-profile':
            transaction.unapplyProfile(edit.application);
            break;
          case 'delete-base':
            transaction.deleteElement(edit.base);
            break;
        }
      } catch (error) {
        if (error instanceof SemanticDataError)
          throw new SemanticDataError(error.diagnostics.map((d) => ({ ...d, path: '/edits/' + i + d.path })));
        throw error;
      }
    }
    transaction.commit();
    return immutableData({
      format: 'inkstick.profile-edit-result',
      version: 1,
      status: 'applied',
      operations: parsed.data.edits.length,
      model: repository.snapshot(),
      fullModelValidation: false,
      ...(parsed.data.completeApplications ? { completeApplications: true as const } : {}),
    });
  } catch (error) {
    if (error instanceof SemanticDataError)
      throw new SemanticDataError(error.diagnostics.map((d) => ({ ...d, ...(!d.source ? { source } : {}) })));
    throw error;
  }
}
