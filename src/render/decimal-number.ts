/** PDF and PostScript streams use ordinary decimal geometry tokens. */
export function decimalNumber(value: number): string {
  if (!Number.isFinite(value)) throw new RangeError('Print dimensions need finite numeric values.');
  const [mantissa, exponent] = String(value).toLowerCase().split('e');
  if (exponent === undefined) return mantissa!;
  const digits = mantissa!.replace('-', '').replace('.', '');
  const offset = mantissa!.replace('-', '').split('.')[0]!.length + Number(exponent);
  const sign = value < 0 ? '-' : '';
  if (offset <= 0) return sign + '0.' + '0'.repeat(-offset) + digits;
  if (offset >= digits.length) return sign + digits + '0'.repeat(offset - digits.length);
  return sign + digits.slice(0, offset) + '.' + digits.slice(offset);
}
