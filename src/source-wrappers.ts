import { withSourceContext, type Diagnostic, type SourceLocation } from './diagnostics.js';
import { sourceLines } from './text-source.js';

interface SourceEnvelope {
  source: string;
  start: SourceLocation;
  lineOffset: number;
  sourceId?: string;
  outputName?: string;
  sourceIdLocation?: SourceLocation;
  outputNameLocation?: SourceLocation;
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
  sourceId?: string;
  outputName?: string;
  sourceIdColumn?: number;
  outputNameColumn?: number;
}

/**
 * The wrapper, optional source ID and filename spellings come from the
 * "How and where diagrams can be written", "File naming" and "Include with
 * identifier" sections of PlantUML's public source guide.
 * https://plantuml.com/sources
 */
function marker(line: string): Marker | undefined {
  const leading = line.length - line.trimStart().length;
  const comment = /^(\/{2,}|\/\*+|\*+|<!--|'|%|#)\s*/.exec(line.slice(leading));
  const offset = leading + (comment?.[0].length ?? 0);
  const token = /^@(start|end)([A-Za-z0-9_]+)/.exec(line.slice(offset));
  if (!token) return undefined;
  const prefix = comment?.[1];
  return {
    command: token[1] === 'start' ? 'start' : 'end',
    family: token[2]!,
    column: offset + 1,
    ...(prefix ? { prefix: prefix.startsWith('/*') ? '*' : prefix } : {}),
    tail: line.slice(offset + token[0].length),
    tailColumn: offset + token[0].length + 1,
  };
}

function openEnvelope(header: Marker, line: number): OpenEnvelope {
  let tail = header.tail;
  let column = header.tailColumn;
  const id = /^\(id=([^)]*)\)/.exec(tail);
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
    marker: header, line, rows: [' '.repeat(header.column - 1) + '@startuml'],
    ...(id ? { sourceId: id[1]!, sourceIdColumn: header.tailColumn + 4 } : {}),
    ...(outputName ? { outputName, outputNameColumn: column } : {}),
  };
}

function maskPrefix(line: string, prefix: string | undefined): string {
  if (!prefix) return line;
  const leading = line.length - line.trimStart().length;
  return line.startsWith(prefix, leading)
    ? ' '.repeat(leading + prefix.length) + line.slice(leading + prefix.length)
    : line;
}

export function extractSourceEnvelopes(source: string, sourceName?: string) {
  const lines = sourceLines(source);
  const documents: SourceEnvelope[] = [];
  const diagnostics: Diagnostic[] = [];
  const outsideVersions: SourceLocation[] = [];
  let open: OpenEnvelope | undefined;
  let wrapped = false;
  const location = (line: number, column: number): SourceLocation =>
    ({ line, column, ...(sourceName === undefined ? {} : { file: sourceName }) });
  const report = (
    severity: Diagnostic['severity'], code: string, message: string, at: SourceLocation, hint: string,
  ) => diagnostics.push(withSourceContext({ severity, code, path: '$', message, location: at, hint }, lines));
  const discard = (previous: OpenEnvelope) => report(
    'warning', 'text-wrapper-discarded',
    'An unfinished UML document was discarded before another wrapper or end of file.',
    location(previous.line, previous.marker.column),
    'Close it with @enduml before the next @startuml. Native source-file extraction also discards unfinished documents.',
  );

  for (const [index, text] of lines.entries()) {
    const line = index + 1;
    const header = marker(text);
    if (header?.command === 'start') {
      wrapped = true;
      if (open) discard(open);
      open = undefined;
      if (!/^uml/i.test(header.family)) {
        report('error', 'text-unsupported', 'The @start' + header.family + ' catalog is outside UML/flowchart source support.',
          location(line, header.column), 'Use @startuml for UML/flowcharts; the non-UML catalog is excluded.');
      } else {
        open = openEnvelope(header, line);
      }
    } else if (header?.command === 'end') {
      if (!open) continue;
      open.rows.push(' '.repeat(header.column - 1) + '@enduml');
      documents.push({
        source: open.rows.join('\n'),
        start: location(open.line, open.marker.column),
        lineOffset: open.line - 1,
        ...(open.sourceId !== undefined ? {
          sourceId: open.sourceId, sourceIdLocation: location(open.line, open.sourceIdColumn!),
        } : {}),
        ...(open.outputName !== undefined ? {
          outputName: open.outputName, outputNameLocation: location(open.line, open.outputNameColumn!),
        } : {}),
      });
      open = undefined;
    } else if (open) {
      open.rows.push(maskPrefix(text, open.marker.prefix));
    } else if (/^\s*uml\s+\d+\.\d+(?:\.\d+)?\s*$/.test(text)) {
      outsideVersions.push(location(line, text.length - text.trimStart().length + 1));
    }
  }

  if (!wrapped) return {
    documents: [{ source, start: location(1, 1), lineOffset: 0 }] as SourceEnvelope[],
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
