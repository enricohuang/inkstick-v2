import { apply, finite, identity, type Matrix, type Point } from './svg-scene.js';
import type { Segment } from './svg-path.js';

export function postscriptNumber(value: number): string {
  finite(value);
  // PostScript literals use capital E for exponents. Round-trip exact decimal
  // coordinates with an ordinary decimal expansion for older EPS readers.
  const [mantissa, exponent] = String(value).toLowerCase().split('e');
  if (exponent === undefined) return mantissa!;
  const digits = mantissa!.replace('-', '').replace('.', '');
  const offset = mantissa!.replace('-', '').split('.')[0]!.length + Number(exponent);
  const sign = value < 0 ? '-' : '';
  if (offset <= 0) return sign + '0.' + '0'.repeat(-offset) + digits;
  if (offset >= digits.length) return sign + digits + '0'.repeat(offset - digits.length);
  return sign + digits.slice(0, offset) + '.' + digits.slice(offset);
}
export const postscriptOperands = (values: readonly number[]) => values.map(postscriptNumber).join(' ');

// Adobe PostScript Language Reference 3rd ed. §§4.3 and 4.4.1. The CTM is
// applied as each path is built. Only validated numeric operands reach it.
// https://www.adobe.com/jp/print/postscript/pdfs/PLRM.pdf
export function postscriptPath(segments: readonly Segment[], matrix: Matrix = identity): string {
  const point = (end: Point) => postscriptOperands(apply(end, matrix));
  return 'newpath\n' + segments.map(segment => {
    switch (segment.kind) {
      case 'close': return 'closepath';
      case 'move': return `${point(segment.end)} moveto`;
      case 'line': return `${point(segment.end)} lineto`;
      case 'cubic': return `${point(segment.first)} ${point(segment.second)} ${point(segment.end)} curveto`;
    }
  }).join('\n');
}
