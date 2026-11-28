import { withSourceContext, type Diagnostic, type SourceLocation } from './diagnostics.js';
import type { AsyncPreprocessOptions, PreprocessedSource, PreprocessResult } from './preprocess/types.js';
import { sourceLines, type SourceMap, type TextCompilation } from './text-source.js';

export function usesPreprocessor(source: string, options?: AsyncPreprocessOptions): boolean {
  return options !== undefined || /^[ \t]*!(?:include|includeurl|include_once|include_many|includesub)(?=[\s]|$)/m.test(source);
}

export function readerSource(text: string, options?: AsyncPreprocessOptions): string {
  if (options?.includeBehavior !== 'plantuml-1.2026.8') return text;
  // The pinned reader stops at the first end boundary produced by the
  // expansion. The preprocessing receipt keeps the later source rows.
  const rows = sourceLines(text);
  const end = rows.findIndex(row => /^\s*@end[A-Za-z0-9_]+/.test(row));
  if (end === -1) return text;
  const wrapped = rows.slice(0, end).some(row => /^\s*@startuml(?:\s|$)/.test(row));
  if (wrapped) rows[end] = rows[end]!.replace(/@end[A-Za-z0-9_]+.*$/, '@enduml');
  return rows.slice(0, end + Number(wrapped)).join('\n');
}

export function expandedLocation(location: SourceLocation, expansion: PreprocessedSource): SourceLocation {
  const row = expansion.lines[location.line - 1];
  if (!row) return location;
  const at = location.column - 1;
  const span = row.origins?.find(origin => at >= origin.offset && at < origin.offset + origin.length)
    ?? row.origins?.at(-1);
  return span ? {
    ...span.location, column: span.location.column + (span.fixed ? 0 : Math.max(0, at - span.offset)),
  } : row.location;
}

export function locatePreprocessed(
  compiled: TextCompilation, expansion: PreprocessedSource, root: string, sourceName?: string,
): { diagnostics: Diagnostic[]; sourceMap: SourceMap } {
  const sourceMap: SourceMap = {};
  if (compiled.ok) {
    for (const [path, location] of Object.entries(compiled.sourceMap))
      sourceMap[path] = expandedLocation(location, expansion);
  }
  const locate = (location: SourceLocation | undefined) => location && expandedLocation(location, expansion);
  const excerpts = new Map<string, string[]>();
  const diagnostics = compiled.diagnostics.map(diagnostic => {
    const location = locate(diagnostic.location), end = locate(diagnostic.endLocation);
    if (!location) return diagnostic;
    const name = location.file ?? sourceName ?? '<input>';
    if (!excerpts.has(name)) excerpts.set(name, sourceLines(expansion.sources[name] ?? root));
    const endLocation = end?.line === location.line && end?.file === location.file && end.column > location.column ? end : undefined;
    return withSourceContext({ ...diagnostic, location, endLocation,
      sourceLine: undefined, ...(location.expansionTrace && { expansionTrace: location.expansionTrace }),
    }, excerpts.get(name)!);
  });
  return { diagnostics, sourceMap };
}

/** Restore root excerpts after a wrapped reader has masked host-language text. */
export function rootPreprocessed(
  outcome: PreprocessResult, original: string, sourceName?: string,
): PreprocessResult {
  const rootId = sourceName ?? '<input>';
  const physical = sourceLines(original);
  const rootDiagnostic = (row: Diagnostic) => (row.location?.file ?? rootId) === rootId
    ? withSourceContext({ ...row, sourceLine: undefined }, physical) : row;
  const value = outcome.ok ? outcome.value : outcome.partial;
  if (value) {
    value.sources[rootId] = original;
    value.diagnostics = value.diagnostics.map(rootDiagnostic);
  }
  return outcome.ok ? outcome : { ...outcome, diagnostics: outcome.diagnostics.map(rootDiagnostic) };
}
