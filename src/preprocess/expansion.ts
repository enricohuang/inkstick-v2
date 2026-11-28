import { sliceSourceSpans, sourceSpanLocation, type SourceLocation, type SourceSpan } from '../diagnostics.js';
import { displayValue, ExpressionFailure } from './scalar-expression.js';
import type { ReaderLine } from './source.js';
import type { ExpandedLine, PreprocessValue } from './types.js';

/** A substituted value occupies the source position of its token, even
 * when it adds UTF-16 columns or crosses several output lines. */
export function expandSourceLine(
  row: ReaderLine, trace: SourceLocation[], lookup: (name: string) => PreprocessValue | undefined, maximum: number,
): ExpandedLine[] {
  const spans: SourceSpan[] = [], chunks: string[] = [];
  let length = 0;
  const append = (value: string, from: readonly SourceSpan[], position: number) => {
    for (const origin of from) {
      if (!origin.length) continue;
      const location = trace.length && !origin.location.expansionTrace
        ? { ...origin.location, expansionTrace: trace } : origin.location;
      spans.push({ ...origin, offset: length + origin.offset, location });
    }
    chunks.push(value);
    length += value.length;
    if (length > maximum) throw new ExpressionFailure('Expanded line exceeds its character budget.', position, true);
  };
  const copy = (start: number, end: number) => append(row.raw.slice(start, end), sliceSourceSpans(row.origins, start, end), start);

  let copied = 0;
  const names = /[\$%]?[A-Za-z_]\w*/g;
  for (let token = names.exec(row.raw); token; token = names.exec(row.raw)) {
    const name = token[0];
    if (token.index > 0 && !/^[\$%]/.test(name) && /[\w$%]/.test(row.raw[token.index - 1]!)) continue;
    let offset = token.index;
    let value = lookup(name);
    if (value === undefined && /^[\$%]/.test(name)) {
      value = lookup(name.slice(1));
      offset++;
    }
    if (value === undefined) continue;
    copy(copied, offset);
    const display = displayValue(value);
    const location = sourceSpanLocation(row.origins, offset) ?? row.location;
    append(display, [{ offset: 0, length: display.length, location, fixed: true }], offset);
    if (row.raw.slice(names.lastIndex, names.lastIndex + 2) === '##') names.lastIndex += 2;
    copied = names.lastIndex;
  }
  copy(copied, row.raw.length);

  let start = 0;
  return chunks.join('').split('\n').map(raw => {
    const origins = sliceSourceSpans(spans, start, start + raw.length);
    const columns = origins.flatMap(span => Array.from({ length: span.length }, (_, index) =>
      span.location.column + (span.fixed ? 0 : index)));
    const location = sourceSpanLocation(spans, start) ?? row.location;
    start += raw.length + 1;
    return { raw, location, columns, trace, origins };
  });
}
