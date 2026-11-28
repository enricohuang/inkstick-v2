import type { ComponentStyle, DiagramNode } from '../model.js';
import type { DrawingSurface, Point } from './canvas.js';
import type { PlacedEdge, PlacedNode } from './graph.js';

export const componentGutter = 18;

export function componentView(node: DiagramNode): ComponentStyle | undefined {
  return node.kind === 'component' ? node.style?.componentStyle ?? 'uml2' : undefined;
}

const tabRows = [12, 28];
const tabHeight = 9;

export function drawComponent(canvas: DrawingSurface, node: PlacedNode, style: ComponentStyle): void {
  const { x, y, width, height } = node;
  const key = node.node.id;
  const gutter = style === 'uml1' ? componentGutter : 0;
  canvas.group(`data-component-style="${style}"`, () => {
    canvas.rectangle(x + gutter, y, width - gutter, height, key);
    if (style === 'uml1') {
      for (const row of tabRows) canvas.group('data-component-tab="true"', () =>
        canvas.rectangle(x, y + row, componentGutter + 8, tabHeight, `${key}:tab:${row}`));
    } else if (style === 'uml2') {
      // UML 2.5.1 §11.6.4 places the Component glyph inside its frame.
      const left = x + width - 30;
      const top = y + 12;
      canvas.group('data-component-icon="true"', () => {
        canvas.rectangle(left, top, 18, 24, `${key}:icon`);
        for (const row of [5, 15]) canvas.rectangle(left - 5, top + row, 9, 6, `${key}:icon:${row}`);
      });
    }
  });
}

export function drawArtifact(canvas: DrawingSurface, { node, x, y, width, height }: PlacedNode): void {
  canvas.rectangle(x, y, width, height, node.id);
  const left = x + width - 27;
  const top = y + 12;
  canvas.group('data-artifact-icon="true"', () => {
    canvas.outline([
      { x: left, y: top }, { x: left + 10, y: top }, { x: left + 17, y: top + 7 },
      { x: left + 17, y: top + 25 }, { x: left, y: top + 25 },
    ], `${node.id}:icon`);
    canvas.line([{ x: left + 10, y: top }, { x: left + 10, y: top + 7 }, { x: left + 17, y: top + 7 }], `${node.id}:fold`);
  });
}

/** Reattach a route to the classic body where its tabs leave a gap. */
export function fitClassicComponentEnds(nodes: readonly PlacedNode[], edges: readonly PlacedEdge[]): void {
  const classic = new Map(nodes.flatMap(node => componentView(node.node) === 'uml1' ? [[node.node.id, node] as const] : []));
  if (!classic.size) return;
  for (const { edge, points } of edges) {
    for (const endpoint of ['from', 'to'] as const) {
      const node = classic.get(edge[endpoint]);
      if (!node || points.length < 2) continue;
      const end = endpoint === 'from' ? 0 : points.length - 1;
      const point = points[end]!;
      const next = points[end === 0 ? 1 : end - 1]!;
      const tip = visibleReception(point, node);
      if (tip === point) continue;
      // The elbow preserves the original perpendicular approach and the
      // interior route even when a north/south port was inside the gutter.
      const elbow = Math.abs(point.y - next.y) < 0.01 ? { x: next.x, y: tip.y } : { x: tip.x, y: next.y };
      const segment = [tip, elbow].filter(p => p.x !== next.x || p.y !== next.y);
      if (end === 0) points.splice(0, 1, ...segment);
      else points.splice(end, 1, ...segment.reverse());
    }
  }
}

function visibleReception(point: Point, node: PlacedNode): Point {
  if (point.x >= node.x + componentGutter) return point;
  const onTab = tabRows.some(row => point.y >= node.y + row && point.y <= node.y + row + tabHeight);
  if (onTab && Math.abs(point.x - node.x) < 0.01) return point;
  return { x: node.x + componentGutter, y: point.y };
}
