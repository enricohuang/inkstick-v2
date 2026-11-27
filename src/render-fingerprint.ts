import { z } from 'zod';
import { rendererNames } from './render/backend.js';

const digest = z.string().regex(/^[a-f0-9]{64}$/);

/** Passive receipt for a canonical diagram and its selected rendering options. */
export const RenderFingerprintSchema = z.strictObject({
  version: z.literal(1),
  engine: digest,
  model: digest,
  renderer: z.enum(rendererNames),
  format: z.enum(['svg', 'png']),
  scale: z.number().positive().finite(),
});
export type RenderFingerprint = z.infer<typeof RenderFingerprintSchema>;
