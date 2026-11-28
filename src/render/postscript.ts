import { apply, finite, identity, type Matrix, type Point } from './svg-scene.js';
import type { Segment } from './svg-path.js';
import { decimalNumber } from './decimal-number.js';

export function postscriptNumber(value: number): string {
  return decimalNumber(finite(value));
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
