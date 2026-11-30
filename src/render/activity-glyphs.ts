import { activityViewShape, type ActivityGlyph } from '../activity-shapes.js';
import type { DrawingSurface, Point } from './canvas.js';
import type { PlacedNode } from './graph.js';
import { polygonReception, rejoinNodeBody, simplifyRoute, type Rectangle } from './orthogonal-routing.js';

const timerSize = 34;

export function activityGlyphBody(node: PlacedNode): Rectangle {
  if (activityViewShape(node.node) !== 'time-event') return node;
  return { x: node.x + (node.width - timerSize) / 2, y: node.y + node.height - timerSize - 4,
    width: timerSize, height: timerSize };
}

const openInset = 10;

function glyphOutline(shape: ActivityGlyph, box: Rectangle): Point[] {
  const { x, y, width, height } = box;
  const point = (dx: number, dy: number) => ({ x: x + dx, y: y + dy });
  const cut = Math.min(18, width / 4, height / 3);
  const center = height / 2;
  const topLeft = point(0, 0), topRight = point(width, 0);
  const bottomRight = point(width, height), bottomLeft = point(0, height);
  const rightTip = [point(width - cut, 0), point(width, center), point(width - cut, height)];
  const leftNotch = point(cut, center);
  switch (shape) {
    case 'output':
    case 'send-signal': return [topLeft, ...rightTip, bottomLeft];
    case 'input':
    case 'trigger': return [topLeft, topRight, point(width - cut, center), bottomRight, bottomLeft];
    case 'object-signal': return [topLeft, ...rightTip, bottomLeft, leftNotch];
    case 'accept-event': return [topLeft, topRight, bottomRight, bottomLeft, leftNotch];
    case 'time-event': return [topLeft, topRight, bottomLeft, bottomRight];
    case 'load': return [topLeft, point(width - cut, 0), bottomRight, point(cut, height)];
    case 'save': return [point(cut, 0), topRight, point(width - cut, height), bottomLeft];
    case 'octagon': return [
      point(cut, 0), point(width - cut, 0), point(width, cut), point(width, height - cut),
      point(width - cut, height), point(cut, height), point(0, height - cut), point(0, cut),
    ];
    case 'continuous': return [
      point(openInset, 0), point(width - openInset, 0), point(width, center),
      point(width - openInset, height), point(openInset, height), point(0, center),
    ];
    default: return [topLeft, topRight, bottomRight, bottomLeft];
  }
}

export function drawActivityGlyph(canvas: DrawingSurface, node: PlacedNode, shape: ActivityGlyph): void {
  const box = activityGlyphBody(node);
  const { x, y, width, height } = box;
  const style = node.node.style;
  const key = node.node.id;
  canvas.group(`data-activity-shape="${shape}"`, () => {
    if (shape === 'icon') return;
    if (shape === 'time-event') {
      const waist = { x: x + width / 2, y: y + height / 2 };
      canvas.outline([{ x, y }, { x: x + width, y }, waist], key + ':top', false, style);
      canvas.outline([{ x, y: y + height }, { x: x + width, y: y + height }, waist], key + ':bottom', false, style);
      return;
    }
    const outline = glyphOutline(shape, box);
    if (shape === 'continuous') {
      if (style?.background || style?.fill) canvas.outline(outline, key + ':fill', false, { ...style, color: 'transparent' });
      const [topLeft, topRight, right, bottomRight, bottomLeft, left] = outline;
      canvas.line([topLeft!, left!, bottomLeft!], key + ':left', false, style);
      canvas.line([topRight!, right!, bottomRight!], key + ':right', false, style);
      return;
    }
    canvas.outline(outline, key, false, style);
    if (shape === 'procedure') for (const [index, xx] of [x + openInset, x + width - openInset].entries()) {
      canvas.line([{ x: xx, y }, { x: xx, y: y + height }], key + ':bar:' + index, false, style);
    }
  });
}

/** The same visible boundary clips both backends, regardless of the
 * directed edge's authored order or the layout's reading direction. */
export function fitActivityGlyph(node: PlacedNode, points: Point[], from: boolean, shape: ActivityGlyph): void {
  if (shape === 'icon') return;
  const unit = activityGlyphBody(node);
  if (shape === 'time-event' && node.header.length) {
    const caption = { x: node.x, y: node.y, width: node.width, height: unit.y - node.y - 5 };
    const route = from ? points : points.slice().reverse();
    const fitted = rejoinNodeBody(route, unit, [caption]);
    if (fitted) points.splice(0, points.length, ...(from ? fitted : fitted.reverse()));
  }
  const index = from ? 0 : points.length - 1;
  const point = points[index]!;
  const next = points[index + (from ? 1 : -1)]!;
  const horizontal = Math.abs(next.x - point.x) >= Math.abs(next.y - point.y);
  if (shape === 'continuous' && !horizontal) {
    // No horizontal bar closes the chevrons. Land on the nearest
    // visible horn and keep the last approach outside the caption.
    const west = point.x < unit.x + unit.width / 2;
    const above = next.y < unit.y + unit.height / 2;
    const x = unit.x + (west ? openInset : unit.width - openInset);
    const y = unit.y + (above ? 0 : unit.height);
    const rail = y + (above ? -6 : 6);
    const lead = [{ x, y }, { x, y: rail }, { x: point.x, y: rail }];
    const route = from ? [...lead, ...points.slice(1)] : [...points.slice(0, -1), ...lead.reverse()];
    points.splice(0, points.length, ...simplifyRoute(route));
    return;
  }
  points[index] = polygonReception(glyphOutline(shape, unit), point, next, horizontal);
}
