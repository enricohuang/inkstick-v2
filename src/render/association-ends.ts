import type { DiagramEdge, RelationshipEndLabels, TextStyle } from '../model.js';
import type { DrawingSurface, Point } from './canvas.js';
import type { PlacedEdge, PlacedEdgeLabel, PlacedNode } from './graph.js';
import { LINE_HEIGHT, wrapMeasured, type TextMetrics } from './text.js';
import { measureStyledCaption, styledCaptionExtent } from './styled-caption.js';
import { gradientBounds } from './svg-background-paint.js';

export const associationEnds = ['source', 'target'] as const;
export type AssociationEnd = typeof associationEnds[number];

type Terminal = NonNullable<DiagramEdge['endAdornments']>[AssociationEnd];
type TerminalSet = Partial<Record<AssociationEnd, Terminal>>;
type Box = Pick<PlacedEdgeLabel, 'x' | 'y' | 'width' | 'height'>;

export function associationMarker(terminal: Terminal): 'diamond' | 'diamond-filled' | 'open' | 'non-navigable' {
  if (terminal.wholePart === 'composition') return 'diamond-filled';
  if (terminal.wholePart === 'aggregation') return 'diamond';
  return terminal.navigation === 'navigable' ? 'open' : 'non-navigable';
}

export function associationNavigation(terminal: Terminal): 'open' | 'non-navigable' {
  return terminal.navigation === 'navigable' ? 'open' : 'non-navigable';
}

export function associationTerminalDisplay(edge: DiagramEdge): TerminalSet | undefined {
  if (edge.endAdornments) return edge.endAdornments;
  if (!['association', 'view-connection'].includes(edge.kind) || (!edge.endNotation && edge.navigation === undefined))
    return undefined;
  const terminal = (end: AssociationEnd): Terminal | undefined => {
    if (edge.endNotation?.[end] === 'non-navigable') return { navigation: 'non-navigable' };
    if (edge.navigation === end || edge.navigation === 'both') return { navigation: 'navigable' };
  };
  return { source: terminal('source'), target: terminal('target') };
}

function frame(tip: Point, inside: Point) {
  const length = Math.hypot(inside.x - tip.x, inside.y - tip.y);
  const ux = length ? (inside.x - tip.x) / length : 0;
  const uy = length ? (inside.y - tip.y) / length : 0;
  return {
    length,
    at: (along: number, across = 0): Point => ({
      x: tip.x + along * ux - across * uy,
      y: tip.y + along * uy + across * ux,
    }),
  };
}

function terminalGeometry(adornment: Terminal | undefined, points: readonly Point[], soleSegment: boolean) {
  const tip = points[0]!;
  const next = points.find(point => point.x !== tip.x || point.y !== tip.y);
  if (!next) return undefined;
  const { length, at } = frame(tip, next);

  // Keep both end marks within their first runs, including two short ends
  // on the same segment. Shrinking a glyph cannot change its terminal role.
  const scale = Math.min(1, length / (soleSegment ? 84 : 42));
  const paint = (along: number, across = 0) => at(along * scale, across * scale);
  const diameter = adornment?.wholePart ? 24 : 0;
  return { tip, paint, diameter, shaftStart: paint(diameter) };
}

export function drawAssociationTerminals(
  canvas: DrawingSurface,
  adornments: TerminalSet,
  points: readonly Point[],
  key: string,
  dashed: boolean,
  pen?: DiagramEdge['style'],
  radii?: readonly number[],
): void {
  const route = points.filter((point, index) =>
    index === 0 || point.x !== points[index - 1]!.x || point.y !== points[index - 1]!.y);
  if (route.length < 2) return;
  const corners = radii && (route.length === points.length ? radii : route.map(point => radii[points.indexOf(point)] ?? 0));
  if (pen?.headColor === 'none') {
    canvas.line(route, key, dashed, pen, corners);
    return;
  }
  const source = terminalGeometry(adornments.source, route, route.length === 2)!;
  const target = terminalGeometry(adornments.target, [...route].reverse(), route.length === 2)!;
  canvas.line([source.shaftStart, ...route.slice(1, -1), target.shaftStart], key, dashed, pen, corners);
  const head = pen?.headGradient === undefined && pen?.headColor === undefined ? pen?.strokeGradient : pen?.headGradient;
  const color = pen?.headColor ?? pen?.color;
  const mark = !head && color === undefined && pen?.roughness === undefined ? undefined : {
    color, roughness: pen?.roughness, strokeGradient: head,
  };
  for (const [end, geometry] of [['source', source], ['target', target]] as const) {
    const terminal = adornments[end];
    if (!terminal) continue;
    const endKey = key + ':' + end;
    const { paint, tip, diameter } = geometry;
    if (terminal.wholePart) {
      canvas.group(`data-association-mark="${end}" data-mark="${associationMarker(terminal)}"`, () => {
        const diamond = [tip, paint(12, 7), paint(24), paint(12, -7)];
        const filled = terminal.wholePart === 'composition';
        const style = mark && { ...mark, ...(filled && { background: head ?? color }) };
        canvas.outline(diamond, endKey + ':diamond', filled, style, head ? gradientBounds(diamond) : undefined);
      });
    }

    // UML 2.5.1 §11.5.4 puts navigation at the represented Property end.
    // Its cross or open arrow remains visible when a diamond shares that end.
    const start = diameter ? diameter + 3 : 0;
    const navigation = associationNavigation(terminal);
    canvas.group(`data-association-mark="${end}" data-mark="${navigation}"`, () => {
      if (navigation === 'open') {
        canvas.line([paint(start + 12, 6), paint(start), paint(start + 12, -6)], endKey + ':arrow', false, mark);
      } else {
        canvas.associationCross(paint(start), [paint(start + 4, 5), paint(start + 12, -5),
          paint(start + 4, -5), paint(start + 12, 5)], endKey, mark);
      }
    });
  }
}

function endLabels(edge: DiagramEdge, end: AssociationEnd): RelationshipEndLabels | undefined {
  const pair = edge[`${end}EndLabels`];
  if (pair) return pair;
  const role = edge[`${end}Role`];
  const multiplicity = edge[`${end}Multiplicity`];
  if (role) return { primary: role, secondary: multiplicity ?? '' };
  if (multiplicity) return { primary: multiplicity, secondary: '' };
}

function overlaps(first: Box, second: Box, gap = 4): boolean {
  return first.x - gap < second.x + second.width && second.x < first.x + first.width + gap &&
    first.y - gap < second.y + second.height && second.y < first.y + first.height + gap;
}

function occupiedNode(node: PlacedNode): Box {
  return { x: node.x, y: node.y, width: node.width, height: node.hasChildren ? node.headerHeight : node.height };
}

function labelBoxes(pair: RelationshipEndLabels, end: AssociationEnd, text: TextMetrics,
  styledText: TextMetrics, style?: TextStyle): PlacedEdgeLabel[] {
  return (['primary', 'secondary'] as const).flatMap(part => {
    const value = pair[part];
    if (!value) return [];
    if (style) {
      const styledRows = measureStyledCaption(value, 200, styledText, { size: 15, ...style }, {});
      const { width, height } = styledCaptionExtent(styledRows);
      return [{ position: `${end}-${part}`, lines: styledRows.map(row => row.text), styledRows, width: width + 14, height, x: 0, y: 0 }];
    }
    const lines = wrapMeasured(value, 200, text, 15);
    const width = Math.max(...lines.map(line => text.measure(line, 15))) + 14;
    return [{ position: `${end}-${part}`, lines, width, height: lines.length * LINE_HEIGHT, x: 0, y: 0 }];
  });
}

/** Fit the two measured captions on opposite sides of one terminal run. */
export function placeAssociationLabels(
  nodes: readonly PlacedNode[],
  edges: readonly PlacedEdge[],
  size: { width: number; height: number },
  text: TextMetrics,
  { edgeStyles, decorations, plain }: {
    edgeStyles: readonly (TextStyle | undefined)[]; decorations: readonly Box[]; plain: boolean;
  },
): void {
  if (!edges.some(({ edge }) => associationEnds.some(end => endLabels(edge, end)))) return;
  // Plain wrapped end captions consume the separator at a word break.
  // Keep the shared shaping/measurement functions for the resulting rows.
  const styledText = plain ? { ...text, authoredLines: undefined } : text;
  const occupied = [...nodes.map(occupiedNode), ...edges.flatMap(edge => edge.labels), ...decorations];
  const shafts = edges.flatMap(edge => edge.points.slice(1).map((b, index) => {
    const a = edge.points[index]!;
    return { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), width: Math.abs(a.x - b.x), height: Math.abs(a.y - b.y) };
  }));
  for (const [index, placed] of edges.entries()) for (const end of associationEnds) {
    const pair = endLabels(placed.edge, end);
    if (!pair) continue;
    const labels = labelBoxes(pair, end, text, styledText, edgeStyles[index]);
    const points = end === 'source' ? placed.points : [...placed.points].reverse();
    const extent = Math.max(size.width, size.height);
    const adornment = placed.edge.endAdornments?.[end];
    let best: { score: number; labels: PlacedEdgeLabel[] } | undefined;
    let passed = 0;
    for (const [index, next] of points.slice(1).entries()) {
      const start = points[index]!;
      const { at, length } = frame(start, next);
      if (!length) continue;
      const horizontal = Math.abs(start.x - next.x) >= Math.abs(start.y - next.y);
      const along = Math.max(...labels.map(label => (horizontal ? label.width : label.height) / 2));
      const clearMark = passed ? 0 : adornment?.wholePart ? 42 : 16;
      const first = Math.min(length / 2, clearMark + along + 8);
      const last = Math.max(first, length - along - 8);
      // A caption may extend past a bend when the adjoining area is clear.
      // Sample extra anchors on short runs where both inset bounds coincide.
      const anchors = [first, (first + last) / 2, last, length / 4, length * 3 / 4];
      for (const position of anchors) {
        const anchor = at(position);
        for (const gap of [8, 20, 40, 64, 112, 192, 320, extent + 24]) {
          let shift = 0;
          const boxes = labels.map(label => {
            // Source and target captions keep the same side convention even
            // when layout reverses the run. Primary reads above or to the left.
            const primary = label.position.endsWith('primary');
            const x = horizontal ? anchor.x - label.width / 2 : primary ? anchor.x - label.width - gap : anchor.x + gap;
            const y = horizontal ? primary ? anchor.y - label.height - gap : anchor.y + gap : anchor.y - label.height / 2;
            shift += Math.max(0, 8 - x) + Math.max(0, 8 - y);
            return { ...label, x: Math.max(8, x), y: Math.max(8, y) };
          });
          const collisions = boxes.reduce((sum, box, index) => sum +
            boxes.slice(index + 1).filter(other => overlaps(box, other)).length +
            occupied.filter(other => overlaps(box, other)).length +
            shafts.filter(shaft => overlaps(box, shaft)).length, 0);
          const score = collisions * 1e8 + shift * 8 + (passed + position) * 4 + gap;
          if (!best || score < best.score) best = { score, labels: boxes };
        }
      }
      passed += length;
    }
    const fitted = best?.labels ?? labels.map(label => ({ ...label, x: 8, y: 8 }));
    for (const label of fitted) {
      size.width = Math.max(size.width, Math.ceil(label.x + label.width + 12));
      size.height = Math.max(size.height, Math.ceil(label.y + label.height + 12));
    }
    placed.labels.push(...fitted);
    occupied.push(...fitted);
  }
}
