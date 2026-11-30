import type { ArrowShaft, BackgroundPaint, DiagramEdge } from '../model.js';
import { defaultPageBackground, type DrawingSurface, type Point } from './canvas.js';

/** PlantUML State, “Change head or tail of arrow line”, places marks
 * next to the ordinary transition arrow. UML 2.5.1 §14.2.4.8 still
 * governs transition direction. Keep the measured route for readers
 * and shorten only the painted shaft.
 * https://plantuml.com/state-diagram
 * https://www.omg.org/spec/UML/2.5.1/PDF */
export function paintTransitionDecorations(
  canvas: DrawingSurface, edge: DiagramEdge, points: Point[], key: string,
  paint?: ArrowShaft, background: BackgroundPaint = defaultPageBackground,
): Point[] {
  if (paint?.headColor === 'none' || points.length < 2) return points;
  const route = [...points];
  const gradient = paint?.headGradient === undefined && paint?.headColor === undefined
    ? paint?.strokeGradient : paint?.headGradient;
  const color = paint?.headColor ?? paint?.color;
  const roughness = Math.min(1, paint?.roughness ?? 1);
  const crossPaint = { color, strokeGradient: gradient, roughness };
  const paired = points.length === 2 && edge.sourceDecoration && edge.targetDecoration;
  for (const [end, decoration, index, neighbor] of [
    ['source', edge.sourceDecoration, 0, 1],
    ['target', edge.targetDecoration, points.length - 1, points.length - 2],
  ] as const) {
    if (!decoration) continue;
    const tip = points[index]!, inside = points[neighbor]!;
    const dx = inside.x - tip.x, dy = inside.y - tip.y;
    const length = Math.hypot(dx, dy);
    if (!length) continue;
    // A short run shares its available space with the other marker and
    // the arrowhead. Preserve subsequent bends and marker ordering.
    const radius = Math.min(decoration === 'circled-cross' ? 7 : 5, length / (paired ? 5 : 3));
    const x = tip.x + dx * radius / length, y = tip.y + dy * radius / length;
    const diameter = radius * 2;
    route[index] = { x: 2 * x - tip.x, y: 2 * y - tip.y };
    const marker = key + ':' + end + '-decoration';
    canvas.group(`data-${end}-decoration="${decoration}"`, () => {
      canvas.ellipse({ x, y }, diameter, diameter, marker, false,
        { fill: background, stroke: gradient ?? color, roughness },
        { x: x - radius, y: y - radius, width: diameter, height: diameter });
      if (decoration === 'circled-cross') {
        const wing = radius / Math.SQRT2;
        for (const sign of [-1, 1]) canvas.line([
          { x: x - wing, y: y - sign * wing }, { x: x + wing, y: y + sign * wing },
        ], marker + ':' + sign, false, crossPaint);
      }
    });
  }
  return route;
}
