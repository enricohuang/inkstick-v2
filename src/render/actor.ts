import type { ActorStyle, FrameStyle } from '../model.js';
import type { DrawingSurface, Point } from './canvas.js';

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

const suitedBody = [
  [15, 98], [15, 66], [23, 53], [39, 45], [50, 51], [61, 45],
  [77, 53], [85, 66], [85, 98],
] as const;
const openBody = [
  [36, 25], [64, 25], [77, 36], [96, 58], [83, 65], [66, 49],
  [64, 61], [77, 97], [62, 97], [50, 75], [38, 97], [23, 97],
  [36, 61], [34, 49], [17, 65], [4, 58], [23, 36],
] as const;

/** PlantUML Use Case and Sequence, “Change Actor style”, name the
 * two alternate views. Draw original closed shapes inside the existing
 * Actor footprint. The measured caption and connection axes keep the
 * UML 2.5.1 §18.1.4 role and geometry across all three depictions.
 * https://plantuml.com/use-case-diagram#change-actor-style
 * https://plantuml.com/sequence-diagram#change-actor-style
 * https://www.omg.org/spec/UML/2.5.1/PDF */
export function drawActorVariant(canvas: DrawingSurface, box: Point & { width: number; height: number }, key: string,
  variant: ActorStyle | undefined, paint: FrameStyle = {}): boolean {
  if (!variant || variant === 'stickman') return false;
  const { x, y, width, height } = box;
  const suited = variant === 'awesome';
  const point = ([horizontal, vertical]: readonly [number, number]) => ({
    x: x + horizontal * width / 100, y: y + vertical * height / 100,
  });
  const figure = suited ? suitedBody : openBody;
  const head = suited ? { center: 21, width: 0.57, height: 0.37 } : { center: 12, width: 0.27, height: 0.20 };
  const fill = paint.fill ?? 'solid';
  const outline = paint.width === 0 ? { ...paint, color: 'transparent', strokeGradient: null } : paint;
  canvas.group(`data-actor-style="${variant}"`, () => {
    canvas.ellipse(point([50, head.center]), width * head.width, height * head.height, key + ':head', false,
      { fill: paint.background, fillStyle: fill, outline }, box);
    canvas.outline(figure.map(point), key + ':body', false, { ...outline, fill }, box);
  });
  return true;
}
