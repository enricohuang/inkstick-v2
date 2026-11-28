import type { UmlModelIdentity } from './ownership.js';
/**
 * Compare the nonnegative native value as coefficient × 10^(-scale).
 * Interchanging equivalent decimals preserves the exact authored spelling.
 */
export interface ExactTimingNumber {
  readonly text: string;
  readonly coefficient: string;
  readonly scale: number;
}
export interface NativeTimingLiteral extends ExactTimingNumber {
  readonly element: UmlModelIdentity;
  readonly kind: 'integer' | 'real' | 'unlimitedNatural';
}
export interface NativeTimingLiteralAccess {
  spend(amount?: number): void;
  limit(message: string): never;
  negative(): never;
}
export function parseExactTimingNumber(
  text: string,
  access: NativeTimingLiteralAccess,
): ExactTimingNumber {
  access.spend(text.length + 1);
  const match = /^([+-]?)((?:\d+(?:\.\d*)?|\.\d+))(?:[eE]([+-]?\d+))?$/.exec(text);
  if (!match)
    access.limit('The exact native literal has no finite decimal representation.');
  const digits = match![2]!.replace('.', '');
  if (digits.length > 256)
    access.limit('The exact native Timing literal exceeds256coefficient digits.');
  const exponent = Number(match![3] ?? '0');
  if (!Number.isSafeInteger(exponent) || Math.abs(exponent) > 1024)
    access.limit('The exact native Timing literal exceeds the bounded exponent magnitude1024.');
  const coefficient = BigInt(digits || '0');
  if (match![1] === '-' && coefficient !== 0n) access.negative();
  const fraction = match![2]!.split('.')[1]?.length ?? 0;
  return {
    text,
    coefficient: coefficient.toString(),
    scale: fraction - exponent,
  };
}
export function nativeTimingLiteral(
  element: UmlModelIdentity,
  kind: NativeTimingLiteral['kind'],
  text: string,
  access: NativeTimingLiteralAccess,
): NativeTimingLiteral {
  return { element, kind, ...parseExactTimingNumber(text, access) };
}
export function subtractExactTimingNumbers(
  left: ExactTimingNumber,
  right: ExactTimingNumber,
  spend: (amount?: number) => void,
): ExactTimingNumber {
  const scale = Math.max(left.scale, right.scale);
  spend(scale - Math.min(left.scale, right.scale) + 1);
  let coefficient =
      BigInt(left.coefficient) * 10n ** BigInt(scale - left.scale) -
      BigInt(right.coefficient) * 10n ** BigInt(scale - right.scale),
    reducedScale = scale;
  if (coefficient === 0n) return { coefficient: '0', scale: 0, text: '0' };
  while (coefficient % 10n === 0n) {
    spend();
    coefficient /= 10n;
    reducedScale--;
  }
  return {
    coefficient: coefficient.toString(),
    scale: reducedScale,
    text: coefficient.toString() + (reducedScale === 0 ? '' : 'e' + String(-reducedScale)),
  };
}
export function compareNativeTimingLiterals(
  left: ExactTimingNumber,
  right: ExactTimingNumber,
  spend: (amount?: number) => void,
): -1 | 0 | 1 {
  const scale = Math.max(left.scale, right.scale);
  spend(scale - Math.min(left.scale, right.scale) + 1);
  const a = BigInt(left.coefficient) * 10n ** BigInt(scale - left.scale),
    b = BigInt(right.coefficient) * 10n ** BigInt(scale - right.scale);
  return a < b ? -1 : a > b ? 1 : 0;
}
