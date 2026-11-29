import type { Direction } from './model.js';
import { classRelationship } from './text-class-edges.js';

export const qualifierCaptionPattern = String.raw`\[[^\[\]]*\]`;
const directionWord = '[A-Za-z]+';
const bracketPaint = String.raw`\[[^\[\]]*\]`;
const directionClause = `(?:${directionWord}(?:${bracketPaint})?|${bracketPaint}${directionWord})`;
const shaft = `[-.]+(?:${directionClause}[-.]+)?`;
export const qualifiedArrow = `(?:<\\|?${shaft}|[o*]${shaft}|${shaft}(?:\\|>|[o*>])?)`;

const directions = new Map<string, Direction>([
  ['left', 'left'], ['le', 'left'], ['l', 'left'], ['right', 'right'], ['ri', 'right'], ['r', 'right'],
  ['up', 'up'], ['u', 'up'], ['down', 'down'], ['do', 'down'], ['d', 'down'],
]);
const opposite: Record<Direction, Direction> = { left: 'right', right: 'left', up: 'down', down: 'up' };

/** PlantUML Class “Changing arrows orientation” and State “Arrow direction”
 * supply the direction tokens. Store placement relative to the semantic
 * ends, which can reverse the written arrow (OMG UML 2.5.1 §11.5.4).
 * https://plantuml.com/class-diagram
 * https://plantuml.com/state-diagram
 * https://www.omg.org/spec/UML/2.5.1/PDF */
export function structuralArrowWithDirection(arrow: string) {
  const token = /(?<=[-.])([a-z]+)(?=[-.])/i.exec(arrow);
  const direction = token ? directions.get(token[1]!.toLowerCase()) : undefined;
  if (token && !direction) return { issue: { offset: token.index, token: token[1]! } };
  const shape = token ? arrow.replace(token[0], '') : arrow;
  const relation = classRelationship(shape);
  const placement = direction ? relation.reverse ? opposite[direction] : direction : undefined;
  return { ...relation, placement, shape, directionOffset: token?.index };
}

export function malformedQualifierOffset(value: string, start: number): number {
  const close = value.indexOf(']', start + 1);
  const nested = value.indexOf('[', start + 1);
  if (nested !== -1 && (close === -1 || nested < close)) return nested;
  return close <= start + 1 ? start : close + 1;
}
