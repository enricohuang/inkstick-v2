import type { BackgroundPaint, FrameStyle } from '../model.js';
import type { RendererName } from './backend.js';
import type { DrawingSurface, Point } from './canvas.js';
import { documentFramePaint } from './document-frame.js';

export const collectionHeadGeometry = { offset: 8, caption: 18, corner: 2 } as const;

/** PlantUML Sequence, “Declaring participant”, depicts a collection
 * using two offset cards. Both cards belong to the same Lifeline.
 * https://plantuml.com/sequence-diagram */
export function drawSequenceCollections(
  canvas: DrawingSurface, area: Point & { width: number; height: number },
  key: string, color: string, renderer: RendererName, paint: Pick<FrameStyle, 'background' | 'fill'>,
): BackgroundPaint | undefined {
  const { offset, corner } = collectionHeadGeometry;
  const width = area.width - offset, height = area.height - offset;
  const style = { color, background: paint.background, fill: paint.fill ?? 'hachure' } satisfies FrameStyle;
  const fill = paint.fill === 'none' ? undefined : documentFramePaint({ ...style, fill: 'solid' }, false, renderer).fill;
  canvas.roundedRectangle(area.x + offset, area.y, width, height, corner, `${key}:rear`, style);
  // The front card's backing covers the rear card in their overlap.
  canvas.roundedRectangle(area.x, area.y + offset, width, height, corner, `${key}:front`, { ...style, background: fill });
  return fill;
}
