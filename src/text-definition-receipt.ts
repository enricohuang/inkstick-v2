import { sourceSpanLocation, withSourceContext, type SourceLocation } from './diagnostics.js';
import type { ExpandedLine, PreprocessedSource } from './preprocess/types.js';
import { sourceLines, type TextCompilation } from './text-source.js';

export function definitionReceipt(
  header: string, start: SourceLocation, expanded: PreprocessedSource,
): { reader: string; compilation: Extract<TextCompilation, { ok: true }>; expanded: PreprocessedSource } {
  const svgOptions: ExpandedLine[] = [];
  const handwritten: ExpandedLine[] = [];
  const lines = expanded.lines.filter(row => {
    const option = /^!option\s+(svgtitle|svgdesc|handwritten)(?=\s|$)/i.exec(row.raw.trimStart())?.[1]?.toLowerCase();
    if (!option) return true;
    (option === 'handwritten' ? handwritten : svgOptions).push(row);
    return false;
  });
  const diagnostics = [...expanded.diagnostics];
  for (const row of [...svgOptions, ...handwritten]) {
    const leading = row.raw.length - row.raw.trimStart().length;
    const location = sourceSpanLocation(row.origins, leading) ?? row.location;
    const source = expanded.sources[location.file ?? '<input>'] ?? '';
    diagnostics.push(withSourceContext({
      severity: 'warning', code: 'text-definition-option-noop', path: '$', location,
      message: 'A definition receipt ignores body export options.',
      hint: 'Put presentation options in the importing UML diagram, or use canonical exportOptions for the receipt.',
    }, sourceLines(source)));
  }
  const receipt = { ...expanded, source: lines.map(row => row.raw).join('\n'), lines,
    ...(svgOptions.length && { svgOptionDirectives: svgOptions }),
    ...(handwritten.length && { handwrittenOptionDirectives: handwritten }) };

  // PlantUML Sources, “Include with definition identifier (on the same
  // file)”. A receipt displays the authored header. Its expanded body
  // remains source data for later imports, separate from this diagram.
  // https://plantuml.com/sources
  const compilation: Extract<TextCompilation, { ok: true }> = {
    ok: true, sourceStyleFamily: 'sequence', diagnostics,
    input: { type: 'sequence', title: header, textFormat: 'plain', participants: [], events: [] },
    sourceMap: { $: start, title: start }, preprocessed: receipt,
  };
  return { reader: `@startuml\ntitle\n${header}\nend title\n@enduml\n`, compilation, expanded: receipt };
}
