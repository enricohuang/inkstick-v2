/** One-based physical line and UTF-16 column in text input. */
export interface SourceLocation {
  line: number;
  column: number;
  file?: string;
  expansionTrace?: SourceLocation[];
  /** Physical columns of decoded UTF-16 units when a caption uses escapes. */
  displayColumns?: number[];
  /** Physical origins of decoded display units through source expansion. */
  displayOrigins?: SourceSpan[];
}

export interface SourceSpan {
  offset: number;
  length: number;
  location: SourceLocation;
  fixed?: boolean;
}

function sourceSpanIndex(spans: readonly SourceSpan[], offset: number): number {
  let left = 0, right = spans.length;
  while (left < right) {
    const middle = (left + right) >>> 1;
    if (spans[middle]!.offset <= offset) left = middle + 1;
    else right = middle;
  }
  return Math.max(0, left - 1);
}

export function sourceSpanLocation(spans: readonly SourceSpan[] | undefined, offset: number): SourceLocation | undefined {
  if (!spans?.length) return undefined;
  const span = spans[sourceSpanIndex(spans, offset)]!;
  const advance = span.fixed ? 0 : Math.max(0, Math.min(offset - span.offset, span.length));
  return { ...span.location, column: span.location.column + advance };
}

export function sliceSourceSpans(spans: readonly SourceSpan[], start: number, end: number): SourceSpan[] {
  const result: SourceSpan[] = [];
  for (let index = sourceSpanIndex(spans, start); index < spans.length; index++) {
    const span = spans[index]!;
    if (span.offset >= end) break;
    const from = Math.max(start, span.offset), to = Math.min(end, span.offset + span.length);
    if (from < to) result.push({
      ...span, offset: from - start, length: to - from,
      location: { ...span.location, column: span.location.column + (span.fixed ? 0 : from - span.offset) },
    });
  }
  return result;
}

export interface Diagnostic {
  severity: 'error' | 'warning';
  code: string;
  path: string;
  message: string;
  hint?: string;
  location?: SourceLocation;
  endLocation?: SourceLocation;
  sourceLine?: string;
  textLocation?: { line: number; column: number };
  expected?: string[];
  expansionTrace?: SourceLocation[];
}

export function withSourceContext(diagnostic: Diagnostic, lines: readonly string[]): Diagnostic {
  if (!diagnostic.location) return diagnostic;
  const { line, column } = diagnostic.location;
  const sourceLine = lines[line - 1];
  if (sourceLine === undefined) return diagnostic;
  const tail = sourceLine.slice(column - 1);
  const token = tail.match(/^(?:"(?:\\.|[^"\\])*"?|[^\s:,]+)/)?.[0] ?? '';
  return { ...diagnostic, sourceLine, endLocation: diagnostic.endLocation ?? { line, column: column + token.length } };
}

export function formatDiagnostic(diagnostic: Diagnostic): string {
  const { severity, path, message, hint, location, sourceLine, endLocation } = diagnostic;
  const position = location ? `${location.file ? location.file + ':' : ''}${location.line}:${location.column}: ` : '';
  const lines = [`${severity}: ${position}${path}: ${message}`];
  if (location && sourceLine !== undefined) {
    const expand = (text: string) => text.replace(/\t/g, '    ').replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g, '�');
    const text = expand(sourceLine);
    const offset = expand(sourceLine.slice(0, location.column - 1)).length;
    const start = Math.max(0, offset - 60);
    const end = Math.min(text.length, Math.max(offset + 60, start + 120));
    const prefix = start ? '…' : '';
    const tokenEnd = endLocation?.line === location.line
      ? expand(sourceLine.slice(0, endLocation.column - 1)).length : offset + 1;
    const indent = prefix.length + offset - start;
    const width = Math.max(1, Math.min(end, tokenEnd) - offset);
    const gutter = String(location.line);
    lines.push(`  ${gutter} | ${prefix}${text.slice(start, end)}${end < text.length ? '…' : ''}`);
    lines.push(`  ${' '.repeat(gutter.length)} | ${' '.repeat(indent)}${'^'.repeat(width)}`);
  }
  if (hint) lines.push(`Hint: ${hint}`);
  return lines.join('\n');
}

export interface SourceLog {
  text: string;
  location: SourceLocation;
  kind?: 'memory-dump';
}

export class DiagramError extends Error {
  declare logs?: SourceLog[];

  constructor(public diagnostics: Diagnostic[], logs?: SourceLog[]) {
    super(diagnostics.filter(diagnostic => diagnostic.severity === 'error').map(formatDiagnostic).join('\n'));
    this.name = 'DiagramError';
    if (logs?.length) this.logs = logs;
  }
}
