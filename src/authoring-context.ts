import type { DiagramMetadata } from './image-metadata.js';
import type { SourceLocation } from './diagnostics.js';
import { scopedReaderText } from './text-source.js';

type DocumentIdentity = DiagramMetadata['document'];
export type FamilySource = { location: SourceLocation; sourceLine?: string };
interface AuthoringContext {
  source: string;
  expandedSource: () => string;
  document?: DocumentIdentity;
  scope?: string;
  familySource?: FamilySource;
}

/** Keep the editable source off canonical JSON. Its lifetime follows the model. */
const contexts = new WeakMap<object, AuthoringContext>();

export function rememberAuthoring(
  model: object, source: string, reader: string, offset: number, lineCount: number, document?: DocumentIdentity, scope?: string,
  familySource?: FamilySource,
): void {
  contexts.set(model, {
    source, document, scope, familySource,
    // Blank out other envelopes rather than relocating this one's reader input.
    // Delay padding until export so many documents can share one source packet.
    expandedSource: () => scopedReaderText(reader, offset, lineCount),
  });
}

export function transferAuthoring(input: unknown, output: object): void {
  const context = input !== null && typeof input === 'object' ? contexts.get(input) : undefined;
  if (context) contexts.set(output, context);
}

export function forgetAuthoringDocument(model: object): void {
  const context = contexts.get(model);
  if (context?.document) contexts.set(model, { ...context, document: undefined });
}

export function authoringScope(model: object): string | undefined {
  return contexts.get(model)?.scope;
}

export function authoringFamilySource(model: object): FamilySource | undefined {
  return contexts.get(model)?.familySource;
}

export function authoringMetadata(model: object): Pick<DiagramMetadata, 'source' | 'expandedSource' | 'document'> {
  const context = contexts.get(model);
  return context ? {
    source: context.source, expandedSource: context.expandedSource(),
    ...(context.document && { document: context.document }),
  } : {};
}
