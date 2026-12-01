import type { Point } from './canvas.js';
import type { CornerBox } from './corners.js';

export const documentWaveBand = 16;

function paperEdge({ x, y, width, height }: CornerBox) {
  const wave = Math.min(documentWaveBand, height / 3);
  const base = y + height - wave;
  const right = x + width;
  return { x, y, right, base, pullRight: right - width / 3, pullLeft: x + width / 3,
    lift: base - wave, drop: base + wave };
}

/** SVG 2 §9.3.6 joins the straight sides with a single cubic Bézier.
 * Keep the curve inside the measured wave band so captions and adjacent
 * flows can reserve space before the renderer paints the outline.
 * https://www.w3.org/TR/SVG2/paths.html#PathDataCubicBezierCommands */
export function documentOutline(box: CornerBox): string {
  const { x, y, right, base, pullRight, pullLeft, lift, drop } = paperEdge(box);
  return `M ${x} ${y} H ${right} V ${base} C ${pullRight} ${lift} ${pullLeft} ${drop} ${x} ${base} Z`;
}

/** Reception and cell renderers share samples of that same cubic. The
 * inner controls divide the x-axis evenly, so x is linear in t. */
export function documentOutlineSamples(box: CornerBox): Point[] {
  const { x, y, right, base, lift, drop } = paperEdge(box);
  const steps = 16;
  const wave = Array.from({ length: steps + 1 }, (_, index) => {
    const t = index / steps;
    const u = 1 - t;
    return { x: right - box.width * t, y: base * (u ** 3 + t ** 3) + 3 * u * t * (u * lift + t * drop) };
  });
  return [{ x, y }, { x: right, y }, ...wave];
}
