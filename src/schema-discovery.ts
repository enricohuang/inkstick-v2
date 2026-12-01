import { z } from 'zod';
import { DiagramSchema, DocumentSetSchema } from './model.js';

/** JSON Schema Draft 2020-12 §§8.2.3–8.2.4. Keep the document
 * entry's diagram alternatives inline for discovery clients. Nested
 * children use the local reusable definition for their recursion.
 * https://json-schema.org/draft/2020-12/json-schema-core */
export function diagramJsonSchema(kind: 'diagram' | 'document-set'): z.core.JSONSchema.JSONSchema {
  const schema = z.toJSONSchema(kind === 'document-set' ? DocumentSetSchema : DiagramSchema,
    { target: 'draft-2020-12', io: 'input' });
  if (kind === 'document-set') {
    const properties = schema.$defs?.DocumentEntry?.properties;
    const diagram = properties?.diagram;
    const reference = typeof diagram === 'object' ? diagram.$ref : undefined;
    const prefix = '#/$defs/';
    if (properties && reference?.startsWith(prefix)) {
      const target = schema.$defs?.[reference.slice(prefix.length)];
      if (target?.oneOf) properties.diagram = target;
    }
  }
  return schema;
}
