import type { DiagramNode } from '../model.js';
import type { DrawingSurface, Point } from './canvas.js';
import type { PlacedEdge, PlacedNode } from './graph.js';
import { escapeXml, LINE_HEIGHT, wrapMeasured, type TextMetrics } from './text.js';

const radius = 16;
const centerOffset = 22;
const labelOffset = 46;

export function measureAssociationHub(node: DiagramNode, text: TextMetrics) {
  const header = node.compactLabel && node.label
    ? wrapMeasured(node.label, 200, text).map(value => ({ text: value, underline: false }))
    : [];
  const width = Math.max(44, ...header.map(line => text.measure(line.text) + 16));
  const compactSymbol = {
    shape: 'diamond' as const, centerY: centerOffset, radius,
    ...(header.length ? { labelY: labelOffset } : {}),
  };
  const height = compactSymbol.labelY === undefined ? 44 : compactSymbol.labelY + header.length * LINE_HEIGHT;
  return { node, header, headerHeight: height, width, height, compartments: [], compactSymbol };
}

export function drawAssociationHub(canvas: DrawingSurface, placed: PlacedNode): void {
  const { node, x, y, width, header, compactSymbol } = placed;
  if (!compactSymbol) return;
  const { radius, centerY, labelY } = compactSymbol;
  const cx = x + width / 2;
  const cy = y + centerY;
  const style = node.style && { ...node.style, width: node.style.width ?? (node.style.line === 'bold' ? 4 : undefined) };
  canvas.group(`data-node="${escapeXml(node.id)}" data-kind="association"`, () => {
    canvas.outline([
      { x: cx, y: cy - radius }, { x: cx + radius, y: cy },
      { x: cx, y: cy + radius }, { x: cx - radius, y: cy },
    ], node.id + ':hub', false, style);
    if (labelY !== undefined) for (const [index, line] of header.entries())
      canvas.text(line.text, cx, y + labelY + index * LINE_HEIGHT);
  }, node.link, placed);
}

/** UML 2.5.1 §11.5.4 connects every leg to the association diamond.
 * ELK treats its label as part of the box. Attach to the visible symbol and
 * take a side route when the original lead enters through the caption. */
export function fitAssociationHubs(nodes: readonly PlacedNode[], edges: readonly PlacedEdge[]): void {
  const hubs = new Map(nodes.filter(node => node.node.kind === 'association').map(node => [node.node.id, node]));
  if (!hubs.size) return;
  for (const placed of edges) for (const end of ['from', 'to'] as const) {
    const hub = hubs.get(placed.edge[end]);
    if (!hub?.compactSymbol) continue;
    const route = end === 'from' ? placed.points : [...placed.points].reverse();
    const first = route[0]!;
    const index = route.findIndex(point => point.x !== first.x || point.y !== first.y);
    if (index < 0) continue;
    const next = route[index]!;
    const { radius, centerY } = hub.compactSymbol;
    const center = { x: hub.x + hub.width / 2, y: hub.y + centerY };
    const horizontal = Math.abs(next.x - first.x) >= Math.abs(next.y - first.y);
    const belowCaption = !horizontal && next.y > first.y && hub.header.length > 0;
    const side = Math.sign(belowCaption ? first.x - center.x : next.x - first.x) || 1;
    let points: Point[];
    if (belowCaption) {
      const outside = side < 0 ? hub.x - 8 : hub.x + hub.width + 8;
      points = [{ x: center.x + side * radius, y: center.y }, { x: outside, y: center.y }, { x: outside, y: next.y }];
    } else if (horizontal) {
      points = [{ x: center.x + side * radius, y: center.y }, { x: next.x, y: center.y }];
    } else {
      const vertical = Math.sign(next.y - first.y) || 1;
      points = [{ x: center.x, y: center.y + vertical * radius }, { x: center.x, y: next.y }];
    }
    const fitted = [...points, ...route.slice(index)].filter((point, at, all) =>
      at === 0 || point.x !== all[at - 1]!.x || point.y !== all[at - 1]!.y);
    placed.points = end === 'from' ? fitted : fitted.reverse();
  }
}
