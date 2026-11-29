import type { Message, MessageEndpoint, SequenceArrow } from '../model.js';
import type { RendererName } from './backend.js';
import type { ArrowMarker, DrawingSurface, Marker, Point } from './canvas.js';
import { documentPaletteStroke } from './document-frame.js';
import { sequenceStroke } from './sequence-strokes.js';

const fullHead = { filled: 'triangle-filled', open: 'open', notched: 'triangle-notched' } as const;

interface MessageArrowEnd {
  marker: Marker;
  half?: 'top' | 'bottom';
  decoration?: 'circle' | 'cross';
  unknown?: 'found' | 'lost';
}

function arrowEnd(
  endpoint: MessageEndpoint, head: SequenceArrow['targetHead'],
  decoration: SequenceArrow['targetDecoration'], fallback: Marker,
): MessageArrowEnd {
  const unknown = typeof endpoint !== 'string' && endpoint.kind !== 'boundary' ? endpoint.kind : undefined;
  const marker = unknown || decoration === 'cross' ? 'none' : head ? fullHead[head.shape] : fallback;
  return { marker, half: marker !== 'none' ? head?.half : undefined, decoration: unknown ? 'circle' : decoration, unknown };
}

/** PlantUML Sequence, “Change arrow style”, provides the optional
 * paint at each end. UML 2.5.1 §17.4.4.1 gives an unknown end its
 * solid dot and defines MessageEnds independently of arrowheads.
 * https://plantuml.com/sequence-diagram
 * https://www.omg.org/spec/UML/2.5.1/PDF */
export function sequenceArrowEnds(message: Message): { source: MessageArrowEnd; target: MessageArrowEnd } {
  const notation = message.notation;
  return {
    source: arrowEnd(message.from, notation?.sourceHead, notation?.sourceDecoration, 'none'),
    target: arrowEnd(message.to, notation?.targetHead, notation?.targetDecoration,
      message.kind === 'sync' ? 'triangle-filled' : 'open'),
  };
}

function inset(tip: Point, inside: Point, distance: number): Point {
  const dx = inside.x - tip.x, dy = inside.y - tip.y;
  const length = Math.hypot(dx, dy);
  if (length === 0) return tip;
  const fraction = Math.min(1, distance / length);
  return { x: tip.x + dx * fraction, y: tip.y + dy * fraction };
}

function shape(end: MessageArrowEnd): ArrowMarker {
  return end.half ? { marker: end.marker, half: end.half } : end.marker;
}

export function drawSequenceArrow(
  canvas: DrawingSurface, message: Message, points: Point[], ends: ReturnType<typeof sequenceArrowEnds>,
  key: string, renderer: RendererName,
): void {
  const { source, target } = ends;
  // The authored line selects a named pattern. An explicit dash array
  // retains its distances through the renderer's pen selection.
  const style = message.style, authoredLine = style?.line;
  const line = authoredLine === 'dotted' ? authoredLine : message.notation?.line ?? authoredLine
    ?? (message.kind === 'reply' || message.kind === 'create' ? 'dashed' : undefined);
  const stroke = sequenceStroke(renderer, style, line);
  const color = stroke.color === undefined ? undefined : documentPaletteStroke(stroke.color, renderer);
  const roughness = stroke.roughness === undefined ? undefined : Math.min(1, stroke.roughness);
  const route = [...points], last = route.length - 1;
  const projections = [
    { field: 'source', end: source, at: 0, inside: 1 },
    { field: 'target', end: target, at: last, inside: last - 1 },
  ] as const;
  // The dot or cross occupies the original endpoint. Shift the shaft
  // and any accompanying head inward while retaining the occurrence.
  for (const { end, at, inside } of projections) {
    if (end.decoration) route[at] = inset(points[at]!, points[inside]!, end.decoration === 'circle' ? 8 : 7);
  }
  canvas.arrow(route, shape(target), key, Boolean(stroke.dash), {
    ...stroke, color, strokeGradient: style?.strokeGradient, headGradient: style?.headGradient,
  }, shape(source));
  const headGradient = style?.headGradient === undefined ? style?.strokeGradient : style.headGradient;
  for (const { field, end, at } of projections) {
    if (!end.decoration) continue;
    const center = points[at]!;
    const markerKey = end.unknown ? key + ':unknown' : key + ':' + field + '-' + end.decoration;
    const unknown = end.unknown ? ` data-unknown-occurrence="${end.unknown}"` : '';
    canvas.group(`data-end-decoration="${field}:${end.decoration}"${unknown}`, () => {
      if (end.decoration === 'circle') {
        const paint = headGradient ?? color;
        const bounds = headGradient ? { x: center.x - 5, y: center.y - 5, width: 10, height: 10 } : undefined;
        canvas.ellipse(center, 10, 10, markerKey, true, { fill: paint, stroke: paint, roughness }, bounds);
      } else canvas.cross(center, markerKey, { color, strokeGradient: headGradient, roughness });
    });
  }
}
