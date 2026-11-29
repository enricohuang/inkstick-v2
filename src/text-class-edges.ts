import type { AssociationEndNotation, DiagramEdge, Direction, RelationKind } from './model.js';

const leftHead = String.raw`(?:<\|?|[o*#x+}^])`;
const rightHead = String.raw`(?:\|?>|[o*#x+{^])`;
export const classArrowStart = String.raw`${leftHead}?[-.]+`;
export const plainClassArrow = String.raw`${classArrowStart}(?:\[[^\[\]]*\][-.]+)?${rightHead}?`;
const arrowParts = new RegExp(String.raw`^(${leftHead})?([-.]+)(${rightHead})?$`);

type NamedEnd = NonNullable<AssociationEndNotation['source']>;
const endViews: Readonly<Partial<Record<string, NamedEnd>>> = {
  o: 'aggregation', '*': 'composition', '<|': 'generalization', '|>': 'generalization', '^': 'generalization',
  x: 'non-navigable', '#': 'square', '+': 'encircled-plus', '}': 'crow-foot', '{': 'crow-foot',
};
const wholePart = (end: string) => end === 'o' ? 'aggregation' : end === '*' ? 'composition' : undefined;

interface ClassRelationship {
  kind: RelationKind;
  reverse: boolean;
  direction: Direction;
  length: number;
  dotted: boolean;
  endNotation?: AssociationEndNotation;
  navigation?: DiagramEdge['navigation'];
}

/** PlantUML Class, “Relations between classes” and “Changing arrows
 * orientation”. Single UML heads preserve their semantic ends. A glyph
 * alias or compound view retains written endpoints. The exception is a
 * single whole-part diamond and a navigable part end, which can describe
 * the same semantic whole and part together.
 * https://plantuml.com/class-diagram */
export function classRelationship(arrow: string): ClassRelationship {
  const [, left = '', shaft, right = ''] = arrowParts.exec(arrow)!;
  const length = shaft!.length;
  const dotted = shaft!.includes('.');
  const layout = { length, dotted };
  const forward = length > 1 ? 'down' : 'right';
  const backward = length > 1 ? 'up' : 'left';
  const sourceOpen = left === '<';
  const targetOpen = right === '>';
  const source = endViews[left], target = endViews[right];
  const whole = wholePart(left) ?? wholePart(right);
  if (whole && (wholePart(left) && (!right || targetOpen) || wholePart(right) && (!left || sourceOpen))) {
    const reverse = Boolean(wholePart(right));
    return { kind: whole, ...layout, reverse, direction: reverse ? backward : forward,
      ...(sourceOpen || targetOpen ? { navigation: 'target' } : {}) };
  }
  if (left === '<|' && !right || right === '|>' && !left) {
    const reverse = left === '<|';
    return { kind: dotted ? 'realization' : 'generalization', ...layout, reverse, direction: reverse ? backward : forward };
  }
  if (source || target) return {
    kind: 'association', ...layout, reverse: false, direction: forward,
    endNotation: { ...(source && { source }), ...(target && { target }) },
    ...(sourceOpen ? { navigation: 'source' } : targetOpen ? { navigation: 'target' } : {}),
  };
  if (sourceOpen && targetOpen) return {
    kind: dotted ? 'dependency' : 'association', ...layout, reverse: false, direction: forward, navigation: 'both',
  };
  const kind = sourceOpen || targetOpen ? dotted ? 'dependency' : 'directed-association' : 'association';
  return { kind, ...layout, reverse: sourceOpen, direction: sourceOpen ? backward : forward };
}
