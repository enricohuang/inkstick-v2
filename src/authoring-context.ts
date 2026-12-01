import type { DiagramMetadata } from './image-metadata.js';
import { withSourceContext, type Diagnostic, type SourceLocation } from './diagnostics.js';
import { scopedReaderText, sourceLines, type SourceMap } from './text-source.js';

type DocumentIdentity = DiagramMetadata['document'];
export type FamilySource = { location: SourceLocation; sourceLine?: string };
export type SequencePlacementSources = ReadonlyMap<string, FamilySource>;
interface AuthoringContext {
  source: string;
  expandedSource: () => string;
  document?: DocumentIdentity;
  scope?: string;
  familySource?: FamilySource;
  layoutSource?: FamilySource;
  sequencePlacementSources?: SequencePlacementSources;
}

/** Keep the editable source off canonical JSON. Its lifetime follows the model. */
const contexts = new WeakMap<object, AuthoringContext>();

export function rememberAuthoring(
  model: object, source: string, reader: string, offset: number, lineCount: number, document?: DocumentIdentity, scope?: string,
  familySource?: FamilySource, layoutSource?: FamilySource, sequencePlacementSources?: SequencePlacementSources,
): void {
  contexts.set(model, {
    source, document, scope, familySource, layoutSource, sequencePlacementSources,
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

function locateFromExcerpt(diagnostic: Diagnostic, source: FamilySource | undefined): Diagnostic {
  if (!source || diagnostic.location) return diagnostic;
  const { location, sourceLine } = source;
  const trace = location.expansionTrace ? { expansionTrace: location.expansionTrace } : {};
  if (sourceLine === undefined) return { ...diagnostic, location, ...trace };
  // The excerpt renderer needs a one-row view. Restore the physical
  // line without disturbing the retained file and expansion trace.
  const excerpt = withSourceContext({ ...diagnostic, location: { ...location, line: 1 } }, [sourceLine]);
  const endLocation = excerpt.endLocation && { ...location, column: excerpt.endLocation.column };
  return { ...excerpt, location, endLocation, ...trace };
}

export function locatedLayoutDiagnostics(model: object, diagnostics: Diagnostic[]): Diagnostic[] {
  const source = contexts.get(model)?.layoutSource;
  if (!source) return diagnostics;
  return diagnostics.map(diagnostic => ['layoutOptions.engine', 'diagnosticView'].includes(diagnostic.path)
    ? locateFromExcerpt(diagnostic, source) : diagnostic);
}

/** Layout discovers a coincident shaft or overlapping frame after
 * compilation. Retain just the source excerpt for each explicit view
 * preference, including origins from a document or expanded macro. */
export function captureSequencePlacementSources(map: SourceMap | undefined, root: readonly string[],
  lookup?: (file: string) => string | undefined): SequencePlacementSources | undefined {
  if (!map) return;
  const sources = new Map<string, FamilySource>();
  const lines = new Map<string, string[]>();
  for (const [path, location] of Object.entries(map)) {
    if (!path.startsWith('events.') || !path.endsWith('.parallel')) continue;
    let rows: readonly string[] = root;
    if (location.file !== undefined) {
      const cached = lines.get(location.file);
      if (cached) rows = cached;
      else {
        const text = lookup?.(location.file);
        if (text !== undefined) {
          const source = sourceLines(text);
          lines.set(location.file, source);
          rows = source;
        }
      }
    }
    sources.set(path, { location, sourceLine: rows[location.line - 1] });
  }
  return sources.size ? sources : undefined;
}

export function locatedSequencePlacement(model: object, diagnostics: readonly Diagnostic[]): Diagnostic[] {
  const entries = contexts.get(model)?.sequencePlacementSources;
  return diagnostics.map(diagnostic => locateFromExcerpt(diagnostic, entries?.get(diagnostic.path)));
}

export function authoringMetadata(model: object): Pick<DiagramMetadata, 'source' | 'expandedSource' | 'document'> {
  const context = contexts.get(model);
  return context ? {
    source: context.source, expandedSource: context.expandedSource(),
    ...(context.document && { document: context.document }),
  } : {};
}
