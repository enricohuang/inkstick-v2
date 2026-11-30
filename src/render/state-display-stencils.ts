import type { DiagramNode } from '../model.js';
import type { StateNotation } from '../state-symbols.js';
import type { DrawingSurface, Point } from './canvas.js';
import type { PlacedEdge, PlacedNode } from './graph.js';
import { moveOrthogonalEnd } from './orthogonal-ends.js';
import { polygonReception } from './orthogonal-routing.js';
import { drawStyledCaption } from './styled-caption.js';
import { escapeXml, LINE_HEIGHT, type TextMetrics } from './text.js';

const edgeInset = 18;
const pinSize = 20;
const stripWidth = 64;
const captionGap = 8;
const isExpansion = (notation: StateNotation) => notation === 'expansion-input' || notation === 'expansion-output';
export const stateStencilWidth = (notation: StateNotation): number => isExpansion(notation) ? stripWidth : pinSize;

export function measureStateStencil(node: DiagramNode, header: PlacedNode['header'], text: TextMetrics) {
  const notation = node.stateNotation!;
  const labelWidth = Math.max(0, ...header.map(row => row.width ?? text.measure(row.text)));
  const labelHeight = header.reduce((sum, row) => sum + (row.height ?? LINE_HEIGHT), 0);
  const inside = notation === 'sdl-receive';
  const glyphWidth = stateStencilWidth(notation);
  const width = Math.max(node.style?.minimumWidth ?? 0,
    inside ? Math.max(144, labelWidth + 64) : Math.max(glyphWidth + 12, labelWidth + 16));
  const height = inside ? Math.max(56, labelHeight + 26) : pinSize + captionGap + labelHeight;
  return { node, header, width, height, headerHeight: height, compartments: [] };
}

function stencilBody(placed: PlacedNode) {
  const notation = placed.node.stateNotation!;
  const inside = notation === 'sdl-receive';
  const width = inside ? placed.width : stateStencilWidth(notation);
  const height = inside ? placed.height : pinSize;
  const center = placed.x + (placed.stateBoundary === 'west' ? 0 : placed.stateBoundary === 'east' ? placed.width : placed.width / 2);
  return { x: center - width / 2, y: placed.y, width, height };
}

function stencilOutline(placed: PlacedNode): Point[] {
  const { x, y, width, height } = stencilBody(placed);
  const outline = [{ x, y }, { x: x + width, y }, { x: x + width, y: y + height }, { x, y: y + height }];
  if (placed.node.stateNotation === 'sdl-receive')
    outline.push({ x: x + edgeInset, y: y + height / 2 });
  return outline;
}

/** PlantUML State “Conditional [choice]” and “Expansion”.
 * Draw the outline and captions with the same text metrics
 * and seeded drawing surface used for the surrounding State view.
 * https://plantuml.com/state-diagram */
export function drawStateStencil(canvas: DrawingSurface, placed: PlacedNode): void {
  const { node } = placed;
  const notation = node.stateNotation!;
  const { x, y, width, height } = stencilBody(placed);
  const inside = notation === 'sdl-receive';
  const style = { color: 'gray', fill: 'solid', ...node.style } as const;
  const key = node.id + ':stencil';
  const attrs = `data-node="${escapeXml(node.id)}" data-kind="state" data-state-symbol="${notation}"`;
  canvas.group(attrs, () => {
    canvas.outline(stencilOutline(placed), key, false, style, { x, y, width, height });
    if (isExpansion(notation)) {
      for (let cell = 1; cell < 4; cell++) {
        const divider = x + width * cell / 4;
        canvas.line([{ x: divider, y }, { x: divider, y: y + height }], key + ':' + cell,
          false, { color: style.color });
      }
    }
    const labelHeight = placed.header.reduce((sum, row) => sum + (row.height ?? LINE_HEIGHT), 0);
    let rowY = inside ? y + (height - labelHeight) / 2 : y + height + captionGap;
    for (const row of placed.header) {
      if (row.appearance) drawStyledCaption(canvas, row, placed.x, placed.x + placed.width, rowY, 'center', style.background);
      else canvas.text(row.text, placed.x + placed.width / 2, rowY, undefined, 'center', { structured: row.structured });
      rowY += row.height ?? LINE_HEIGHT;
    }
  }, node.link, placed);
}

export function fitStateStencilEnds(nodes: readonly PlacedNode[], edges: readonly PlacedEdge[]): void {
  const symbols = new Map(nodes.filter(({ node }) => node.stateNotation).map(placed => [placed.node.id, placed]));
  if (!symbols.size) return;
  for (const placed of edges) for (const end of ['from', 'to'] as const) {
    const node = symbols.get(placed.edge[end]);
    if (!node || node.stateBoundary || placed.points.length < 2) continue;
    const point = end === 'from' ? placed.points[0]! : placed.points.at(-1)!;
    const next = end === 'from' ? placed.points[1]! : placed.points.at(-2)!;
    const body = stencilBody(node);
    const center = { x: body.x + body.width / 2, y: body.y + body.height / 2 };
    const horizontal = Math.abs(point.x - next.x) >= Math.abs(point.y - next.y);
    moveOrthogonalEnd(placed.points, end, polygonReception(stencilOutline(node), center, next, horizontal));
  }
}
