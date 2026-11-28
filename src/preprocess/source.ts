import type { SourceLocation, SourceSpan } from '../diagnostics.js';
import { sourceLines } from '../text-source.js';

export interface ReaderLine {
  raw: string;
  location: SourceLocation;
  origins: SourceSpan[];
}

export class SourceReadError extends Error {
  constructor(message: string, readonly location: SourceLocation) {
    super(message);
  }
}

/** PlantUML Preprocessing, “Use the preprocessor” and source continuation.
 * Keep physical coordinates for each text span when joining continued rows.
 * https://plantuml.com/preprocessing */
export function* logicalLines(source: string, file: string | undefined, included: boolean): Generator<ReaderLine> {
  const rows = sourceLines(source);
  if (included && rows.at(-1) === '') rows.pop();
  let blockStart: SourceLocation | undefined;
  const locationAt = (line: number, column: number): SourceLocation => ({
    line: line + 1, column, ...(file && { file }),
  });
  const read = (index: number): ReaderLine | undefined => {
    const physical = rows[index]!;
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
    return { raw, location, origins: raw ? [{ offset: 0, length: raw.length, location }] : [] };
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
      if (raw) origins.push({ offset: length, length: raw.length, location: current.location });
      parts.push(raw);
      length += raw.length;
      if (!append) break;
      const slash = { ...current.location, column: current.location.column + raw.length };
      let next: ReaderLine | undefined;
      while (index + 1 < rows.length && !next) next = read(++index);
      if (!next) throw new SourceReadError(blockStart
        ? 'Unclosed preprocessing block comment.' : 'Unclosed source continuation; expected another line.', blockStart ?? slash);
      current = next;
    }
    yield { raw: parts.join(''), location: first.location, origins };
  }
  if (blockStart) throw new SourceReadError('Unclosed preprocessing block comment.', blockStart);
}
