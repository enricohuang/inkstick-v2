import { activityViewShape, type ActivityGlyph } from '../activity-shapes.js';
import type { DrawingSurface, Point } from './canvas.js';
import type { PlacedNode } from './graph.js';
import { polygonReception, rejoinNodeBody, type Rectangle } from './orthogonal-routing.js';

const timerSize = 34;

export function activityGlyphBody(node: PlacedNode): Rectangle {
  if (activityViewShape(node.node) !== 'time-event') return node;
  return { x: node.x + (node.width - timerSize) / 2, y: node.y + node.height - timerSize - 4,
    width: timerSize, height: timerSize };
}

function glyphOutline(shape: Exclude<ActivityGlyph, 'object'>, box: Rectangle): Point[] {
  const { x, y, width, height } = box;
  const right = x + width, bottom = y + height;
  const middle = y + height / 2;
  const bevel = Math.min(18, width / 4);
  const leftCut = { x: x + bevel, y: middle };
  const rightPoint = [{ x: right - bevel, y }, { x: right, y: middle }, { x: right - bevel, y: bottom }];
  if (shape === 'send-signal') return [{ x, y }, ...rightPoint, { x, y: bottom }];
  if (shape === 'object-signal') return [{ x, y }, ...rightPoint, { x, y: bottom }, leftCut];
  if (shape === 'accept-event') return [{ x, y }, { x: right, y }, { x: right, y: bottom }, { x, y: bottom }, leftCut];
  return [{ x, y }, { x: right, y }, { x, y: bottom }, { x: right, y: bottom }];
}

export function drawActivityGlyph(canvas: DrawingSurface, node: PlacedNode, shape: Exclude<ActivityGlyph, 'object'>): void {
  const box = activityGlyphBody(node);
  const style = node.node.style;
  const key = node.node.id;
  canvas.group(`data-activity-shape="${shape}"`, () => {
    if (shape === 'time-event') {
      const { x, y, width, height } = box;
      const waist = { x: x + width / 2, y: y + height / 2 };
      canvas.outline([{ x, y }, { x: x + width, y }, waist], key + ':top', false, style);
      canvas.outline([{ x, y: y + height }, { x: x + width, y: y + height }, waist], key + ':bottom', false, style);
    } else canvas.outline(glyphOutline(shape, box), key, false, style);
  });
}

/** The same visible boundary clips both backends, regardless of the
 * directed edge's authored order or the layout's reading direction. */
export function fitActivityGlyph(node: PlacedNode, points: Point[], from: boolean, shape: Exclude<ActivityGlyph, 'object'>): void {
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
  points[index] = polygonReception(glyphOutline(shape, unit), point, next, horizontal);
}
