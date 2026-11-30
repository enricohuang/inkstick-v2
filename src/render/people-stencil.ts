import type { DescriptionShape, FrameStyle } from '../model.js';
import type { DrawingSurface } from './canvas.js';
import type { PlacedNode } from './graph.js';
import { drawActorVariant } from './actor.js';

type PeopleShape = 'actor' | 'actor-business' | 'person';
const actorBody = { width: 50, height: 74, captionTop: 86 };
const personBody = { width: 72, height: 66, captionTop: 78 };

export function peopleStencil(shape: DescriptionShape | undefined) {
  if (shape === 'actor' || shape === 'actor-business') return actorBody;
  if (shape === 'person') return personBody;
}

/** UML 2.5.1 §§18.1.4 and 18.2.1 define the Actor glyph and role.
 * PlantUML Deployment “Declaring element” supplies Person and Use Case
 * “Business Actor” shows the diagonal identifying that variant.
 * https://www.omg.org/spec/UML/2.5.1/PDF
 * https://plantuml.com/deployment-diagram
 * https://plantuml.com/use-case-diagram */
export function drawPeopleStencil(canvas: DrawingSurface, placed: PlacedNode, shape: PeopleShape, paint?: FrameStyle): void {
  const { node, x, y, width } = placed;
  const body = peopleStencil(shape)!;
  const center = x + width / 2, left = center - body.width / 2, right = center + body.width / 2;
  // The Business Actor keeps the diagonal mark of its stick figure.
  if (shape === 'actor' && drawActorVariant(canvas, { x: left, y, ...body }, node.id, node.style?.actorStyle, paint)) return;
  const fill = { fill: paint?.background, fillStyle: paint?.fill };
  const head = shape === 'person' ? 24 : 22;
  canvas.ellipse({ x: center, y: y + 12 }, head, head, node.id + ':head', false, fill);
  if (shape === 'person') {
    canvas.roundedRectangle(left, y + 28, body.width, body.height - 28, 16, node.id + ':body', paint);
    return;
  }
  canvas.line([{ x: center, y: y + 24 }, { x: center, y: y + 51 }], node.id + ':torso');
  canvas.line([{ x: left + 3, y: y + 34 }, { x: right - 3, y: y + 34 }], node.id + ':arms');
  canvas.line([{ x: left + 5, y: y + body.height }, { x: center, y: y + 51 }, { x: right - 5, y: y + body.height }], node.id + ':legs');
  if (shape === 'actor-business') canvas.group('data-business-actor-slash="true"', () =>
    canvas.line([{ x: center - 13, y: y + 25 }, { x: center, y }], node.id + ':business'));
}
