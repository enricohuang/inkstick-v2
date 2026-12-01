import type { DiagramMetadata } from './image-metadata.js';
import { withSourceContext, type Diagnostic, type SourceLocation } from './diagnostics.js';
import { scopedReaderText, sourceLines, type SourceMap } from './text-source.js';

type DocumentIdentity = DiagramMetadata['document'];
export type FamilySource = { location: SourceLocation; sourceLine?: string };
interface AuthoringContext {
  source: string;
  expandedSource: () => string;
  document?: DocumentIdentity;
  scope?: string;
  familySource?: FamilySource;
  layoutSource?: FamilySource;
}

/** Keep the editable source off canonical JSON. Its lifetime follows the model. */
const contexts = new WeakMap<object, AuthoringContext>();

export function rememberAuthoring(
  model: object, source: string, reader: string, offset: number, lineCount: number, document?: DocumentIdentity, scope?: string,
  familySource?: FamilySource, layoutSource?: FamilySource,
): void {
  contexts.set(model, {
    source, document, scope, familySource, layoutSource,
    // Blank out other envelopes rather than relocating this one's reader input.
    // Delay padding until export so many documents can share one source packet.
    expandedSource: () => scopedReaderText(reader, offset, lineCount),
  });
}

export function transferAuthoring(input: unknown, output: object): void {
  const context = input !== null && typeof input === 'object' ? contexts.get(input) : undefined;
  if (context) contexts.set(output, context);
}

/** Attach the transport's raw bytes to an already lowered text model.
 * The reader's expanded scope and physical source locations still apply. */
export function replaceAuthoringSource(model: object, source: string): void {
  const context = contexts.get(model);
  if (context) contexts.set(model, { ...context, source });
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

/** Preserve one physical pragma excerpt for deferred provider failures.
 * Include/configuration origins remain outside the canonical JSON. */
export function captureLayoutSource(map: SourceMap | undefined, root: readonly string[], lookup?: (file: string) => string | undefined): FamilySource | undefined {
  const location = map?.['layoutOptions.engine'] ?? map?.diagnosticView;
  if (!location) return undefined;
  const text = location.file ? lookup?.(location.file) : undefined;
  return { location, sourceLine: (text === undefined ? root : sourceLines(text))[location.line - 1] };
}

export function locatedLayoutDiagnostics(model: object, diagnostics: Diagnostic[]): Diagnostic[] {
  const source = contexts.get(model)?.layoutSource;
  if (!source) return diagnostics;
  return diagnostics.map(diagnostic => {
    if (diagnostic.location || !['layoutOptions.engine', 'diagnosticView'].includes(diagnostic.path)) return diagnostic;
    const { location,sourceLine } = source;
    const trace = location.expansionTrace ? { expansionTrace: location.expansionTrace } : {};
    if (sourceLine === undefined) return { ...diagnostic, location, ...trace };
    // withSourceContext needs a physical line number, but only this one
    // line is retained. Calculate the token width in its one-row view.
    const excerpt = withSourceContext({ ...diagnostic, location: { ...location, line: 1 } }, [sourceLine]);
    const endLocation = excerpt.endLocation && { ...location, column: excerpt.endLocation.column };
    return { ...excerpt, location, endLocation, ...trace };
  });
}

export function authoringMetadata(model: object): Pick<DiagramMetadata, 'source' | 'expandedSource' | 'document'> {
  const context = contexts.get(model);
  return context ? {
    source: context.source, expandedSource: context.expandedSource(),
    ...(context.document && { document: context.document }),
  } : {};
}
