import { z } from 'zod';
import { semanticResourceUriSchema } from './resources.js';
const identity = z.strictObject({
  resource: semanticResourceUriSchema,
  ref: z.string().min(1),
});
/**
 * Preserve explicitly selected presentation order. Lifeline placement and view
 * linearizations leave native fragment ordering and partial order intact.
 */
export const interactionViewDataSchema = z.strictObject({
  version: z.number().int().positive(),
  lifelineOrder: z.array(identity).optional(),
  linearizations: z.array(z.strictObject({ scope: identity, fragments: z.array(identity) })).optional(),
});
export type UmlInteractionViewData = z.infer<typeof interactionViewDataSchema>;
