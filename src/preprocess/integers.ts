import { ExpressionFailure } from './expression-failure.js';
import type { SourceValue } from './json-values.js';

export const minimumSourceInteger = -2_147_483_648;
export const maximumSourceInteger = 2_147_483_647;
const outOfRange = (offset: number) =>
  new ExpressionFailure('Integer is outside the signed 32-bit preprocessing range.', offset);

export function sourceInteger(value: number, offset: number): number {
  if (!Number.isInteger(value) || value < minimumSourceInteger || value > maximumSourceInteger)
    throw outOfRange(offset);
  return value || 0;
}

export function integerOrZero(value: SourceValue | undefined): number {
  return typeof value === 'number' ? value : 0;
}

// Unicode 15.0.0 Decimal_Number zeros in the BMP, in code point order.
// See third_party/unicode/DECIMAL-DIGITS.md for data and license.
const decimalZeros = [
  0x0030, 0x0660, 0x06f0, 0x07c0, 0x0966, 0x09e6, 0x0a66, 0x0ae6, 0x0b66, 0x0be6,
  0x0c66, 0x0ce6, 0x0d66, 0x0de6, 0x0e50, 0x0ed0, 0x0f20, 0x1040, 0x1090, 0x17e0,
  0x1810, 0x1946, 0x19d0, 0x1a80, 0x1a90, 0x1b50, 0x1bb0, 0x1c40, 0x1c50, 0xa620,
  0xa8d0, 0xa900, 0xa9d0, 0xa9f0, 0xaa50, 0xabf0, 0xff10,
];

function decimalDigit(unit: number): number {
  if (unit >= 0x30 && unit <= 0x39) return unit - 0x30;
  const zero = decimalZeros.find(first => unit >= first && unit < first + 10);
  return zero === undefined ? -1 : unit - zero;
}

function hexadecimalDigit(unit: number): number {
  const ascii = unit >= 0xff21 && unit <= 0xff46 ? unit - 0xfee0 : unit;
  const lower = ascii | 0x20;
  return lower >= 0x61 && lower <= 0x66 ? lower - 0x61 + 10 : -1;
}

/** PlantUML Preprocessing, “Builtin functions”, %intval and %hex2dec. Java SE 21
 * Integer.parseInt(String, int) classifies each UTF-16 unit with
 * Character.digit(char, int). Supplementary digits take two such units.
 * https://plantuml.com/preprocessing
 * https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/lang/Integer.html#parseInt(java.lang.String,int) */
export function parseSourceInteger(text: string, offset: number, radix: 10 | 16 = 10): number {
  const negative = text.startsWith('-');
  const start = negative || text.startsWith('+') ? 1 : 0;
  const bound = negative ? -minimumSourceInteger : maximumSourceInteger;
  const invalid = () => new ExpressionFailure('Expected a signed integer string.', offset, false,
    'Use decimal digits without whitespace, or valid hexadecimal digits for %hex2dec.');
  if (start === text.length) throw invalid();
  let magnitude = 0;
  for (let index = start; index < text.length; index++) {
    const unit = text.charCodeAt(index);
    let digit = decimalDigit(unit);
    if (digit < 0 && radix === 16) digit = hexadecimalDigit(unit);
    if (digit < 0) throw invalid();
    magnitude = magnitude * radix + digit;
    if (magnitude > bound) throw outOfRange(offset);
  }
  return negative && magnitude !== 0 ? -magnitude : magnitude;
}
