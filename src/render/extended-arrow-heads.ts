import type { Point } from './canvas.js';

type HeadPoint = readonly [distance: number, wing?: number];
type HeadPart =
  | { kind: 'line' | 'outline'; points: readonly HeadPoint[] }
  | { kind: 'circle'; center: HeadPoint; diameter: number; filled: boolean };
type HeadDefinition = { span: number; inset: number; parts: readonly HeadPart[] };

// PlantUML Deployment, appendix “All type of arrow head or '0' arrow”.
// The points are measured from each tip back along the shaft. A positive
// wing uses the same local perpendicular at either end, so half arrows
// rotate with the route. The inset marks the shaft's attachment point.
// https://plantuml.com/deployment-diagram
const heads = {
  square: { span: 12, inset: 12, parts: [
    { kind: 'outline', points: [[0, -6], [12, -6], [12, 6], [0, 6]] },
  ] },
  'encircled-plus': { span: 20, inset: 20, parts: [
    { kind: 'circle', center: [10], diameter: 16, filled: false },
    { kind: 'line', points: [[2], [18]] },
    { kind: 'line', points: [[10, -8], [10, 8]] },
  ] },
  'crow-foot': { span: 12, inset: 12, parts: [
    { kind: 'line', points: [[0, -8], [12], [0, 8]] },
    { kind: 'line', points: [[0], [12]] },
  ] },
  'circle-filled': { span: 12, inset: 12, parts: [
    { kind: 'circle', center: [6], diameter: 12, filled: true },
  ] },
  'triangle-bar': { span: 26, inset: 26, parts: [
    { kind: 'outline', points: [[0], [17, 7], [17, -7]] },
    { kind: 'line', points: [[17], [26]] },
    { kind: 'line', points: [[22, -8], [22, 8]] },
  ] },
  'half-open-clockwise': { span: 12, inset: 0, parts: [
    { kind: 'line', points: [[12, 7], [0]] },
  ] },
  'half-open-counterclockwise': { span: 12, inset: 0, parts: [
    { kind: 'line', points: [[12, -7], [0]] },
  ] },
} satisfies Record<string, HeadDefinition>;

export type ExtendedArrowMarker = keyof typeof heads;
export type ExtendedArrowHead = ReturnType<typeof extendedArrowHead>;

export function extendedArrowHead(marker: ExtendedArrowMarker, segment: number, at: (distance: number, wing?: number) => Point) {
  const head: HeadDefinition = heads[marker];
  const scale = Math.min(1, segment / head.span);
  const position = ([distance, wing = 0]: HeadPoint) => at(distance * scale, wing * scale);
  const parts = head.parts.map(part => part.kind === 'circle'
    ? { ...part, center: position(part.center), diameter: part.diameter * scale }
    : { kind: part.kind, points: part.points.map(position) });
  return { back: at(head.inset * scale), parts };
}

export function isExtendedArrowMarker(marker: string): marker is ExtendedArrowMarker {
  return Object.hasOwn(heads, marker);
}
