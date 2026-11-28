import type { DiagramMetadata } from './image-metadata.js';
import { sourceLines } from './text-source.js';

type DocumentIdentity = DiagramMetadata['document'];
interface AuthoringContext {
  source: string;
  expandedSource: () => string;
  document?: DocumentIdentity;
}

/** Keep the editable source off canonical JSON. Its lifetime follows the model. */
const contexts = new WeakMap<object, AuthoringContext>();

export function rememberAuthoring(
  model: object, source: string, reader: string, offset: number, lineCount: number, document?: DocumentIdentity,
): void {
  contexts.set(model, {
    source, document,
    // Blank out other envelopes rather than relocating this one's reader input.
    // Delay padding until export so many documents can share one source packet.
    expandedSource: () => {
      const rows = sourceLines(reader);
      return '\n'.repeat(offset) + rows.join('\n') + '\n'.repeat(Math.max(0, lineCount - offset - rows.length));
    },
  });
}

export function transferAuthoring(input: unknown, output: object): void {
  const context = input !== null && typeof input === 'object' ? contexts.get(input) : undefined;
  if (context) contexts.set(output, context);
}

export function authoringMetadata(model: object): Pick<DiagramMetadata, 'source' | 'expandedSource' | 'document'> {
  const context = contexts.get(model);
  return context ? {
    source: context.source, expandedSource: context.expandedSource(),
    ...(context.document && { document: context.document }),
  } : {};
}
