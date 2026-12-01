import { sourceSpanLocation, withSourceContext, type Diagnostic, type SourceLocation } from './diagnostics.js';
import { runtimeBuiltinNames } from './preprocess/runtime.js';
import { sourceFunctionNames } from './preprocess/scalar-expression.js';
import { sourceStyleResource } from './preprocess/style-resources.js';
import { svgCaptionCommand } from './text-svg-options.js';
import { handwrittenOptionCommand } from './text-handwritten.js';
import type { AsyncPreprocessOptions, PreprocessedSource, PreprocessResult } from './preprocess/types.js';
import { sourceLines, type SourceMap, type TextCompilation } from './text-source.js';

const builtinCall = new RegExp('(?:' + [...sourceFunctionNames, ...runtimeBuiltinNames].join('|') + ')\\(');

export function usesPreprocessor(source: string, options?: AsyncPreprocessOptions): boolean {
  return options !== undefined || sourceStyleResource.test(source) || builtinCall.test(source) || svgCaptionCommand.test(source) || handwrittenOptionCommand.test(source) || /^[ \t]*\/'/m.test(source) ||
    /^[ \t]*![ \t]*(?:(?:final|unquoted)[ \t]+)*(?:function|procedure|definelong)(?=\s|$)/m.test(source) ||
    /^[ \t]*!(?:log|assert|dump_memory)(?!\w)/im.test(source) ||
    /^[ \t]*!(?:(?:include(?:url|_once|_many)?|includesub|includedef|import|theme|return|define|undef|log|if|ifdef|ifndef|elseif|else|endif|while|endwhile|foreach|endfor)(?=\s|$)|[ \t]*(?:(?:global|local)[ \t]+)?\$?[A-Za-z_]\w*[ \t]*\??=(?!=))/m.test(source);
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
  const actual = sourceSpanLocation(row.origins, location.column - 1) ?? row.location;
  return {
    ...actual,
    ...(location.displayColumns && { displayColumns: location.displayColumns.map(column =>
      sourceSpanLocation(row.origins, column - 1)?.column ?? actual.column) }),
    ...(location.displayOrigins && { displayOrigins: location.displayOrigins.map(span => ({
      ...span, location: expandedLocation(span.location, expansion),
    })) }),
  };
}

export function locatePreprocessed(
  compiled: TextCompilation, expansion: PreprocessedSource, root: string, sourceName?: string,
): { diagnostics: Diagnostic[]; sourceMap: SourceMap } {
  const sourceMap: SourceMap = {};
  for (const [path, location] of Object.entries(compiled.sourceMap ?? {}))
    sourceMap[path] = expandedLocation(location, expansion);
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
