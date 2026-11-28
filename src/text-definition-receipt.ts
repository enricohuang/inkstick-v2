import { sourceSpanLocation, withSourceContext, type SourceLocation } from './diagnostics.js';
import type { SourceDefinition } from './preprocess/definitions.js';
import type { ExpandedLine, PreprocessedSource } from './preprocess/types.js';
import { sourceLines, type TextCompilation } from './text-source.js';

const ignoredOption = (row: ExpandedLine) =>
  /^!option\s+(svgtitle|svgdesc|handwritten)(?=\s|$)/i.exec(row.raw.trimStart())?.[1]?.toLowerCase();

/** Store output from the receipt's first pass for the caller's separate
 * import pass. A failed program can still leave a usable body prefix.
 * Match the physical closer because an expansion can emit other markers. */
export function captureDefinition(
  { id, end }: { id: string; end: SourceLocation }, expanded: PreprocessedSource, completed: boolean, sourceName?: string,
): SourceDefinition {
  const begin = expanded.lines.findIndex(row => row.raw.trim() === '@startuml');
  let finish = expanded.lines.length - 1;
  for (; finish > begin; finish--) {
    const row = expanded.lines[finish]!;
    if (row.raw.trim() === '@enduml' && row.location.file === end.file && row.location.line === end.line) break;
  }
  const closed = finish > begin;
  const body = begin < 0 ? [] : expanded.lines.slice(begin + 1, closed ? finish : undefined)
    .filter(row => !ignoredOption(row))
    .map(({ raw, location, origins }) => ({ raw, location: sourceSpanLocation(origins, 0) ?? location, origins }));
  const files = new Set<string>();
  for (const row of body) {
    for (const location of [row.location, ...(row.origins?.map(span => span.location) ?? [])]) {
      for (const at of [location, ...(location.expansionTrace ?? [])]) {
        if (at.file !== undefined && at.file !== sourceName && Object.hasOwn(expanded.sources, at.file)) files.add(at.file);
      }
    }
  }
  const sources = Object.fromEntries(Array.from(files, file => [file, expanded.sources[file]!]));
  return { id, body, ...(files.size && { sources }), ...(completed && !closed && { incomplete: true }) };
}

export function definitionReceipt(
  header: string, start: SourceLocation, expanded: PreprocessedSource,
): { reader: string; compilation: Extract<TextCompilation, { ok: true }>; expanded: PreprocessedSource } {
  const svgOptions: ExpandedLine[] = [];
  const handwritten: ExpandedLine[] = [];
  const lines = expanded.lines.filter(row => {
    const option = ignoredOption(row);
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
