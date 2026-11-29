import type { AssociationEndNotation, DiagramEdge, Direction, RelationKind } from './model.js';

const leftHead = String.raw`(?:<\|:|<\|\||<<|<\|?|[o*#x+}^@])`;
const rightHead = String.raw`(?:\|\|>|:\|>|>>|\|?>|\\\\|//|[o*#x+{^@])`;
const shaftToken = '[-.=~]+';
export const classArrowStart = String.raw`${leftHead}?${shaftToken}`;
export const plainClassArrow = String.raw`${classArrowStart}(?:\[[^\[\]]*\]${shaftToken})?${rightHead}?`;
const arrowParts = new RegExp(String.raw`^(${leftHead})?(${shaftToken})(${rightHead})?$`, 'd');

type NamedEnd = NonNullable<AssociationEndNotation['source']>;
const endViews: Readonly<Partial<Record<string, NamedEnd>>> = {
  o: 'aggregation', '*': 'composition', '<|': 'generalization', '|>': 'generalization', '^': 'generalization',
  x: 'non-navigable', '#': 'square', '+': 'encircled-plus', '}': 'crow-foot', '{': 'crow-foot',
  '@': 'filled-circle', '<<': 'filled-arrow', '>>': 'filled-arrow', '<|:': 'dotted-triangle', ':|>': 'dotted-triangle',
  '<||': 'barred-triangle', '||>': 'barred-triangle', '\\\\': 'half-arrow-clockwise', '//': 'half-arrow-counterclockwise',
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
  line?: NonNullable<DiagramEdge['style']>['line'];
}

const descriptionMark = /[~=@/\\]|<<|>>|\|\||:/;

/** PlantUML Deployment “All type of arrow line” and “Type of arrow head”.
 * A Package view keeps written identity and can show either physical end.
 * A bare dotted directed head or triangle still lowers to a semantic
 * Dependency or Realization through the regular structural path.
 * https://plantuml.com/deployment-diagram */
export function packageRelationship(arrow: string, parsed: ClassRelationship): ClassRelationship {
  if (parsed.kind === 'dependency' || parsed.kind === 'realization') return parsed;
  return writtenRelationship(arrow, parsed);
}

function writtenRelationship(arrow: string, parsed: ClassRelationship): ClassRelationship {
  const [, left = '', shaft, right = ''] = arrowParts.exec(arrow)!;
  const source = endViews[left], target = endViews[right];
  const sourceOpen = left === '<', targetOpen = right === '>';
  const navigation = sourceOpen && targetOpen ? 'both' : sourceOpen ? 'source' : targetOpen ? 'target' : undefined;
  const line = parsed.dotted ? 'dashed' : shaft!.includes('~') ? 'dotted' : shaft!.includes('=') ? 'bold' : undefined;
  return {
    kind: 'view-connection', direction: parsed.length > 1 ? 'down' : 'right', reverse: false,
    length: parsed.length, dotted: parsed.dotted,
    ...(source || target ? { endNotation: { ...(source && { source }), ...(target && { target }) } } : {}),
    ...(navigation && { navigation }), ...(line && { line }),
  };
}

/** PlantUML Deployment “Linking or arrow”, Component “Basic example”
 * and Use Case “Extension” provide the outer head and shaft spellings.
 * A Component connection may use a solid Dependency shaft. A simple
 * Use Case triangle remains inheritance. Deployment triangles and
 * Deployment or Use Case diamonds show their glyphs at the written end.
 * https://plantuml.com/deployment-diagram
 * https://plantuml.com/component-diagram
 * https://plantuml.com/use-case-diagram */
export function descriptionRelationship(
  arrow: string, family: 'component' | 'deployment' | 'use-case', parsed: ClassRelationship,
): ClassRelationship {
  if (parsed.kind === 'dependency' || parsed.kind === 'realization') return parsed;
  const view = writtenRelationship(arrow, parsed);
  const whole = parsed.kind === 'aggregation' || parsed.kind === 'composition';
  if (parsed.endNotation || (whole && family !== 'component') ||
      (family === 'deployment' && parsed.kind === 'generalization')) return { ...view, kind: 'association' };
  if (parsed.kind === 'directed-association' && family !== 'use-case')
    return { ...parsed, kind: 'dependency', line: view.line ?? 'solid' };
  if (parsed.kind === 'association' && family === 'component' && !parsed.navigation)
    return { ...parsed, kind: 'connector', line: view.line };
  return { ...parsed, line: view.line };
}

export function isDescriptionArrow(arrow: string): boolean {
  return descriptionMark.test(arrow);
}

export function lateTildeOffset(arrow: string): number | undefined {
  const parts = arrowParts.exec(arrow)!;
  const late = /[-.=]+(~)/d.exec(parts[2]!);
  if (late) return parts.indices![2]![0] + late.indices![1]![0];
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
