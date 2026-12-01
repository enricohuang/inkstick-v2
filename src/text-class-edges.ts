import type { AssociationEndNotation, DiagramEdge, Direction, InterfaceSymbols, RelationKind } from './model.js';

const leftHead = String.raw`(?:<\|:|<\|\||<<|<\|?|[o*#x+}^@])`;
const rightHeadChoices = String.raw`\|\|>|:\|>|>>|\|?>|\\\\|//|[*#x+{^@]`;
const rightHead = `(?:${rightHeadChoices}|o)`;
const leftMarker = String.raw`(?:${leftHead}|0\)|\)|0)`;
const middleMarker = String.raw`(?:\(0\)|\(0|0\)|0)`;
const rightMarker = String.raw`(?:${rightHead}|\(0|\(|0)`;
const shaftToken = '[-.=~]+';
const options = String.raw`\[[^\[\]]*\]`;
// PlantUML Class, “Bracketed relations (linking or arrow) style”.
// Paint can follow the last shaft character before the end marker.
// https://plantuml.com/class-diagram
const paintedRun = `${shaftToken}${options}(?:${shaftToken})?`;
// PlantUML Deployment, “Type of '0' arrow or circle arrow”. The
// middle marker separates two shaft runs. One bracket group can belong
// to either run or touch the marker. Count only the shaft characters.
// https://plantuml.com/deployment-diagram
const middleShaft = `${shaftToken}${middleMarker}${shaftToken}`;
const paintedMiddleShafts = [
  `${paintedRun}${middleMarker}${shaftToken}`, `${shaftToken}${middleMarker}${paintedRun}`,
  `${shaftToken}${options}${middleMarker}${shaftToken}`, `${shaftToken}${middleMarker}${options}${shaftToken}`,
];
const shaftForms = [shaftToken, paintedRun, middleShaft, ...paintedMiddleShafts];
export const classArrowStart = `${leftMarker}?${shaftToken}`;
// PlantUML Class attachment tails can touch the next name. A hollow
// diamond needs a boundary, otherwise its o is the first letter of the box.
// https://plantuml.com/class-diagram
const attachmentRightMarker = String.raw`(?:${rightHeadChoices}|o(?=\s|")|\(0|\(|0)`;
export const attachmentArrowEnd = `${shaftToken}${attachmentRightMarker}?`;
// With no whitespace before the target, read complete ornamented
// shafts first. Otherwise their remaining characters look like a name.
const attachmentShafts = [...paintedMiddleShafts, middleShaft, paintedRun, shaftToken];
export const attachmentArrow = `${leftMarker}?(?:${attachmentShafts.join('|')})${attachmentRightMarker}?`;
export const plainClassArrow = `${leftMarker}?(?:${shaftForms.join('|')})${rightMarker}?`;
const arrowParts = new RegExp(
  `^(?<left>${leftMarker})?(?<shaft>${shaftToken})(?:(?<middle>${middleMarker})(?<tail>${shaftToken}))?(?<right>${rightMarker})?$`, 'd',
);

type NamedEnd = NonNullable<AssociationEndNotation['source']>;
const endViews: Readonly<Partial<Record<string, NamedEnd>>> = {
  o: 'aggregation', '*': 'composition', '<|': 'generalization', '|>': 'generalization', '^': 'generalization',
  x: 'non-navigable', '#': 'square', '+': 'encircled-plus', '}': 'crow-foot', '{': 'crow-foot',
  '@': 'filled-circle', '<<': 'filled-arrow', '>>': 'filled-arrow', '<|:': 'dotted-triangle', ':|>': 'dotted-triangle',
  '<||': 'barred-triangle', '||>': 'barred-triangle', '\\\\': 'half-arrow-clockwise', '//': 'half-arrow-counterclockwise',
};
const wholePart = (end: string) => end === 'o' ? 'aggregation' : end === '*' ? 'composition' : undefined;
const sourceSymbols: Readonly<Partial<Record<string, InterfaceSymbols['source']>>> = {
  '0': 'provided', ')': 'required', '0)': 'assembly',
};
const middleSymbols: Readonly<Partial<Record<string, InterfaceSymbols['middle']>>> = {
  '0': 'provided', '(0': 'assembly-left', '0)': 'assembly-right', '(0)': 'assembly-both',
};
const targetSymbols: Readonly<Partial<Record<string, InterfaceSymbols['target']>>> = {
  '0': 'provided', '(': 'required', '(0': 'assembly',
};

function physicalViews(left: string, right: string) {
  const source = endViews[left], target = endViews[right];
  const sourceOpen = left === '<', targetOpen = right === '>';
  const navigation: DiagramEdge['navigation'] = sourceOpen && targetOpen ? 'both' : sourceOpen ? 'source' : targetOpen ? 'target' : undefined;
  return {
    ...(source || target ? { endNotation: { ...(source && { source }), ...(target && { target }) } } : {}),
    ...(navigation && { navigation }),
  };
}

interface ClassRelationship {
  kind: RelationKind;
  reverse: boolean;
  direction: Direction;
  length: number;
  dotted: boolean;
  endNotation?: AssociationEndNotation;
  interfaces?: InterfaceSymbols;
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
  return graphicalRelationship(arrow, parsed);
}

export function graphicalRelationship(arrow: string, parsed: ClassRelationship): ClassRelationship {
  const { left = '', right = '', shaft = '', tail = '' } = arrowParts.exec(arrow)!.groups!;
  const runs = shaft + tail;
  const line = parsed.dotted ? 'dashed' : runs.includes('~') ? 'dotted' : runs.includes('=') ? 'bold' : undefined;
  return {
    kind: 'view-connection', direction: parsed.length > 1 ? 'down' : 'right', reverse: false,
    length: parsed.length, dotted: parsed.dotted,
    ...physicalViews(left, right), ...(parsed.interfaces && { interfaces: parsed.interfaces }), ...(line && { line }),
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
  const view = graphicalRelationship(arrow, parsed);
  if (view.interfaces) return { ...view, kind: family === 'component' ? 'connector' : 'association' };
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
  for (const run of ['shaft', 'tail']) {
    const late = /[-.=]+(~)/d.exec(parts.groups![run] ?? '');
    if (late) return parts.indices!.groups![run]![0] + late.indices![1]![0];
  }
}

/** PlantUML Class, “Relations between classes” and “Changing arrows
 * orientation”. Single UML heads preserve their semantic ends. A glyph
 * alias or compound view retains written endpoints. The exception is a
 * single whole-part diamond and a navigable part end, which can describe
 * the same semantic whole and part together.
 * https://plantuml.com/class-diagram */
export function classRelationship(arrow: string): ClassRelationship {
  const { left = '', middle = '', right = '', shaft = '', tail = '' } = arrowParts.exec(arrow)!.groups!;
  const runs = shaft + tail;
  const length = runs.length;
  const dotted = runs.includes('.');
  const layout = { length, dotted };
  const forward = length > 1 ? 'down' : 'right';
  const backward = length > 1 ? 'up' : 'left';
  const sourceOpen = left === '<';
  const targetOpen = right === '>';
  const source = sourceSymbols[left], center = middleSymbols[middle], target = targetSymbols[right];
  const views = physicalViews(left, right);
  if (source || center || target) return {
    kind: 'association', ...layout, reverse: false, direction: forward, ...views,
    interfaces: { ...(source && { source }), ...(center && { middle: center }), ...(target && { target }) },
  };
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
  if (views.endNotation) return { kind: 'association', ...layout, reverse: false, direction: forward, ...views };
  if (sourceOpen && targetOpen) return {
    kind: dotted ? 'dependency' : 'association', ...layout, reverse: false, direction: forward, navigation: 'both',
  };
  const kind = sourceOpen || targetOpen ? dotted ? 'dependency' : 'directed-association' : 'association';
  return { kind, ...layout, reverse: sourceOpen, direction: sourceOpen ? backward : forward };
}
