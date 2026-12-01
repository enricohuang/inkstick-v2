import { sourceSpanLocation, withSourceContext, type Diagnostic } from './diagnostics.js';
import type { PreprocessedSource } from './preprocess/types.js';
import { sourceLines, type SourceMap, type TextDiagramInput } from './text-source.js';

export const handwrittenOptionCommand = /^[\t ]*!option[\t ]+handwritten(?=[\t ]|$)/im;

/** PlantUML “Handwritten diagram style” documents !option since 1.2025.1.
 * The pinned 1.2026.8 reader takes the last token. Keep a quote's captured
 * value even when the closing mark is missing and report the physical span.
 * https://plantuml.com/handwritten */
export function applySourceHandwrittenOptions(input: TextDiagramInput, locations: SourceMap, source: PreprocessedSource): Diagnostic[] {
  const diagnostics: Diagnostic[] = [];
  for (const row of source.handwrittenOptionDirectives ?? []) {
    const command = handwrittenOptionCommand.exec(row.raw);
    if (!command) continue;
    const spanEnd = command.index + command[0].length;
    const at = (offset: number) => sourceSpanLocation(row.origins, offset) ?? { ...row.location, column: row.location.column + offset };
    const context = (diagnostic: Diagnostic) => withSourceContext({ ...diagnostic,
      ...(diagnostic.location?.expansionTrace && { expansionTrace: diagnostic.location.expansionTrace }),
    }, sourceLines(source.sources[diagnostic.location?.file ?? '<input>'] ?? ''));
    if ('nodes' in input && input.diagnosticView) {
      diagnostics.push(context({ severity: 'warning', code: 'text-diagnostic-noop', path: 'diagnosticView',
        location: at(row.raw.length - row.raw.trimStart().length),
        message: 'Standalone testdot ignores this presentation option.', hint: 'Use canonical JSON to style the report.' }));
      continue;
    }
    let last: RegExpMatchArray | undefined;
    const argumentsText = row.raw.slice(spanEnd);
    for (const token of argumentsText.matchAll(/"[^"]*(?:"|$)|'[^']*(?:'|$)|\S+/g)) last = token;
    const token = last?.[0];
    const quote = token?.startsWith('"') || token?.startsWith("'");
    const unclosed = quote && (token!.length === 1 || token!.at(-1) !== token![0]);
    const value = (quote ? token!.slice(1, unclosed ? undefined : -1) : token ?? 'true').toLowerCase();
    const location = at(spanEnd + (last?.index ?? argumentsText.length));
    input.exportOptions = { ...input.exportOptions, handwritten: value === 'true' };
    locations['exportOptions.handwritten'] = location;
    if (unclosed || value !== 'true' && value !== 'false') diagnostics.push(context({
      severity: 'warning', code: 'text-option-value', path: 'exportOptions.handwritten', location,
      message: unclosed ? 'An unclosed option quote uses the captured native value.' : 'This handwritten value uses the native false fallback.',
      hint: 'Use !option handwritten true or false explicitly.',
    }));
  }
  return diagnostics;
}
