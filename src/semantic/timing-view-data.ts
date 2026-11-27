import { z } from 'zod';
import { semanticResourceUriSchema } from './resources.js';
const identity = z.strictObject({
  resource: semanticResourceUriSchema,
  ref: z.string().min(1),
});
const alias = z.string().min(1).max(256);
const time = z
  .string()
  .min(1)
  .max(8000)
  .regex(/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/);
const binding = z.strictObject({ element: identity, from: alias, to: alias.optional() });
/**
 * Store presentation samples as exact decimal domain values. Native metamodel
 * facts and ordering come from the bound UML model.
 */
export const timingViewDataSchema = z.strictObject({
  version: z.number().int().positive(),
  unit: z.string().min(1).max(64),
  window: z.strictObject({ from: time, to: time }),
  lifelineOrder: z.array(identity).max(64).optional(),
  samples: z
    .array(
      z.strictObject({
        id: alias,
        element: identity,
        at: time,
        boundary: z.enum(['start', 'finish']).optional(),
      }),
    )
    .max(256),
  segments: z
    .array(
      z.strictObject({
        id: alias,
        lifeline: identity,
        invariant: identity,
        from: alias,
        to: alias,
      }),
    )
    .max(256)
    .optional(),
  constraints: z.array(binding).max(256).optional(),
  observations: z.array(binding).max(256).optional(),
  messages: z
    .array(z.strictObject({ element: identity, send: alias, receive: alias }))
    .max(256)
    .optional(),
});
export type UmlTimingViewData = z.infer<typeof timingViewDataSchema>;
