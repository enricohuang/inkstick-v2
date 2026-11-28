import { sliceSourceSpans, sourceSpanLocation, type SourceLocation, type SourceSpan } from '../diagnostics.js';
import { sourceLines } from '../text-source.js';

export interface PhysicalLine {
  raw: string;
  location: SourceLocation;
  origins?: SourceSpan[];
}

export interface ReaderLine extends PhysicalLine {
  origins: SourceSpan[];
}

export class SourceReadError extends Error {
  constructor(message: string, readonly location: SourceLocation, readonly hint?: string, readonly limited = false) {
    super(message);
  }
}

export function physicalLines(source: string, file?: string, included = false): PhysicalLine[] {
  const rows = sourceLines(source);
  if (included && rows.at(-1) === '') rows.pop();
  return rows.map((raw, index) => ({ raw, location: { line: index + 1, column: 1, ...(file && { file }) } }));
}

/** Recognize a balanced source JSON literal independently of its contents.
 * The shared RFC 8259 reader parses the assembled raw text afterwards. */
function assembleJson(
  first: ReaderLine, start: number, next: () => ReaderLine | undefined,
): ReaderLine {
  const stack: string[] = [], parts: string[] = [], origins: SourceSpan[] = [];
  let row = first, cursor = start, quote = false, escaped = false, output = 0;
  const locate = (line: ReaderLine, at: number) => sourceSpanLocation(line.origins, at) ?? line.location;
  for (;;) {
    for (; cursor < row.raw.length; cursor++) {
      const char = row.raw[cursor]!;
      if (quote) {
        if (escaped) escaped = false;
        else if (char === '\\') escaped = true;
        else if (char === '"') quote = false;
      } else if (char === '"') {
        quote = true;
      } else if (char === '{' || char === '[') {
        stack.push(char === '{' ? '}' : ']');
        if (stack.length > 40) throw new SourceReadError('JSON nesting exceeds 40 levels.', locate(row, cursor), undefined, true);
      } else if (char === '}' || char === ']') {
        if (stack.pop() !== char) throw new SourceReadError('Mismatched JSON delimiter.', locate(row, cursor));
        if (!stack.length) break;
      }
    }
    parts.push(row.raw);
    for (const span of row.origins) origins.push({ ...span, offset: output + span.offset });
    output += row.raw.length;
    if (!stack.length) return { raw: parts.join('\n'), location: first.location, origins };
    const more = next();
    const opening = locate(first, start);
    if (!more) throw new SourceReadError('Unclosed multiline JSON data.', opening);
    if (/^\s*@enduml\s*$/.test(more.raw)) throw new SourceReadError('Unclosed multiline JSON data before @enduml.', opening);
    origins.push({ offset: output++, length: 1, location: locate(row, row.raw.length), fixed: true });
    row = more;
    cursor = 0;
  }
}

/** PlantUML Preprocessing, “Use the preprocessor” and source continuation.
 * Keep physical coordinates for each text span when joining continued rows.
 * https://plantuml.com/preprocessing */
export function* logicalLines(rows: readonly PhysicalLine[]): Generator<ReaderLine> {
  let blockStart: SourceLocation | undefined;
  const locationAt = (line: number, column: number): SourceLocation => {
    const row = rows[line]!;
    return sourceSpanLocation(row.origins, column - 1) ?? { ...row.location, column: row.location.column + column - 1 };
  };
  const read = (index: number): ReaderLine | undefined => {
    const physical = rows[index]!.raw;
    let start = 0;
    const token = physical.trimStart();
    if (blockStart || token.startsWith("/'")) {
      const opening = blockStart ? 0 : physical.indexOf("/'") + 2;
      const end = physical.indexOf("'/", opening);
      if (end < 0) {
        blockStart ??= locationAt(index, opening - 1);
        return undefined;
      }
      blockStart = undefined;
      start = end + 2;
      if (!physical.slice(start).trim()) return undefined;
    }
    const raw = physical.slice(start);
    if (raw.trimStart().startsWith("'")) return undefined;
    const location = locationAt(index, start + 1);
    const authored = rows[index]!.origins;
    const origins = authored?.length ? sliceSourceSpans(authored, start, physical.length)
      : raw ? [{ offset: 0, length: raw.length, location }] : [];
    return { raw, location, origins };
  };
  const continued = (row: string) => /(?<!\\)\\$/.test(row);
  for (let index = 0; index < rows.length; index++) {
    const first = read(index);
    if (!first) continue;
    let current = first;
    const parts = [], origins: SourceSpan[] = [];
    let length = 0;
    for (;;) {
      const append = continued(current.raw);
      const raw = append ? current.raw.slice(0, -1) : current.raw;
      for (const span of sliceSourceSpans(current.origins, 0, raw.length))
        origins.push({ ...span, offset: length + span.offset });
      parts.push(raw);
      length += raw.length;
      if (!append) break;
      const slash = sourceSpanLocation(current.origins, raw.length) ??
        { ...current.location, column: current.location.column + raw.length };
      let next: ReaderLine | undefined;
      while (index + 1 < rows.length && !next) next = read(++index);
      if (!next) throw new SourceReadError(blockStart
        ? 'Unclosed preprocessing block comment.' : 'Unclosed source continuation; expected another line.', blockStart ?? slash);
      current = next;
    }
    const row = { raw: parts.join(''), location: first.location, origins };
    const json = /^\s*!\s*(?:(?:global|local)\s+)?\$?[A-Za-z_]\w*\s*\??=(?!=)\s*[\[{]/.exec(row.raw);
    if (!json) {
      yield row;
    } else {
      yield assembleJson(row, json[0].length - 1, () => {
        let more: ReaderLine | undefined;
        while (index + 1 < rows.length && !more) more = read(++index);
        return more;
      });
    }
  }
  if (blockStart) throw new SourceReadError('Unclosed preprocessing block comment.', blockStart);
}
