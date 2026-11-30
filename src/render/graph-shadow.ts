import { classifierBoxOwner } from './classifier-corners.js';
import { boxCorners, cornerBoxPath } from './corners.js';
import { compactSymbolShadow, shadowDistance, shadowFilled, type ShadowSilhouette } from './compact-shadow.js';
import type { PlacedNode } from './graph.js';
import { classifierBody } from './templates.js';

/** Draw the measured owner face before its other SVG paints. SVG 2
 * §13 defines independent fill and outline paint. Use the same box
 * path, with a simple silhouette that has no caption or signature ink
 * and consumes no sketch seeds.
 * https://www.w3.org/TR/SVG2/painting.html */
export function classifierBoxShadow(owner: PlacedNode): ShadowSilhouette | undefined {
  const { node } = owner;
  const style = node.style;
  if (!classifierBoxOwner(node) || !style?.shadow) return;
  const distance = shadowDistance(style, owner);
  const fill = shadowFilled(style);
  if (distance <= 0 || !fill && style.width === 0) return;
  const box = { x: owner.x, ...classifierBody(owner) };
  const corners = boxCorners(box, style);
  return { box, distance, fill, strokeWidth: style.width, radius: 0,
    ...(corners.radius || corners.cut ? { outline: cornerBoxPath(box, corners) } : {}) };
}

export function graphShadowExtent(
  nodes: readonly PlacedNode[], size: { width: number; height: number }, hidden: ReadonlySet<string>,
): { width: number; height: number } {
  let { width, height } = size;
  for (const node of nodes) {
    if (hidden.has(node.node.id)) continue;
    const shadow = compactSymbolShadow(node) ?? classifierBoxShadow(node);
    if (!shadow) continue;
    const { box, distance } = shadow;
    const padding = (shadow.strokeWidth ?? 2) / 2 + 2;
    width = Math.max(width, Math.ceil(box.x + box.width + distance + padding));
    height = Math.max(height, Math.ceil(box.y + box.height + distance + padding));
  }
  return { width, height };
}
