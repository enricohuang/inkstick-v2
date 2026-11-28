import type { DrawingSurface } from './canvas.js';

export const actorGeometry = {
  headY: 15, headRadius: 11, armY: 36, armReach: 23, hipY: 53, footY: 73, labelTop: 79,
} as const;

/** Stick figure from OMG UML 2.5.1 §18.1.4 and Figure 18.6. */
export function drawActor(canvas: DrawingSurface, x: number, y: number, id: string): void {
  const { headY, headRadius, armY, armReach, hipY, footY } = actorGeometry;
  canvas.ellipse({ x, y: y + headY }, 2 * headRadius, 2 * headRadius, `${id}:head`);
  canvas.line([{ x, y: y + headY + headRadius }, { x, y: y + hipY }], `${id}:torso`);
  canvas.line([{ x: x - armReach, y: y + armY }, { x: x + armReach, y: y + armY }], `${id}:arms`);
  canvas.line([{ x: x - 20, y: y + footY }, { x, y: y + hipY }, { x: x + 20, y: y + footY }], `${id}:legs`);
}
