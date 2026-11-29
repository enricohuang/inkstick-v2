import type { Direction } from './model.js';
import { classRelationship } from './text-class-edges.js';

export const qualifierCaptionPattern = String.raw`\[[^\[\]]*\]`;
const shaft = '[-.]+(?:[a-z]+[-.]+)?';
export const qualifiedArrow = `(?:<\\|?${shaft}|[o*]${shaft}|${shaft}(?:\\|>|[o*>])?)`;

const directions = ['left', 'right', 'up', 'down'] as const;
const opposite: Record<Direction, Direction> = { left: 'right', right: 'left', up: 'down', down: 'up' };

/** PlantUML Class “Qualified associations” combines bracketed captions
 * with both longer shafts and explicit layout directions. Keep that
 * layout preference independent of the relationship ends (OMG UML
 * 2.5.1 §11.5.4). A reversed semantic arrow reverses its direction too.
 * https://plantuml.com/class-diagram#fbeb2067fcf011c5
 * https://www.omg.org/spec/UML/2.5.1/PDF */
export function qualifiedClassArrow(arrow: string) {
  const token = /(?<=[-.])([a-z]+)(?=[-.])/i.exec(arrow);
  const direction = token && directions.find(item => item.startsWith(token[1]!.toLowerCase()));
  if (token && !direction) return { issue: token.index };
  const shape = token ? arrow.replace(token[0], '') : arrow;
  const relation = classRelationship(shape);
  const placement = direction ? relation.reverse ? opposite[direction] : direction : undefined;
  return { ...relation, placement, shape };
}

export function malformedQualifierOffset(value: string, start: number): number {
  const close = value.indexOf(']', start + 1);
  const nested = value.indexOf('[', start + 1);
  if (nested !== -1 && (close === -1 || nested < close)) return nested;
  return close <= start + 1 ? start : close + 1;
}
