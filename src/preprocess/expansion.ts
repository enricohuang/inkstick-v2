import { sliceSourceSpans, sourceSpanLocation, type SourceLocation, type SourceSpan } from '../diagnostics.js';
import { scanCallArguments } from './call-arguments.js';
import { displayValue, JsonInteger, JsonString, type SourceValue } from './json-values.js';
import { evaluateSourceReference, ExpressionFailure, isSourceFunction } from './scalar-expression.js';
import type { PreprocessRuntime } from './runtime.js';
import type { ReaderLine } from './source.js';
import type { ExpandedLine, SourceEmission, SourceResourceContext, SourceWork } from './types.js';

/** A substituted value occupies the source position of its token, even
 * when it adds UTF-16 columns or crosses several output lines. */
export function* expandSourceLine(
  row: ReaderLine, trace: SourceLocation[], lookup: (name: string) => SourceValue | undefined, maximum: number, step: () => void,
  runtime: PreprocessRuntime, context: SourceResourceContext,
): SourceWork<ExpandedLine[]> {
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
    let name = token[0];
    if (token.index > 0 && !/^[\$%]/.test(name) && /[\w$%]/.test(row.raw[token.index - 1]!)) continue;
    let offset = token.index;
    let value = lookup(name);
    const tight = row.raw[names.lastIndex] === '(';
    let call = tight && (isSourceFunction(name) || context.hasFunction(name));
    if (value === undefined && !call && /^[\$%]/.test(name)) {
      const bare = name.slice(1);
      value = lookup(bare);
      const bareCall = tight && context.hasFunction(bare);
      if (value !== undefined || bareCall) {
        name = bare;
        offset++;
        call = bareCall;
      }
    }
    if (value === undefined && !call) continue;
    const emission: { source?: SourceEmission } = {};
    if (call || value !== null && typeof value === 'object' && !(value instanceof JsonString || value instanceof JsonInteger)) {
      try {
        const source = row.raw.slice(offset);
        const indirectProcedure = name === '%invoke_procedure';
        const written = call && (indirectProcedure || context.hasFunction(name))
          ? scanCallArguments(source, names.lastIndex - offset) : undefined;
        const inline = written && (indirectProcedure || context.selectsSourceEmitter(name, written.args));
        const collect = (generated: SourceEmission) => { emission.source = generated; };
        // Keep the suffix outside an emitting procedure's reference. Text
        // after the call belongs to the last generated row, including dots
        // or brackets that would be access operators in a value expression.
        const reference = yield* evaluateSourceReference(inline ? source.slice(0, written.end) : source, lookup, step, runtime, {
          ...context,
          bindFunction: (target, args, at, indirect) => {
            if (inline && target === name && at === 0 && !indirect)
              return context.bindSourceCall(target, args, offset, collect);
            return context.bindFunction(target, args, offset + at, indirect);
          },
          bindIndirectProcedure: indirectProcedure
            ? (target, args) => context.bindSourceCall(target, args, offset, collect, true) : undefined,
          expandArgument: (start, end) => context.expandArgument(offset + start, offset + end),
        });
        value = reference.value;
        names.lastIndex = offset + reference.end;
      } catch (error) {
        if (!(error instanceof ExpressionFailure)) throw error;
        throw new ExpressionFailure(error.message, offset + error.offset, error.limit, error.hint);
      }
    }
    copy(copied, offset);
    if (emission.source) {
      const { kind, lines } = emission.source;
      if (kind === 'procedure' && !lines.length) context.warnEmptyProcedure(offset);
      for (const [index, line] of lines.entries()) {
        if (index) append('\n', [], offset);
        append(line.raw, line.origins ?? [{ offset: 0, length: line.raw.length, location: line.location }], offset);
      }
      // Legacy text macros resume scanning only after a one-row expansion.
      // A multiline macro has already supplied the complete remainder.
      if (kind === 'macro') {
        if (lines.length <= 1) {
          copied = names.lastIndex;
          continue;
        }
        if (row.raw.slice(names.lastIndex).trim()) context.warnMacroTail(names.lastIndex);
        copied = row.raw.length;
        break;
      }
      // PlantUML Preprocessing, “Void procedure”. Preserve the caller's
      // remainder after splicing the emitted rows. A later sigil in that
      // remainder is literal source. https://plantuml.com/preprocessing
      copy(names.lastIndex, row.raw.length);
      copied = row.raw.length;
      break;
    }
    const display = displayValue(value!);
    const location = sourceSpanLocation(row.origins, offset) ?? row.location;
    // Scan the authored row only. A generated sigil can display what
    // looks like a variable or call without starting another expansion.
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
