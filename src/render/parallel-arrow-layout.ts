import type { RendererName } from './backend.js';
import type { Point } from './canvas.js';
import type { GraphLayout, PlacedEdgeLabel } from './graph.js';
import { graphEdgeVisible, placeParallelShafts, type ShaftPlacement } from './parallel-arrows.js';

type Rect = Point & { width: number; height: number };

const overlaps = (a: Rect, b: Rect): boolean =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

function penRects(shaft: ShaftPlacement, clearance: number): Rect[] {
  const padding = shaft.width / 2 + clearance;
  return shaft.points.slice(1).map((point, index) => {
    const previous = shaft.points[index]!;
    return {
      x: Math.min(point.x, previous.x) - padding,
      y: Math.min(point.y, previous.y) - padding,
      width: Math.abs(point.x - previous.x) + 2 * padding,
      height: Math.abs(point.y - previous.y) + 2 * padding,
    };
  });
}

function moveCaption(label: PlacedEdgeLabel, pen: readonly Rect[], obstacles: readonly Rect[]): void {
  const hits = pen.filter(rect => overlaps(label, rect));
  if (!hits.length) return;
  const x = [Math.min(...hits.map(rect => rect.x)) - label.width, Math.max(...hits.map(rect => rect.x + rect.width))];
  const y = [Math.min(...hits.map(rect => rect.y)) - label.height, Math.max(...hits.map(rect => rect.y + rect.height))];
  const candidates = [
    ...x.map(value => ({ ...label, x: value })),
    ...y.map(value => ({ ...label, y: value })),
  ].sort((a, b) => Math.hypot(a.x - label.x, a.y - label.y) - Math.hypot(b.x - label.x, b.y - label.y));
  const free = candidates.find(candidate => [...pen, ...obstacles].every(rect => !overlaps(candidate, rect)));
  if (free) Object.assign(label, { x: free.x, y: free.y });
}

/** Layout keeps one semantic route. Use the same pen offsets as drawing
 * to clear measured captions and expand the canvas around painted ink. */
export function placeParallelGraphInk(layout: GraphLayout, renderer: RendererName): GraphLayout {
  const styledEdges = layout.edges.filter(({ edge }) => edge.style?.parallel && graphEdgeVisible(edge));
  if (!styledEdges.length) return layout;
  let left = 0, top = 0, right = layout.width, bottom = layout.height;
  const include = ({ x, y, width, height }: Rect) => {
    left = Math.min(left, x);
    top = Math.min(top, y);
    right = Math.max(right, x + width);
    bottom = Math.max(bottom, y + height);
  };
  const obstacles = [...layout.nodes, ...layout.annotations ?? []];
  for (const edge of styledEdges) {
    const visible = placeParallelShafts(edge.edge, edge.points, renderer)!.filter(shaft => !shaft.style.hidden);
    const clear = visible.flatMap(shaft => penRects(shaft, 8));
    for (const label of edge.labels) {
      if (label.position === 'center' && !label.inlineNode) moveCaption(label, clear, obstacles);
      include(label);
    }
    for (const shaft of visible) {
      for (const rect of penRects(shaft, 10)) include(rect);
    }
  }
  layout.width = Math.ceil(right - left);
  layout.height = Math.ceil(bottom - top);
  if (!left && !top) return layout;
  const move = <T extends Point>(point: T): T => ({ ...point, x: point.x - left, y: point.y - top });
  for (const node of layout.nodes) {
    Object.assign(node, move(node));
    node.ports = node.ports.map(port => ({
      ...move(port), ...(port.caption && { caption: move(port.caption) }),
    }));
    if (node.notePointer) node.notePointer = {
      ...node.notePointer, tip: move(node.notePointer.tip),
      base: [move(node.notePointer.base[0]), move(node.notePointer.base[1])],
    };
  }
  for (const edge of layout.edges) {
    edge.points = edge.points.map(move);
    edge.labels = edge.labels.map(move);
  }
  layout.annotations = layout.annotations?.map(move);
  layout.interfaceGlyphs = layout.interfaceGlyphs?.map(glyph => ({ ...glyph, center: move(glyph.center), bounds: move(glyph.bounds) }));
  layout.associationClassLinks = layout.associationClassLinks?.map(link => ({ ...link, points: link.points.map(move) }));
  layout.noteLinks = layout.noteLinks?.map(link => ({ ...link, points: link.points.map(move) }));
  layout.noteAnchors = layout.noteAnchors?.map(anchor => ({ ...anchor, point: move(anchor.point) }));
  layout.qualifiers = layout.qualifiers?.map(move);
  layout.separators = layout.separators?.map(separator => ({ ...separator, points: [move(separator.points[0]), move(separator.points[1])] }));
  layout.ownershipDots = layout.ownershipDots?.map(dot => ({ ...dot, anchor: move(dot.anchor), center: move(dot.center) }));
  return layout;
}
