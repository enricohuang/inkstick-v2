/**
 * Adapted from Excalidraw, copyright (c) 2020 Excalidraw, MIT licensed.
 * Upstream: ed10ac7dca7e40f3f4a31269b4bfba980d0db41e
 * packages/element/src/shape.ts and packages/common/src/font-metadata.ts.
 * Full notice: third_party/excalidraw/LICENSE. See THIRD_PARTY_NOTICES.md.
 * Adaptations: data-only geometry, caller-resolved colors/fills, no DOM or
 * editor state. Inkstick's UML paths use the same options as closed shapes.
 */
import type { Options } from 'roughjs/bin/core.js';
import type { PrimitiveGeometry } from '../backend.js';

function adjustRoughness(element: PrimitiveGeometry, roughness: number): number {
  const maxSize = Math.max(element.width, element.height);
  const minSize = Math.min(element.width, element.height);
  if ((minSize >= 20 && maxSize >= 50) ||
      (minSize >= 15 && element.rounded && element.type !== 'ellipse') ||
      (element.type === 'line' && maxSize >= 50)) return roughness;
  return Math.min(roughness / (maxSize < 10 ? 3 : 2), 2.5);
}

export function excalidrawStrokePattern(dotted: boolean, strokeWidth: number): number[] {
  return dotted ? [1, 5 + strokeWidth] : [8, 8 + strokeWidth];
}

/** Upstream's seeded stroke/fill policy, adapted to Inkstick primitives. */
export function generateRoughOptions(element: PrimitiveGeometry, input: Options): Options {
  const strokeWidth = input.strokeWidth ?? 2;
  const roughness = input.roughness ?? 1;
  const dashed = !!input.strokeLineDash?.length;
  const dotted = dashed && input.strokeLineDash![0] === 1;
  return {
    ...input,
    strokeLineDash: dashed ? excalidrawStrokePattern(dotted, strokeWidth) : undefined,
    disableMultiStroke: dashed,
    strokeWidth: dashed ? strokeWidth + 0.5 : strokeWidth,
    fillWeight: strokeWidth / 2,
    hachureGap: strokeWidth * 4,
    roughness: adjustRoughness(element, roughness),
    // Routes remain connected even with cartoonist roughness.
    preserveVertices: element.type === 'line' || roughness < 2,
    ...(element.type === 'ellipse' ? { curveFitting: 1 } : {}),
  };
}

/** Excalifont's alphabetic baseline, using its upstream 1.25 line height. */
export function getVerticalOffset(fontSize: number): number {
  const fontSizeEm = fontSize / 1000;
  const lineGap = (fontSize * 1.25 - fontSizeEm * 886 + fontSizeEm * -374) / 2;
  return fontSizeEm * 886 + lineGap;
}
