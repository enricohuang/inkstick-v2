import type { FrameStyle } from '../model.js';
import type { DrawingSurface } from './canvas.js';
import type { PlacedNode } from './graph.js';

export const collectionsStencil = { width: 64, height: 36 };
const offset = { x: 7, y: 6 };

/** PlantUML Deployment “Declaring element” shows two overlapping
 * collection faces above an exterior caption. Paint the rear face
 * first and keep the attachment rectangle around the two faces.
 * https://plantuml.com/deployment-diagram */
export function drawCollectionsStencil(canvas: DrawingSurface, placed: PlacedNode, paint?: FrameStyle): void {
  const { width, height } = collectionsStencil;
  const x = placed.x + (placed.width - width) / 2, y = placed.y;
  const key = placed.node.id;
  canvas.roundedRectangle(x + offset.x, y + offset.y, width - offset.x, height - offset.y, 1, key + ':rear', paint);
  canvas.roundedRectangle(x, y, width - offset.x, height - offset.y, 1, key + ':front', paint);
}
