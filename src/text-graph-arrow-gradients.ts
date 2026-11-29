import type { ArrowShaft, DiagramEdge, StyleRule } from './model.js';
import type { SourceMap } from './text-source.js';

/** An authored source color supplies both inks. Record the resets once
 * in the canonical model. A colorless parallel slot inherits its pen. */
export function clearInlineGraphArrowGradients(
  edges: readonly DiagramEdge[], rules: readonly StyleRule[] | undefined, map: SourceMap,
): void {
  const gradients = rules?.some(({ selector, style }) => selector.target === 'edge' &&
    (('strokeGradient' in style && style.strokeGradient) || ('headGradient' in style && style.headGradient)));
  if (!gradients) return;
  const clear = (pen: ArrowShaft, path: string) => {
    if (pen.color === undefined) return;
    pen.strokeGradient = pen.headGradient = null;
    const at = map[path + 'color'];
    if (at) map[path + 'strokeGradient'] = map[path + 'headGradient'] = at;
  };
  for (const [index, edge] of edges.entries()) {
    if (!edge.style) continue;
    const path = 'edges.' + index + '.style.';
    clear(edge.style, path);
    for (const [slot, shaft] of (edge.style.parallel?.shafts ?? []).entries())
      clear(shaft, path + 'parallel.shafts.' + slot + '.');
  }
}
