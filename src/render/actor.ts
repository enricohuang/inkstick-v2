import type { FrameStyle } from '../model.js';
import type { DrawingSurface } from './canvas.js';

export const actorGeometry = {
  headY: 15, headRadius: 11, torsoTop: 26, armY: 36, armReach: 23, hipY: 53, footY: 73, labelTop: 79,
} as const;

export const useCaseActorGeometry = {
  ...actorGeometry, headRadius: 12, torsoTop: 28, hipY: 54, labelTop: 80,
} as const;

/** Stick figure from OMG UML 2.5.1 §18.1.4 and Figure 18.6.
 * https://www.omg.org/spec/UML/2.5.1/PDF */
export function drawActor(canvas: DrawingSurface, x: number, y: number, id: string,
  options?: { useCase?: true; paint?: FrameStyle }): void {
  const { headY, headRadius, torsoTop, armY, armReach, hipY, footY } =
    options?.useCase ? useCaseActorGeometry : actorGeometry;
  const { background, fill } = options?.paint ?? {};
  const outline = options?.paint;
  const paint = options && { fill: background, outline, fillStyle: fill ?? (background === undefined ? 'none' as const : 'solid' as const) };
  canvas.ellipse({ x, y: y + headY }, 2 * headRadius, 2 * headRadius, `${id}:head`, false, paint);
  canvas.line([{ x, y: y + torsoTop }, { x, y: y + hipY }], `${id}:torso`, false, outline);
  canvas.line([{ x: x - armReach, y: y + armY }, { x: x + armReach, y: y + armY }], `${id}:arms`, false, outline);
  canvas.line([{ x: x - 20, y: y + footY }, { x, y: y + hipY }, { x: x + 20, y: y + footY }], `${id}:legs`, false, outline);
}
