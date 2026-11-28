import type { DiagramEdge, DiagramNode, StyleRule, StyleSelector, TextStyle } from '../model.js';
import { boxedClassifierKinds } from '../registry.js';
import { withTextAppearance } from '../text-appearance.js';
import { styleSpecificity } from './page-style.js';

const classifierTextParts = {
  'node-header': 'headerTextStyle', 'node-member': 'memberTextStyle', 'node-stereotype': 'stereotypeTextStyle',
} as const;
type ClassifierTextPart = keyof typeof classifierTextParts;
const boxedKinds: ReadonlySet<string> = new Set(boxedClassifierKinds);
type CaptionOwner = Pick<DiagramNode, 'stereotype' | 'stereotypes'> & { id?: string };
type CaptionView = Pick<DiagramNode, 'objectNotation' | 'interfaceNotation'> & { kind: string };

export function matchingGraphTextRules(
  rules: readonly StyleRule[], node: CaptionOwner | undefined, view?: CaptionView,
): StyleRule[] {
  const names = node?.stereotypes?.map(value => typeof value === 'string' ? value : value.name) ?? [node?.stereotype];
  const boxed = view && boxedKinds.has(view.kind) && view.objectNotation === undefined && view.interfaceNotation === undefined;
  const labelPositions = new Map<StyleRule, number>();
  const matched = rules.filter(rule => {
    const { selector } = rule;
    if (('id' in selector && selector.id !== undefined && selector.id !== node?.id)
      || ('kind' in selector && selector.kind !== undefined && selector.kind !== view?.kind)
      || (view && selector.excludeKinds?.includes(view.kind))
      || ('notation' in selector && selector.notation !== undefined && !boxed)) return false;
    if (!('stereotype' in selector) || selector.stereotype === undefined) return true;
    const stereotype = selector.stereotype;
    const ignoreCase = 'stereotypeCase' in selector && selector.stereotypeCase === 'insensitive';
    const position = names.findIndex(name => ignoreCase ? name?.toLowerCase() === stereotype.toLowerCase() : name === stereotype);
    if (position < 0) return false;
    if ('stereotypePriority' in selector && selector.stereotypePriority === 'first') labelPositions.set(rule, position);
    return true;
  });
  // PlantUML Style “Adding user defined style targets (stereotype)”. With
  // equally specific CSS rules the first displayed label wins a property
  // tie. Apply later labels first so their remaining properties survive.
  // https://plantuml.com/style-evolution
  return labelPositions.size ? matched.sort((a, b) => styleSpecificity(a.selector) - styleSpecificity(b.selector)
    || (labelPositions.get(b) ?? 0) - (labelPositions.get(a) ?? 0)) : matched;
}

export function textFromRules(rules: readonly StyleRule[], targets: readonly StyleSelector['target'][], initial?: TextStyle): TextStyle | undefined {
  return rules.reduce((text, rule) => 'text' in rule.style && rule.style.text && targets.includes(rule.selector.target)
    ? withTextAppearance(text, rule.style.text) : text, initial);
}

/** The parent supplies defaults. Part rules override those defaults by
 * property, then the two inline layers win in increasing specificity.
 * Stereotype selectors use the model name, even when the caption is
 * displayed with a different label. See UML 2.5.1 §12.3.4, Profiles.
 * https://www.omg.org/spec/UML/2.5.1/PDF */
export function classifierTextStyles(node: DiagramNode, diagramRules: readonly StyleRule[]): Record<ClassifierTextPart, TextStyle | undefined> {
  const matching = matchingGraphTextRules(diagramRules, node, node);
  const general = textFromRules(matching, ['element', 'node']);
  const part = (target: ClassifierTextPart) => {
    const style = withTextAppearance(withTextAppearance(textFromRules(matching, [target], general), node.style?.text ?? {}),
      node[classifierTextParts[target]] ?? {});
    return Object.keys(style).length ? style : undefined;
  };
  return { 'node-header': part('node-header'), 'node-member': part('node-member'), 'node-stereotype': part('node-stereotype') };
}

export function relationshipTextStyle(edge: DiagramEdge, rules: readonly StyleRule[]): TextStyle | undefined {
  const matching = matchingGraphTextRules(rules, { id: edge.id }, { kind: edge.kind });
  const style = withTextAppearance(textFromRules(matching, ['element', 'edge']), edge.style?.text ?? {});
  return Object.keys(style).length ? style : undefined;
}
