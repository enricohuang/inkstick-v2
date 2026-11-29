import type { Direction, RelationKind } from './model.js';

// Original implementation of the public PlantUML Class guide, “Relations
// between classes”. A whole–part mark identifies the whole regardless of
// its position in source. A directed head identifies the semantic target.
export const classArrowStart = String.raw`(?:<\|?|[o*])?[-.]{1,2}`;
const shaft = String.raw`[-.]{1,2}(?:\[[^\[\]]*\][-.]{1,2})?`;
export const plainClassArrow = `(?:<\\|?${shaft}|[o*]${shaft}|${shaft}(?:\\|>|[o*>])?)`;

export function classRelationship(arrow: string): { kind: RelationKind; reverse: boolean; direction: Direction } {
  const wholePart = arrow.includes('*') || arrow.includes('o');
  const reverse = wholePart ? !/^[o*]/.test(arrow) : arrow.startsWith('<');
  const vertical = /--|\.\./.test(arrow);
  const direction = reverse ? (vertical ? 'up' : 'left') : (vertical ? 'down' : 'right');
  let kind: RelationKind = 'association';
  if (wholePart) kind = arrow.includes('*') ? 'composition' : 'aggregation';
  else if (arrow.includes('|')) kind = arrow.includes('.') ? 'realization' : 'generalization';
  else if (/[<>]/.test(arrow)) kind = arrow.includes('.') ? 'dependency' : 'directed-association';
  return { kind, reverse, direction };
}
