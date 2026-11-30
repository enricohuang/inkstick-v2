import type { DiagramNode } from '../model.js';
import { withTextAppearance } from '../text-appearance.js';
import type { DrawingSurface, Point } from './canvas.js';
import type { PlacedNode } from './graph.js';
import { moveOrthogonalEnd } from './orthogonal-ends.js';
import { LINE_HEIGHT, type TextMetrics } from './text.js';
import { drawStyledCaption, measureStyledCaption, styledCaptionExtent } from './styled-caption.js';

export const smallStateSymbols = new Set<DiagramNode['kind']>([
  'junction', 'history', 'deep-history', 'entry-point', 'exit-point', 'terminate',
]);

export const isStateHistory = (node: DiagramNode): boolean => node.kind === 'history' || node.kind === 'deep-history';

export function measureHistoryMark(node: DiagramNode, text: TextMetrics) {
  const label = node.kind === 'history' ? 'H' : 'H*';
  const appearance = text.terminal ? {} : withTextAppearance(node.style?.text, node.headerTextStyle ?? {});
  // UML 2.5.1 §14.2.4.6 distinguishes shallow and deep History.
  // Measure the letter using the same face as drawing. Its circle
  // keeps a fixed radius, while larger lettering reserves space.
  // https://www.omg.org/spec/UML/2.5.1/PDF
  const rows = measureStyledCaption(label, 2048, text, { ...appearance, size: appearance.size ?? 17 }, {}, false);
  return { rows, extent: styledCaptionExtent(rows) };
}

export const stateConnectionPoint = (node: DiagramNode) => node.kind === 'entry-point' || node.kind === 'exit-point';

const centerOf = ({ node, x, y, width, height, stateBoundary }: PlacedNode): Point => ({
  x: x + (stateBoundary === 'west' ? 0 : stateBoundary === 'east' ? width : width / 2),
  y: y + (stateConnectionPoint(node) ? 15 : height / 2),
});
const radiusOf = (node: DiagramNode) => node.kind === 'junction' ? 6 : 15;

/** UML 2.5.1 §14.2.4.6 gives each Pseudostate kind its own visible mark. */
export function drawSmallStateSymbol(canvas: DrawingSurface, placed: PlacedNode): void {
  const { node } = placed;
  const center = centerOf(placed);
  if (node.kind !== 'terminate') {
    const diameter = 2 * radiusOf(node);
    const paint = node.style && { fill: node.style.background, outline: node.style,
      fillStyle: node.style.fill ?? (isStateHistory(node) && node.style.background === undefined ? 'none' : undefined) };
    canvas.ellipse(center, diameter, diameter, node.id, node.kind === 'junction', paint,
      { x: center.x - diameter / 2, y: center.y - diameter / 2, width: diameter, height: diameter });
  }
  if (stateConnectionPoint(node)) {
    let rowY = placed.y + 38;
    for (const row of placed.header) {
      if (row.appearance) drawStyledCaption(canvas, row, placed.x, placed.x + placed.width, rowY, 'center', node.style?.background);
      else canvas.text(row.text, placed.x + placed.width / 2, rowY);
      rowY += row.height ?? LINE_HEIGHT;
    }
  }
  if (placed.historyMark) {
    let top = center.y - placed.historyMark.extent.height / 2;
    for (const row of placed.historyMark.rows) {
      drawStyledCaption(canvas, row, center.x - placed.width / 2, center.x + placed.width / 2, top, 'center', node.style?.background);
      top += row.height ?? LINE_HEIGHT;
    }
  }
  if (node.kind === 'exit-point' || node.kind === 'terminate') {
    const size = node.kind === 'terminate' ? 12 : 8;
    for (const sign of [-1, 1]) {
      canvas.line([
        { x: center.x - size, y: center.y - sign * size },
        { x: center.x + size, y: center.y + sign * size },
      ], node.id + ':cross:' + sign);
    }
  }
}

export function fitSmallStateSymbol(placed: PlacedNode, points: Point[], end: 'from' | 'to'): void {
  const tip = end === 'from' ? points[0]! : points.at(-1)!;
  const neighbor = end === 'from' ? points[1]! : points.at(-2)!;
  const horizontal = Math.abs(neighbor.x - tip.x) >= Math.abs(neighbor.y - tip.y);
  const along = horizontal ? 'x' : 'y';
  const cross = horizontal ? 'y' : 'x';
  const center = centerOf(placed);
  const direction = neighbor[along] < center[along] ? -1 : 1;
  const radius = placed.node.kind === 'terminate' ? 12 : radiusOf(placed.node);
  // Resolve to the drawn ink. The layout box reserves whitespace around
  // compact vertices and can host several offset transition arrivals.
  const difference = stateConnectionPoint(placed.node) ? 0
    : Math.max(-radius, Math.min(radius, tip[cross] - center[cross]));
  const offset = placed.node.kind === 'terminate' ? Math.abs(difference)
    : Math.sqrt(Math.max(0, radius * radius - difference * difference));
  moveOrthogonalEnd(points, end, {
    ...center, [along]: center[along] + direction * offset, [cross]: center[cross] + difference,
  });
}
