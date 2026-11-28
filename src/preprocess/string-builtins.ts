import { ExpressionFailure } from './expression-failure.js';
import { displayValue, type SourceValue } from './json-values.js';

type TextBuiltin = {
  argumentCount: number | readonly [number, number];
  apply: (args: readonly SourceValue[], offset: number) => SourceValue;
};

/** PlantUML Preprocessing, “Builtin functions”, %substr.
 * Java SE 21 String defines UTF-16 code-unit positions. An out-of-range
 * start yields empty text before the optional length is used.
 * https://plantuml.com/preprocessing
 * https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/lang/String.html */
function substring(args: readonly SourceValue[], offset: number): string {
  const [value, startValue, lengthValue] = args;
  const text = displayValue(value!);
  const start = typeof startValue === 'number' ? startValue : 0;
  if (start >= text.length) return '';
  const length = args.length < 3 ? text.length - start : typeof lengthValue === 'number' ? lengthValue : 0;
  if (start < 0 || length < 0) throw new ExpressionFailure('Substring starts or ends before zero.', offset, false,
    'Use nonnegative substring positions and lengths; positions beyond the text produce an empty string.');
  return text.slice(start, start + length);
}

// These functions consume display strings. JSON numbers retain the
// original spelling through the same conversion used by interpolation.
export const stringBuiltins: ReadonlyMap<string, TextBuiltin> = new Map<string, TextBuiltin>([
  ['%string', { argumentCount: 1, apply: ([value]) => displayValue(value!) }],
  ['%strlen', { argumentCount: 1, apply: ([value]) => displayValue(value!).length }],
  ['%upper', { argumentCount: 1, apply: ([value]) => displayValue(value!).toUpperCase() }],
  ['%lower', { argumentCount: 1, apply: ([value]) => displayValue(value!).toLowerCase() }],
  ['%strpos', { argumentCount: 2, apply: ([text, search]) => displayValue(text!).indexOf(displayValue(search!)) }],
  ['%substr', { argumentCount: [2, 3], apply: substring }],
]);
