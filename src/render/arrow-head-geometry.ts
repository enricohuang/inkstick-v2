import type { ArrowMarker, Marker, Point } from './canvas.js';
import { extendedArrowHead, isExtendedArrowMarker, type ExtendedArrowHead } from './extended-arrow-heads.js';

export type ArrowHeadGeometry = { side: 'source' | 'target'; marker: Marker; tip: Point } & (
  { head: ExtendedArrowHead } | { vertices: Point[]; stem?: Point[]; dots?: Point[]; scale: number }
);

/** Resolve endpoint geometry from the authored route before painting. A
 * hollow head may still shorten the shaft. Both painters consume the same
 * endpoint distances, so the tips continue to meet their exact contacts. */
export function arrowHeadGeometry(
  points: readonly Point[], marker: ArrowMarker, sourceMarker?: ArrowMarker,
  sketchHeads = false, suppressHeads = false,
): { route: Point[]; heads: ArrowHeadGeometry[] } {
  const last = points.length - 1;
  const route = [...points];
  const ends = [
    { at: 0, marker: sourceMarker ?? 'none', side: 'source' },
    { at: last, marker, side: 'target' },
  ] as const;
  const heads = ends.flatMap<ArrowHeadGeometry>(end => {
    if (suppressHeads) return [];
    const tip = points[end.at];
    const { marker, half } = typeof end.marker === 'string' ? { marker: end.marker, half: undefined } : end.marker;
    if (!tip || marker === 'none') return [];
    const neighbors = end.side === 'source' ? points : [...points].reverse();
    const inside = neighbors.find(point => point.x !== tip.x || point.y !== tip.y);
    if (!inside) return [];
    const segment = Math.hypot(tip.x - inside.x, tip.y - inside.y);
    const ux = (tip.x - inside.x) / segment;
    const uy = (tip.y - inside.y) / segment;
    const at = (distance: number, wing = 0) => ({ x: tip.x - ux * distance + uy * wing, y: tip.y - uy * distance - ux * wing });
    if (isExtendedArrowMarker(marker)) {
      const head = extendedArrowHead(marker, segment, at);
      route[end.at] = head.back;
      return [{ side: end.side, marker, tip, head }];
    }
    const diamond = marker.startsWith('diamond');
    const open = marker === 'open';
    const notched = (marker === 'triangle-notched' || marker === 'arrow-notched') && !half;
    const narrow = marker === 'arrow-filled' || marker === 'arrow-notched';
    const dotted = marker === 'triangle-dots';
    const crossing = marker === 'non-navigable';
    const measured = sourceMarker !== undefined;
    const depth = narrow || (measured && open) ? 12 : sketchHeads && (diamond || crossing) ? 16 : measured ? 17 : 16;
    const shaftRatio = diamond ? 1.5 : dotted ? 26 / 17 : 1;
    const length = Math.min(depth, segment / shaftRatio);
    const scale = length / depth;
    const radius = measured ? (narrow ? 5 : 7) * scale : length * 0.49;
    const left = at(length, radius), right = at(length, -radius);
    // Join each filled glyph at its inner edge. A notch joins the
    // shaft closer to the tip than the two outer wings.
    const back = at(length * (diamond ? 1.5 : notched ? 0.6 : 1));
    const stem = dotted ? [back, at(length * shaftRatio)] : undefined;
    const dots = dotted ? [at(length + 5 * scale, 6 * scale), at(length + 5 * scale, -6 * scale)] : undefined;
    if (!open) route[end.at] = stem?.[1] ?? back;
    let vertices = crossing ? [at(4 * scale, 5 * scale), at(12 * scale, -5 * scale),
      at(4 * scale, -5 * scale), at(12 * scale, 5 * scale)]
      : open ? [left, tip, right] : diamond || notched ? [tip, left, back, right] : [tip, left, right];
    if (half) {
      // PlantUML “Change arrow style” selects the visible upper or
      // lower wing. Reversing the shaft swaps the projected sides.
      // https://plantuml.com/sequence-diagram
      const wing = (half === 'top') === (ux > 0) ? left : right;
      vertices = open ? [wing, tip] : [tip, back, wing];
    }
    return [{ side: end.side, marker, tip, vertices, stem, dots, scale }];
  });
  return { route, heads };
}
