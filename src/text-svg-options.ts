import { sourceSpanLocation, withSourceContext, type Diagnostic } from './diagnostics.js';
import type { SvgExportOptions } from './model.js';
import type { ExpandedLine, PreprocessedSource } from './preprocess/types.js';
import { sourceLines, type SourceMap, type TextDiagramInput } from './text-source.js';

export const svgCaptionCommand = /^\s*!option\s+(svgtitle|svgdesc)(?=\s|$)/im;

type SvgCaption = { options: SvgExportOptions; sourceMap: SourceMap };
type SourceSvgCaption = SvgCaption | { diagnostic: Diagnostic };

function readOptionValue(raw: string, start: number): { offset: number; value: string } | { offset: number; error: string; hint: string } {
  let cursor = start;
  let last: { offset: number; value: string } | undefined;
  while (cursor < raw.length) {
    if (/\s/.test(raw[cursor]!)) {
      cursor++;
      continue;
    }
    const offset = cursor;
    const mark = raw[cursor];
    if (mark !== '"' && mark !== "'") {
      while (cursor < raw.length && !/\s/.test(raw[cursor]!)) cursor++;
      last = { offset, value: raw.slice(offset, cursor) };
      continue;
    }
    cursor++;
    let value = '';
    let closed = false;
    while (cursor < raw.length) {
      const char = raw[cursor++]!;
      if (char === mark) {
        closed = true;
        break;
      }
      const next = raw[cursor];
      value += char === '\\' && (next === mark || next === '\\') ? raw[cursor++]! : char;
    }
    if (!closed) return { offset, error: 'Unclosed SVG option value.', hint: 'Close the quoted title or description.' };
    last = { offset, value };
  }
  return last ?? { offset: cursor, error: 'An SVG option needs a value.',
    hint: 'Use !option svgTitle "Title" or !option svgDesc "Description". An empty quoted value is allowed.' };
}

const physicalLocation = (row: ExpandedLine, offset: number) =>
  sourceSpanLocation(row.origins, offset) ?? { ...row.location, column: row.location.column + offset };

/** PlantUML SVG, “Option for SVG”. A quoted value forms one token.
 * For compatibility with native bare values, the final token wins.
 * Origin spans place the value in its include, configuration or callable.
 * https://plantuml.com/svg */
export function readSourceSvgOptions(source: PreprocessedSource): SourceSvgCaption | undefined {
  if (!source.svgOptionDirectives?.length) return;
  const result: SvgCaption = { options: {}, sourceMap: {} };
  for (const row of source.svgOptionDirectives) {
    const directive = svgCaptionCommand.exec(row.raw);
    if (!directive) continue;
    const field = directive[1]!.toLowerCase() === 'svgtitle' ? 'title' : 'description';
    const value = readOptionValue(row.raw, directive.index + directive[0].length);
    const location = physicalLocation(row, value.offset);
    if ('error' in value) return { diagnostic: withSourceContext({
      severity: 'error', code: 'text-syntax', path: '$', location,
      message: value.error, hint: value.hint,
      ...(location.expansionTrace && { expansionTrace: location.expansionTrace }),
    }, sourceLines(source.sources[location.file ?? '<input>'] ?? '')) };
    result.options[field] = value.value;
    result.sourceMap['exportOptions.svg.' + field] = location;
  }
  return result;
}

export function applySourceSvgOptions(input: TextDiagramInput, locations: SourceMap, caption: SvgCaption): void {
  input.exportOptions = { ...input.exportOptions, svg: { ...input.exportOptions?.svg, ...caption.options } };
  Object.assign(locations, caption.sourceMap);
}
