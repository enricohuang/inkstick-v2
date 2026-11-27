import type { NativeValueQueryName, NativeValueQueryValue } from './value-specifications.js';

// UML 2.5.1 §§8.2.3–8.2.4 define the scalar literal kinds and their notation.
export const literalCaptionQueries: Readonly<Record<string, NativeValueQueryName>> = {
  LiteralBoolean: 'booleanValue',
  LiteralInteger: 'integerValue',
  LiteralUnlimitedNatural: 'unlimitedValue',
  LiteralReal: 'realValue',
  LiteralString: 'stringValue',
  LiteralNull: 'isNull',
};

export function formatLiteralCaption(value: NativeValueQueryValue): string {
  if (value.kind === 'null') return 'null';
  return value.kind === 'string' ? JSON.stringify(value.value) : String(value.value);
}
