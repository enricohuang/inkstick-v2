import { z } from 'zod';
import { parseNativeSequenceText } from './native-text-sequence.js';
import { NativeAuthoringContext } from './native-authoring-context.js';
import { NativeTextContext } from './native-text-context.js';
import { parseNativeStructuralText } from './native-text-structural.js';
import { reconcileNativeUmlWorkspace } from './native-authoring-reconcile.js';
import { buildNativeUmlWorkspace } from './native-authoring.js';
import { semanticResourceUriSchema } from './resources.js';
import { immutableData } from './immutable.js';
import type {
  NativeAuthoringReconciliationBase,
  NativeUmlReconciliationOptions,
  NativeUmlReconciliationResult,
  NativeUmlAuthoringOptions,
  NativeUmlAuthoringResult,
} from './native-authoring-types.js';
export interface NativeUmlTextOptions extends NativeUmlAuthoringOptions {
  readonly umlVersion: '2.5.1';
  readonly kind: 'class' | 'sequence';
  readonly resource: string;
  readonly primitiveTypes?: boolean;
  readonly viewId?: string;
  readonly name?: string;
}
export type NativeUmlTextReconciliationOptions = NativeUmlTextOptions &
  Pick<
    NativeUmlReconciliationOptions,
    'bindings' | 'instanceBindings' | 'remove' | 'removeInstances' | 'removeViews'
  >;
const count = z.number().int().positive().max(Number.MAX_SAFE_INTEGER).optional();
const optionsSchema = z.strictObject({
  umlVersion: z.literal('2.5.1'),
  kind: z.enum(['class', 'sequence']),
  resource: semanticResourceUriSchema,
  primitiveTypes: z.boolean().optional(),
  viewId: z.string().min(1).optional(),
  name: z.string().optional(),
  sourceName: z.string().optional(),
  maxAuthoringSteps: count,
  maxReferenceFacts: count,
  maxClassifierSteps: count,
  maxTemplateBindings: count,
  completeProfileApplications: z.boolean().optional(),
});
const reconciliationOptionsSchema = optionsSchema.extend({
  bindings: z.unknown().optional(),
  instanceBindings: z.unknown().optional(),
  remove: z.unknown().optional(),
  removeInstances: z.unknown().optional(),
  removeViews: z.unknown().optional(),
});
function prepareNativeText(
  text: string,
  options: NativeUmlTextOptions | NativeUmlTextReconciliationOptions,
  reconcile = false,
) {
  const plain =
    !!options &&
    typeof options === 'object' &&
    !Array.isArray(options) &&
    [Object.prototype, null].includes(Object.getPrototypeOf(options));
  const descriptors: Record<string, PropertyDescriptor> | undefined = plain
      ? Object.getOwnPropertyDescriptors(options)
      : undefined,
    limit = descriptors?.maxAuthoringSteps;
  const c = new NativeAuthoringContext(
    limit && 'value' in limit ? { maxAuthoringSteps: limit.value } : {},
  );
  if (limit && !('value' in limit))
    c.fail(
      'malformed-transport',
      'native-text-options',
      '/options/maxAuthoringSteps',
      'Use a passive numeric work allowance,not an accessor.',
    );
  if (descriptors) {
    delete descriptors.maxAuthoringSteps;
    c.passive(
      Object.defineProperties(Object.create(Object.getPrototypeOf(options)), descriptors),
      '/options',
    );
  } else c.passive(options, '/options');
  const o = reconcile
    ? c.parse(reconciliationOptionsSchema, options, '/options')
    : c.parse(optionsSchema, options, '/options');
  if (typeof text !== 'string')
    c.fail(
      'malformed-transport',
      'native-text-input',
      '/text',
      'Native text must be a source string.',
    );
  if (text.length > 1000000)
    c.fail(
      'inconclusive',
      'native-text-size',
      '/text',
      'Native text exceeds1000000characters.',
    );
  const p = new NativeTextContext(text, c, o.sourceName),
    lowered = o.kind === 'class'
      ? parseNativeStructuralText(p, o.viewId ?? 'main')
      : parseNativeSequenceText(p, o.viewId ?? 'main', o.name),
    remaining = c.max - c.used;
  if (remaining < 1) c.spend();
  const specification = {
    umlVersion: o.umlVersion,
    resource: o.resource,
    ...(o.name !== undefined ? { name: o.name } : {}),
    ...(o.primitiveTypes !== undefined ? { primitiveTypes: o.primitiveTypes } : {}),
    ...lowered,
  };
  return { c, o, specification, remaining };
}
function textNativeSettings(o: NativeUmlTextOptions, remaining: number) {
  return Object.fromEntries(
    Object.entries({
      maxAuthoringSteps: remaining,
      maxReferenceFacts: o.maxReferenceFacts,
      maxClassifierSteps: o.maxClassifierSteps,
      maxTemplateBindings: o.maxTemplateBindings,
      completeProfileApplications: o.completeProfileApplications,
      sourceName: o.sourceName,
    }).filter(([, value]) => value !== undefined),
  );
}
/** Compile the explicit native Class or Sequence text dialect into the canonical workspace. */
export function compileNativeUmlText(
  text: string,
  options: NativeUmlTextOptions,
): NativeUmlAuthoringResult {
  const { c, o, specification, remaining } = prepareNativeText(text, options);
  const result = buildNativeUmlWorkspace(specification, textNativeSettings(o, remaining));
  c.spend(result.work.usedAuthoringSteps);
  return immutableData({
    ...result,
    work: { maxAuthoringSteps: c.max, usedAuthoringSteps: c.used },
  });
}

/**
 * The scanner produces the same typed declarations for initial builds and
 * revisions. Reuse native reconciliation so Message, MessageEnd, and
 * view identities all follow the same explicit decisions.
 */
export function reconcileNativeUmlText(
  text: string,
  existing: NativeAuthoringReconciliationBase,
  options: NativeUmlTextReconciliationOptions,
): NativeUmlReconciliationResult {
  const { c, o, specification, remaining } = prepareNativeText(text, options, true),
    decisions = o as NativeUmlTextReconciliationOptions;
  const settings = {
    ...textNativeSettings(o, remaining),
    ...Object.fromEntries(
      Object.entries({
        bindings: decisions.bindings,
        instanceBindings: decisions.instanceBindings,
        remove: decisions.remove,
        removeInstances: decisions.removeInstances,
        removeViews: decisions.removeViews,
      }).filter(([, value]) => value !== undefined),
    ),
  };
  const result = reconcileNativeUmlWorkspace(specification, existing, settings);
  c.spend(result.work.usedAuthoringSteps);
  return immutableData({
    ...result,
    work: { maxAuthoringSteps: c.max, usedAuthoringSteps: c.used },
  });
}
