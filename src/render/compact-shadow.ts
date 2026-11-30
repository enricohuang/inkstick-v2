import type { Style } from '../model.js';
import type { PlacedNode } from './graph.js';

interface ShadowBox { x: number; y: number; width: number; height: number }
export interface ShadowSilhouette {
  box: ShadowBox;
  distance: number;
  fill: boolean;
  strokeWidth?: number;
  radius?: number;
  innerDisc?: boolean;
}

const bars = new Set(['fork', 'join', 'synchronization']);
const circles = new Set(['initial', 'final', 'flow-final', 'flow-connector', 'history', 'deep-history']);

function shadowFilled(style: Style): boolean {
  if (style.fill === 'none') return false;
  const paint = style.background;
  return typeof paint !== 'string' || (paint !== 'transparent' && !/^#[a-f0-9]{6}00$/i.test(paint));
}

/** SVG 2 §13 defines shape fill and stroke separately. Derive a passive
 * silhouette from the measured symbol, using the same outline as the
 * visible owner. The owner's layout bounds determine the offset cap.
 * Drawing the offset layer leaves routing, text and sketch seeds alone.
 * https://www.w3.org/TR/SVG2/painting.html */
export function compactSymbolShadow(placed: PlacedNode): ShadowSilhouette | undefined {
  const { node, x, y, width, height } = placed;
  const { kind, style } = node;
  if (!style?.shadow || (!circles.has(kind) && !bars.has(kind))) return;
  const distance = Math.min(style.shadow, Math.min(width, height) / 2);
  if (distance <= 0) return;
  const history = kind === 'history' || kind === 'deep-history';
  const box = history ? { x: x + width / 2 - 15, y: y + height / 2 - 15, width: 30, height: 30 }
    : { x, y, width, height };
  const fill = shadowFilled(style);
  const ring = kind === 'final' || kind === 'flow-final';
  return { box, distance, fill: ring ? false : fill, strokeWidth: style.width,
    ...(kind === 'final' && fill && { innerDisc: true }), ...(bars.has(kind) && { radius: 3 }) };
}

export function compactShadowExtent(
  nodes: readonly PlacedNode[], size: { width: number; height: number },
): { width: number; height: number } {
  let { width, height } = size;
  for (const node of nodes) {
    const shadow = compactSymbolShadow(node);
    if (!shadow) continue;
    const { box, distance } = shadow;
    const padding = (shadow.strokeWidth ?? 2) / 2 + 2;
    width = Math.max(width, Math.ceil(box.x + box.width + distance + padding));
    height = Math.max(height, Math.ceil(box.y + box.height + distance + padding));
  }
  return { width, height };
}
