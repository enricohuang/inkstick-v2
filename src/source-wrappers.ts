import { withSourceContext, type Diagnostic, type SourceLocation } from './diagnostics.js';
import type { PhysicalLine } from './preprocess/source.js';
import { sourceCommandOrigin, sourceLines, type SourceMap, type TextCompilation } from './text-source.js';

interface SourceEnvelope {
  source: string;
  scope?: string;
  start: SourceLocation;
  lineOffset: number;
  sourceId?: string;
  outputName?: string;
  sourceIdLocation?: SourceLocation;
  outputNameLocation?: SourceLocation;
  definitionHeader?: string;
  definition?: { id: string; end: SourceLocation };
  readerRows?: readonly PhysicalLine[];
}
interface Marker {
  command: 'start' | 'end';
  family: string;
  column: number;
  prefix?: string;
  tail: string;
  tailColumn: number;
}
interface OpenEnvelope {
  marker: Marker;
  line: number;
  rows: string[];
  paused: boolean;
  sourceId?: string;
  outputName?: string;
  sourceIdColumn?: number;
  outputNameColumn?: number;
  definitionHeader?: string;
  definitionId?: string;
}

export function sourceMarker(line: string): { text: string; column: number; prefix?: string } {
  const leading = line.length - line.trimStart().length;
  const comment = /^(\/{2,}|\/\*+|\*+|<!--|'|%|#)\s*/.exec(line.slice(leading));
  const offset = leading + (comment?.[0].length ?? 0);
  const prefix = comment?.[1];
  return {
    text: line.slice(offset), column: offset + 1,
    ...(prefix ? { prefix: prefix.startsWith('/*') ? '*' : prefix } : {}),
  };
}

/**
 * PlantUML sources, “How and where diagrams can be written”, “File
 * naming” and “Include with identifier” define the wrapper and its
 * optional source ID/name. https://plantuml.com/sources
 */
function marker(line: ReturnType<typeof sourceMarker>): Marker | undefined {
  const token = /^@(start|end)([A-Za-z0-9_]+)/.exec(line.text);
  if (!token) return undefined;
  return {
    command: token[1] === 'start' ? 'start' : 'end',
    family: token[2]!, column: line.column, prefix: line.prefix,
    tail: line.text.slice(token[0].length), tailColumn: line.column + token[0].length,
  };
}

export function sourceEnvelopeMarker(line: string): Marker | undefined {
  return marker(sourceMarker(line));
}

function openEnvelope(header: Marker, line: number, definitionHeader?: string): OpenEnvelope {
  let tail = header.tail;
  let column = header.tailColumn;
  const id = (header.family.toLowerCase() === 'def' ? /^\(id=([^)]*)\)/i : /^\(id=([^)]*)\)/).exec(tail);
  if (id) {
    tail = tail.slice(id[0].length);
    column += id[0].length;
  } else if (tail.startsWith('(') && !/^\(\s/.test(tail)) {
    const close = tail.indexOf(')');
    tail = close === -1 ? '' : tail.slice(close + 1);
    column += close + 1;
  } else if (/^\(\s/.test(tail)) {
    tail = tail.slice(1);
    column++;
  }
  // A whitespace-bearing definition ID also exposes the remainder
  // of the header as its native output name.
  if (id && definitionHeader && /^@startdef\(id=.*\)$/i.test(definitionHeader) && /\s/.test(id[1]!)) {
    const split = definitionHeader.search(/\s/);
    tail = definitionHeader.slice(split + 1);
    column = header.column + split + 1;
  }
  const braced = tail.startsWith('{');
  if (braced) {
    tail = tail.slice(1);
    column++;
  }
  column += tail.length - tail.trimStart().length;
  let outputName = tail.trimStart().split(',')[0]!;
  if (braced) outputName = outputName.split('}')[0]!;
  if (outputName.startsWith('""')) {
    const rest = outputName.slice(2);
    column += outputName.length - rest.trimStart().length;
    outputName = rest.trimStart();
  }
  outputName = outputName.trim();
  if (outputName.startsWith('"')) {
    outputName = /^"([^"]*)"\s*$/.exec(outputName)?.[1] ?? '';
    column++;
  }
  if (/[<>]/.test(outputName)) outputName = '';
  return {
    marker: header, line, rows: [' '.repeat(header.column - 1) + '@startuml'], paused: false,
    ...(definitionHeader !== undefined && { definitionHeader }),
    ...(id ? { sourceId: id[1]!, sourceIdColumn: header.tailColumn + 4 } : {}),
    ...(outputName ? { outputName, outputNameColumn: column } : {}),
  };
}

export function maskPrefix(line: string, prefix: string | undefined): string {
  if (!prefix) return line;
  const leading = line.length - line.trimStart().length;
  return line.startsWith(prefix, leading)
    ? ' '.repeat(leading + prefix.length) + line.slice(leading + prefix.length)
    : line;
}

/** Included files share root wrapper spelling while selecting their bodies separately. */
export function sourceEnvelopeHeader(line: string): (Marker & { sourceId?: string; outputName?: string }) | undefined {
  const header = marker(sourceMarker(line));
  if (!header || header.command === 'end') return header;
  const { sourceId, outputName } = openEnvelope(header, 1);
  return { ...header, ...(sourceId !== undefined && { sourceId }), ...(outputName !== undefined && { outputName }) };
}

export function extractSourceEnvelopes(
  source: string, sourceName?: string,
  composed?: { rows: readonly PhysicalLine[]; sources: ReadonlyMap<string, string> },
) {
  const original = sourceLines(source);
  const lines = composed ? composed.rows.map(row => row.raw) : original;
  const excerpts = new Map<string, string[]>([[sourceName ?? '<input>', original]]);
  const documents: SourceEnvelope[] = [];
  const diagnostics: Diagnostic[] = [];
  const outsideVersions: SourceLocation[] = [];
  let open: OpenEnvelope | undefined;
  let wrapped = false;
  const location = (line: number, column: number): SourceLocation => {
    const origin = composed?.rows[line - 1]?.location;
    return origin ? { ...origin, column: origin.column + column - 1 }
      : { line, column, ...(sourceName === undefined ? {} : { file: sourceName }) };
  };
  const context = (at: SourceLocation): string[] => {
    const file = at.file ?? '<input>';
    if (!excerpts.has(file)) excerpts.set(file, sourceLines(composed?.sources.get(file) ?? source));
    return excerpts.get(file)!;
  };
  const report = (
    severity: Diagnostic['severity'], code: string, message: string, at: SourceLocation, hint: string,
  ) => diagnostics.push(withSourceContext({ severity, code, path: '$', message, location: at, hint }, context(at)));
  const discard = (previous: OpenEnvelope) => report(
    'warning', 'text-wrapper-discarded',
    'An unfinished UML document was discarded before another wrapper or end of file.',
    location(previous.line, previous.marker.column),
    'Close it with @enduml before the next @startuml. Native source-file extraction also discards unfinished documents.',
  );

  for (const [index, text] of lines.entries()) {
    const line = index + 1;
    const control = sourceMarker(text);
    const header = marker(control);
    if (header?.command === 'start') {
      wrapped = true;
      if (open) discard(open);
      open = undefined;
      const definitionHeader = /^def/i.test(header.family) ? control.text.trimEnd() : undefined;
      if (!/^uml/i.test(header.family) && definitionHeader === undefined) {
        report('error', 'text-unsupported', 'The @start' + header.family + ' catalog is outside UML/flowchart source support.',
          location(line, header.column), 'Use @startuml for UML/flowcharts; the non-UML catalog is excluded.');
      } else {
        open = openEnvelope(header, line, definitionHeader);
        // PlantUML Sources, “Include with definition identifier (on the
        // same file)”. Decorated, named, and indented headers are still
        // receipts. Only the entire bare header declares an import ID.
        // https://plantuml.com/sources
        if (definitionHeader !== undefined) open.definitionId = /^@startdef\(id=(.*)\)$/i.exec(text)?.[1];
      }
    } else if (header?.command === 'end') {
      if (!open) continue;
      const reader = open.rows;
      reader.push(' '.repeat(header.column - 1) + '@enduml');
      documents.push({
        source: reader.join('\n'),
        scope: lines.slice(open.line - 1, index + 1).join('\n'),
        start: location(open.line, open.marker.column),
        lineOffset: open.line - 1,
        ...(composed && { readerRows: composed.rows.slice(open.line - 1, index + 1)
          .map((row, offset) => ({ ...row, raw: reader[offset]! })) }),
        ...(open.definitionHeader !== undefined && { definitionHeader: open.definitionHeader }),
        ...(open.definitionId !== undefined && { definition: { id: open.definitionId, end: location(line, header.column) } }),
        ...(open.sourceId !== undefined ? {
          sourceId: open.sourceId, sourceIdLocation: location(open.line, open.sourceIdColumn!),
        } : {}),
        ...(open.outputName !== undefined ? {
          outputName: open.outputName, outputNameLocation: location(open.line, open.outputNameColumn!),
        } : {}),
      });
      open = undefined;
    } else if (open) {
      // PlantUML sources, “Put PlantUML directives on programming source
      // code”. Keep one row per physical line and pad appended payloads to
      // their original columns before passing them to a family reader.
      // https://plantuml.com/sources
      const directive = /^@(pause|unpause|append)(?:\s+(.*))?$/d.exec(control.text.trimEnd());
      let row = '';
      if (directive?.[1] === 'pause') open.paused = true;
      else if (open.paused) {
        if (directive?.[1] === 'unpause') open.paused = false;
        else if (directive?.[1] === 'append' && directive[2]) {
          const column = control.column + directive.indices![2]![0];
          row = ' '.repeat(column - 1) + directive[2];
        }
      } else if (directive && open.definitionHeader !== undefined) {
        row = maskPrefix(text, open.marker.prefix);
      } else if (directive) {
        report('error', 'text-syntax', 'This transport command requires an active @pause.',
          location(line, control.column), 'Add @pause before embedded host code; use @append for a UML line or @unpause to resume the UML body.');
      } else row = maskPrefix(text, open.marker.prefix);
      open.rows.push(row);
    } else if (/^\s*uml\s+\d+\.\d+(?:\.\d+)?\s*$/.test(text)) {
      outsideVersions.push(location(line, text.length - text.trimStart().length + 1));
    }
  }

  if (!wrapped) return {
    documents: [{ source: composed ? lines.join('\n') : source, start: location(1, 1), lineOffset: 0,
      ...(composed && { readerRows: composed.rows }) }] as SourceEnvelope[],
    diagnostics, wrapped,
  };
  if (open) {
    if (documents.length) discard(open);
    else {
      report('error', 'text-syntax', 'The UML source has no closed document.',
        location(lines.length, lines.at(-1)!.length + 1), 'Add @enduml on its own line to close this document.');
      diagnostics.at(-1)!.expected = ['@enduml'];
    }
  }
  for (const at of outsideVersions) report(
    'error', 'text-syntax', 'A UML version declaration must be inside its document envelope.', at,
    'Move uml VERSION between @startuml and @enduml in each document. Declared versions must never be silently replaced by the default profile.',
  );
  if (documents.length > 1000) report('error', 'text-unsupported',
    'This source exceeds the 1000-document collection budget.', documents[1000]!.start, 'Split it into smaller document sets.');
  return { documents, diagnostics, wrapped };
}

/** Map compact-reader positions back to the original host source. */
export function locateSourceEnvelope(
  compiled: TextCompilation, document: SourceEnvelope, lines: readonly string[],
): { diagnostics: Diagnostic[]; sourceMap: SourceMap } {
  const position = (value: SourceLocation): SourceLocation => ({
    ...value, line: value.line + document.lineOffset,
    ...(document.start.file === undefined ? {} : { file: document.start.file }),
    ...(value.displayOrigins && { displayOrigins: value.displayOrigins.map(span => ({
      ...span, location: position(span.location),
    })) }),
  });
  const diagnostics = compiled.diagnostics.map(row => withSourceContext({
    ...row,
    ...(row.location && { location: position(row.location) }),
    ...(row.endLocation && { endLocation: position(row.endLocation) }),
  }, lines));
  // A standalone specimen starts at its command. Ordinary UML document
  // roots point to their envelope, which may carry names and identifiers.
  const localRoot = compiled[sourceCommandOrigin] && compiled.sourceMap?.$;
  const sourceMap: SourceMap = { $: localRoot ? position(localRoot) : document.start };
  for (const [path, local] of Object.entries(compiled.sourceMap ?? {})) if (path !== '$') sourceMap[path] = position(local);
  return { diagnostics, sourceMap };
}
