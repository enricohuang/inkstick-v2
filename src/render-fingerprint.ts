import { z } from 'zod';
import { rendererNames } from './render/backend.js';

const digest = z.string().regex(/^[a-f0-9]{64}$/);

/** Optional passive image receipt, carried separately from canonical UML. */
export const RenderFingerprintSchema = z.strictObject({
  version: z.literal(1),
  cachePolicy: z.literal('live').optional(),
  engine: digest,
  model: digest,
  renderer: z.enum(rendererNames),
  format: z.enum(['svg', 'png']),
  pngPresentation: z.enum(['standard', 'braille']).optional(),
  scale: z.number().positive().finite(),
  page: z.number().int().positive().optional(),
  document: z.string().optional(),
  source: digest.optional(),
  expandedSource: digest.optional(),
});
export type RenderFingerprint = z.infer<typeof RenderFingerprintSchema>;
