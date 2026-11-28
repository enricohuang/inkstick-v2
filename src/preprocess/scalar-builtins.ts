import { ExpressionFailure } from './expression-failure.js';
import { sourceDisplayControls } from '../text-display.js';
import { integerOrZero, parseSourceInteger } from './integers.js';
import { appendJson, mergeJson, removeJson, setJson } from './json-edits.js';
import { displayValue, isJsonObject, jsonEntries, JsonInteger, JsonNumber, JsonString, type SourceValue } from './json-values.js';

type ScalarBuiltin = {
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
  const start = integerOrZero(startValue);
  if (start >= text.length) return '';
  const length = args.length < 3 ? text.length - start : integerOrZero(lengthValue);
  if (start < 0 || length < 0) throw new ExpressionFailure('Substring starts or ends before zero.', offset, false,
    'Use nonnegative substring positions and lengths; positions beyond the text produce an empty string.');
  return text.slice(start, start + length);
}

function remainder([dividend, divisor]: readonly SourceValue[], offset: number): number {
  const by = integerOrZero(divisor);
  if (by === 0) throw new ExpressionFailure('Division by zero.', offset);
  return integerOrZero(dividend) % by || 0;
}

function hexadecimal([value]: readonly SourceValue[], offset: number): number {
  try {
    return parseSourceInteger(displayValue(value!), offset, 16);
  } catch (error) {
    if (!(error instanceof ExpressionFailure)) throw error;
    return 0;
  }
}

// PlantUML Preprocessing, “Builtin functions”. %chr produces one code
// point and uses NUL for an out-of-range integer. Keep it in the semantic
// string. XML 1.0 §2.2 controls only the visible SVG projection.
// https://plantuml.com/preprocessing
// https://www.w3.org/TR/xml/#charsets
function character([value]: readonly SourceValue[]): string {
  const point = integerOrZero(value);
  return String.fromCodePoint(point >= 0 && point <= 0x10ffff ? point : 0);
}

/** PlantUML Preprocessing JSON, “%get_json_keys” and “%size”. Repeated
 * names count as separate entries and key iteration uses authored order.
 * RFC 8259 §4 allows readers to observe repeated names differently.
 * https://plantuml.com/preprocessing-json
 * https://www.rfc-editor.org/rfc/rfc8259.html#section-4 */
function jsonKeys([input]: readonly SourceValue[], offset: number): SourceValue[] {
  if (Array.isArray(input)) return [];
  if (!isJsonObject(input!)) throw new ExpressionFailure('Expected a JSON object.', offset);
  return jsonEntries(input).map(([key]) => new JsonString(key));
}

function jsonSize([value]: readonly SourceValue[]): number {
  if (typeof value === 'string' || Array.isArray(value)) return value.length;
  return isJsonObject(value!) ? jsonEntries(value).length : 0;
}

function jsonType([value]: readonly SourceValue[]): string {
  if (value === null) return 'json';
  if (value instanceof JsonNumber || value instanceof JsonInteger) return 'number';
  if (value instanceof JsonString) return 'string';
  return Array.isArray(value) ? 'array' : typeof value;
}

function jsonKeyExists([value, key]: readonly SourceValue[]): number {
  const name = key instanceof JsonString ? key.text : key;
  return Number(typeof name === 'string' && isJsonObject(value!) && Object.hasOwn(value, name));
}

// PlantUML Preprocessing, “Escape function”, and Newline migration.
// Escape characters are written once. A physical break feeds two rows
// to the diagram reader with the original per-span source locations.
// https://plantuml.com/preprocessing
// https://plantuml.com/newline
export const scalarBuiltins: ReadonlyMap<string, ScalarBuiltin> = new Map<string, ScalarBuiltin>([
  ['%dollar', { argumentCount: 0, apply: () => '$' }],
  ['%percent', { argumentCount: 0, apply: () => '%' }],
  ['%breakline', { argumentCount: 0, apply: () => '\n' }],
  ['%n', { argumentCount: 0, apply: () => sourceDisplayControls.newline }],
  ['%newline', { argumentCount: 0, apply: () => sourceDisplayControls.newline }],
  ['%backslash', { argumentCount: 0, apply: () => sourceDisplayControls.backslash }],
  ['%tab', { argumentCount: 0, apply: () => sourceDisplayControls.tab }],
  ['%left_align', { argumentCount: 0, apply: () => sourceDisplayControls.left }],
  ['%right_align', { argumentCount: 0, apply: () => sourceDisplayControls.right }],
  ['%string', { argumentCount: 1, apply: ([value]) => displayValue(value!) }],
  ['%strlen', { argumentCount: 1, apply: ([value]) => displayValue(value!).length }],
  ['%upper', { argumentCount: 1, apply: ([value]) => displayValue(value!).toUpperCase() }],
  ['%lower', { argumentCount: 1, apply: ([value]) => displayValue(value!).toLowerCase() }],
  ['%strpos', { argumentCount: 2, apply: ([text, search]) => displayValue(text!).indexOf(displayValue(search!)) }],
  ['%substr', { argumentCount: [2, 3], apply: substring }],
  ['%intval', { argumentCount: 1, apply: ([value], offset) => parseSourceInteger(displayValue(value!), offset) }],
  ['%mod', { argumentCount: 2, apply: remainder }],
  ['%dec2hex', { argumentCount: 1, apply: ([value]) => (integerOrZero(value) >>> 0).toString(16) }],
  ['%hex2dec', { argumentCount: 1, apply: hexadecimal }],
  ['%chr', { argumentCount: 1, apply: character }],
  ['%ord', { argumentCount: 1, apply: ([value]) => displayValue(value!).codePointAt(0) ?? 0 }],
  ['%size', { argumentCount: 1, apply: jsonSize }],
  ['%get_json_type', { argumentCount: 1, apply: jsonType }],
  ['%get_json_keys', { argumentCount: 1, apply: jsonKeys }],
  ['%json_key_exists', { argumentCount: 2, apply: jsonKeyExists }],
  ['%json_add', { argumentCount: [2, 3], apply: appendJson }],
  ['%json_remove', { argumentCount: 2, apply: removeJson }],
  ['%json_set', { argumentCount: [2, 3], apply: setJson }],
  ['%json_merge', { argumentCount: 2, apply: mergeJson }],
]);
