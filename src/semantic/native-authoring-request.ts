import { types } from 'node:util';
import {
  compileNativeUmlText,
  reconcileNativeUmlText,
  type NativeUmlTextOptions,
  type NativeUmlTextReconciliationOptions,
} from './native-text.js';
import { z } from 'zod';
import { NativeAuthoringContext } from './native-authoring-context.js';
import { buildNativeUmlWorkspace } from './native-authoring.js';
import { reconcileNativeUmlWorkspace } from './native-authoring-reconcile.js';
import { immutableData } from './immutable.js';
import { readSemanticJson, SemanticDataError } from './resources.js';
import type {
  NativeUmlAuthoringOptions,
  NativeUmlAuthoringResult,
  NativeUmlWorkspaceDeclaration,
  NativeUmlResourcesDeclaration,
  NativeAuthoringReconciliationBase,
  NativeUmlReconciliationOptions,
  NativeUmlReconciliationResult,
} from './native-authoring-types.js';

type Specification = NativeUmlWorkspaceDeclaration | NativeUmlResourcesDeclaration;
/** Versioned data request for the local native builders. */
export type NativeUmlAuthoringRequest = {
  readonly format: 'inkstick.native-uml-authoring';
  readonly version: 1;
} & (
  | {
      readonly operation: 'build';
      readonly specification: Specification;
      readonly options?: NativeUmlAuthoringOptions;
    }
  | {
      readonly operation: 'reconcile';
      readonly specification: Specification;
      readonly existing: NativeAuthoringReconciliationBase;
      readonly options?: NativeUmlReconciliationOptions;
    }
  | {
      readonly operation: 'compile-text';
      readonly text: string;
      readonly options: NativeUmlTextOptions;
    }
  | {
      readonly operation: 'reconcile-text';
      readonly text: string;
      readonly existing: NativeAuthoringReconciliationBase;
      readonly options: NativeUmlTextReconciliationOptions;
    }
);
const common = { format: z.literal('inkstick.native-uml-authoring'), version: z.literal(1) };
const passiveOptions = z.record(z.string(), z.unknown());
const requestSchema = z.discriminatedUnion('operation', [
  z.strictObject({
    ...common,
    operation: z.literal('build'),
    specification: z.unknown(),
    options: passiveOptions.optional(),
  }),
  z.strictObject({
    ...common,
    operation: z.literal('reconcile'),
    specification: z.unknown(),
    existing: z.unknown(),
    options: passiveOptions.optional(),
  }),
  z.strictObject({
    ...common,
    operation: z.literal('compile-text'),
    text: z.string(),
    options: passiveOptions,
  }),
  z.strictObject({
    ...common,
    operation: z.literal('reconcile-text'),
    text: z.string(),
    existing: z.unknown(),
    options: passiveOptions,
  }),
]);
const count = z.number().int().positive().max(Number.MAX_SAFE_INTEGER).optional();
const buildOptions = z.strictObject({
  sourceName: z.string().optional(),
  maxAuthoringSteps: count,
  maxReferenceFacts: count,
  maxClassifierSteps: count,
  maxTemplateBindings: count,
  completeProfileApplications: z.boolean().optional(),
});
const plain = (x: unknown): x is Record<string, unknown> =>
  !!x &&
  typeof x === 'object' &&
  !types.isProxy(x) &&
  !Array.isArray(x) &&
  [Object.prototype, null].includes(Object.getPrototypeOf(x));

/** One inclusive work allowance covers passive admission and native authoring. */
export function authorNativeUmlRequest(
  input: unknown,
  metadata: { readonly sourceName?: string } = {},
): NativeUmlAuthoringResult | NativeUmlReconciliationResult {
  if (typeof input === 'string' && input.length > 4_000_000)
    new NativeAuthoringContext(metadata).fail(
      'inconclusive',
      'native-authoring-request-size',
      '',
      'A passive authoring request may contain at most4000000JSON characters.',
    );
  const raw = readSemanticJson(input, metadata);
  // Read descriptors before the passive guard so a budget accessor never runs.
  // Proxies do not participate in descriptor normalization.
  const descriptors = plain(raw) ? Object.getOwnPropertyDescriptors(raw) : undefined;
  const optionDescriptor = descriptors?.options;
  const supplied =
    optionDescriptor && 'value' in optionDescriptor ? optionDescriptor.value : undefined;
  const optionDescriptors = plain(supplied)
    ? Object.getOwnPropertyDescriptors(supplied)
    : undefined;
  const limit = optionDescriptors?.maxAuthoringSteps;
  const c = new NativeAuthoringContext({
    ...metadata,
    ...(limit && 'value' in limit ? { maxAuthoringSteps: limit.value } : {}),
  });
  if (limit && !('value' in limit))
    c.fail(
      'malformed-transport',
      'native-authoring-request-passive-limit',
      '/options/maxAuthoringSteps',
      'The authoring allowance must be passive data,not an executable accessor.',
    );
  if (limit && 'value' in limit) c.parse(count, limit.value, '/options/maxAuthoringSteps');
  // Normalize this one budget field out of admission work so an exact-used retry
  // has identical work whether the caller originally omitted the limit or not.
  if (descriptors && (!optionDescriptor || ('value' in optionDescriptor && plain(supplied)))) {
    if (optionDescriptors) delete optionDescriptors.maxAuthoringSteps;
    descriptors.options = {
      value: Object.defineProperties(
        Object.create(supplied ? Object.getPrototypeOf(supplied) : Object.prototype),
        optionDescriptors ?? {},
      ),
      enumerable: true,
    };
    c.passive(Object.defineProperties(Object.create(Object.getPrototypeOf(raw)), descriptors));
  } else c.passive(raw);
  const request = c.parse(requestSchema, raw, '');
  const options =
    request.operation === 'build'
      ? c.parse(buildOptions, request.options ?? {}, '/options')
      : (request.options ?? {});
  const remaining = c.max - c.used;
  if (remaining < 1) c.spend();
  let result: NativeUmlAuthoringResult | NativeUmlReconciliationResult;
  try {
    const settings = {
      ...options,
      maxAuthoringSteps: remaining,
      ...(options.sourceName === undefined && metadata.sourceName !== undefined
        ? { sourceName: metadata.sourceName }
        : {}),
    };
    switch (request.operation) {
      case 'build':
        result = buildNativeUmlWorkspace(request.specification as Specification, settings);
        break;
      case 'reconcile':
        result = reconcileNativeUmlWorkspace(
          request.specification as Specification,
          request.existing as NativeAuthoringReconciliationBase,
          settings,
        );
        break;
      case 'compile-text':
        result = compileNativeUmlText(
          request.text,
          settings as unknown as NativeUmlTextOptions,
        );
        break;
      case 'reconcile-text':
        result = reconcileNativeUmlText(
          request.text,
          request.existing as NativeAuthoringReconciliationBase,
          settings as unknown as NativeUmlTextReconciliationOptions,
        );
        break;
    }
  } catch (error) {
    if (error instanceof SemanticDataError)
      throw new SemanticDataError(
        error.diagnostics.map((d) => ({
          ...d,
          path:
            request.operation === 'compile-text' ||
            request.operation === 'reconcile-text' ||
            d.path.startsWith('/options') ||
            d.path.startsWith('/existing')
              ? d.path
              : '/specification' + d.path,
        })),
      );
    throw error;
  }
  c.spend(result.work.usedAuthoringSteps);
  return immutableData({
    ...result,
    work: { maxAuthoringSteps: c.max, usedAuthoringSteps: c.used },
  });
}
