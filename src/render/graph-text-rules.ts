import type { BoxSpacing, DiagramEdge, DiagramNode, FillStyle, StyleRule, StyleSelector, TextStyle } from '../model.js';
import { descriptionShapeOf } from '../description-shapes.js';
import { boxedClassifierKinds } from '../registry.js';
import { withTextAppearance } from '../text-appearance.js';
import { matchingStyleRules } from '../style-matching.js';
import { mergeStyles } from '../style-merge.js';
import { componentView } from './component.js';

const classifierTextParts = {
  'node-header': 'headerTextStyle', 'node-member': 'memberTextStyle', 'node-stereotype': 'stereotypeTextStyle',
} as const;
type ClassifierTextPart = keyof typeof classifierTextParts;
const boxedKinds: ReadonlySet<string> = new Set(boxedClassifierKinds);
type CaptionOwner = Pick<DiagramNode, 'stereotype' | 'stereotypes' | 'styleClasses'> & { id?: string };
type CaptionView = Pick<DiagramNode, 'descriptionShape' | 'objectNotation' | 'interfaceNotation'> & { kind: string };

export function matchingGraphTextRules(
  rules: readonly StyleRule[], node: CaptionOwner | undefined, view?: CaptionView, workflowScope?: StyleSelector['workflowScope'],
): StyleRule[] {
  const stereotypes = node?.stereotypes?.map(value => typeof value === 'string' ? value : value.name) ?? [node?.stereotype];
  const boxed = view && boxedKinds.has(view.kind) && view.objectNotation === undefined && view.interfaceNotation === undefined;
  // PlantUML Deployment supplies several silhouettes for a visual group.
  // Match the drawn stencil without changing the node's UML kind.
  // https://plantuml.com/deployment-diagram
  const descriptionShape = view && descriptionShapeOf(view);
  return matchingStyleRules(rules, {
    id: node?.id, kind: view?.kind, descriptionShape, notation: boxed ? 'classifier-box' : undefined,
    stereotypes, styleClasses: node?.styleClasses, workflowScope,
  });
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
export function classifierTextStyles(node: DiagramNode, diagramRules: readonly StyleRule[],
  workflowScope?: StyleSelector['workflowScope']): Record<ClassifierTextPart, TextStyle | undefined> {
  const matching = matchingGraphTextRules(diagramRules, node, node, workflowScope);
  const general = textFromRules(matching, ['element', 'node']);
  const part = (target: ClassifierTextPart) => {
    const style = withTextAppearance(withTextAppearance(textFromRules(matching, [target], general), node.style?.text ?? {}),
      node[classifierTextParts[target]] ?? {});
    return Object.keys(style).length ? style : undefined;
  };
  return { 'node-header': part('node-header'), 'node-member': part('node-member'), 'node-stereotype': part('node-stereotype') };
}

/** Resolve a caption's spacing before measuring it. PlantUML Style
 * “Properties that can be styled” defines Padding. UML 2.5.1 §9.2.4.1
 * places the classifier name and optional keywords in its first compartment.
 * https://plantuml.com/style-evolution
 * https://www.omg.org/spec/UML/2.5.1/PDF */
export function classifierHeaderPadding(node: DiagramNode, rules: readonly StyleRule[]): BoxSpacing | undefined {
  const inline = node.headerPadding ?? node.style?.padding;
  if (inline !== undefined) return inline;
  let name: BoxSpacing | undefined;
  let box: BoxSpacing | undefined;
  for (const rule of matchingGraphTextRules(rules, node, node)) {
    if (!('padding' in rule.style) || rule.style.padding === undefined) continue;
    if (rule.selector.target === 'node-header') name = rule.style.padding;
    else if (rule.selector.target === 'node' || rule.selector.target === 'element') box = rule.style.padding;
  }
  return name ?? box;
}

/** Header paint has an independent drawing aperture. A qualified rule
 * can inherit the main box paint, and an inline fill overrides that rule.
 * PlantUML Class, “Change class color and style (inline style)”.
 * https://plantuml.com/class-diagram */
export function classifierHeaderFill(node: DiagramNode, rules: readonly StyleRule[], inlineBox?: DiagramNode['style']): FillStyle | undefined {
  if (!boxedKinds.has(node.kind) || node.interfaceNotation === 'circle' || node.classifierSymbol) return;
  if (!rules.length) return node.headerFillStyle;
  const matching = matchingGraphTextRules(rules, node, node);
  if (!matching.some(rule => rule.selector.target === 'node-header-fill') && node.headerFillStyle === undefined) return;
  const fields: FillStyle = {};
  for (const { selector, style } of matching) {
    if (selector.target !== 'node-header-fill' && selector.target !== 'node' && selector.target !== 'element') continue;
    if ('background' in style && style.background !== undefined) fields.background = style.background;
    if ('fill' in style && style.fill !== undefined) fields.fill = style.fill;
    if ('roughness' in style && style.roughness !== undefined) fields.roughness = style.roughness;
  }
  return {
    ...fields,
    ...(inlineBox?.background !== undefined && { background: inlineBox.background }),
    ...(inlineBox?.fill !== undefined && { fill: inlineBox.fill }),
    ...(inlineBox?.roughness !== undefined && { roughness: inlineBox.roughness }),
    ...node.headerFillStyle,
  };
}

/** Keep arranged lane title wrapping out of local partition captions. */
export function partitionCaptionRules(rules: readonly StyleRule[]): StyleRule[] {
  return rules.map((rule): StyleRule => {
    if (rule.selector.target !== 'node-header' || rule.selector.kind !== 'swimlane' || rule.selector.workflowScope !== undefined ||
      !('text' in rule.style) || rule.style.text?.wrapWidth === undefined) return rule;
    return { ...rule, selector: { ...rule.selector, target: 'node-header' },
      style: { text: { ...rule.style.text, wrapWidth: undefined } } };
  });
}

/** An element rule supplies the box paint. Explicit node paint applies
 * over that layer. The same rule's text is selected by the caption
 * cascade, so role-specific text is still more precise than the box. */
export function styleGraphElement(node: DiagramNode, rules: readonly StyleRule[], workflowScope?: StyleSelector['workflowScope']): DiagramNode {
  const paint: NonNullable<DiagramNode['style']> = {};
  for (const rule of matchingGraphTextRules(rules, node, node, workflowScope)) {
    const { style } = rule;
    if ((node.kind === 'actor' || node.descriptionShape === 'actor') && 'actorStyle' in style && style.actorStyle !== undefined)
      paint.actorStyle = style.actorStyle;
    if (componentView(node) && 'componentStyle' in style && style.componentStyle !== undefined)
      paint.componentStyle = style.componentStyle;
    if (node.kind === 'package' && 'packageStyle' in style && style.packageStyle !== undefined)
      paint.packageStyle = style.packageStyle;
    if (node.kind === 'package' && 'packageFrame' in style && style.packageFrame !== undefined)
      paint.packageFrame = style.packageFrame;
    if ('color' in style && style.color !== undefined) {
      paint.color = style.color;
      delete paint.strokeGradient;
    }
    if ('background' in style && style.background !== undefined) paint.background = style.background;
    if ('fill' in style && style.fill !== undefined) paint.fill = style.fill;
    if ('shadow' in style && style.shadow !== undefined) paint.shadow = style.shadow;
    if (rule.selector.target === 'node') {
      if ('strokeGradient' in style && style.strokeGradient !== undefined) paint.strokeGradient = style.strokeGradient;
      if ('width' in style && style.width !== undefined) paint.width = style.width;
      const line = 'line' in style ? style.line : undefined;
      const dash = 'dash' in style ? style.dash : undefined;
      if (line !== undefined) {
        paint.line = line;
        if (dash === undefined) delete paint.dash;
      }
      if (dash !== undefined) {
        paint.dash = dash;
        if (line === undefined) delete paint.line;
      }
      if ('roughness' in style && style.roughness !== undefined) paint.roughness = style.roughness;
    }
  }
  if (!Object.keys(paint).length) return node;
  if (node.style?.color !== undefined && node.style.strokeGradient === undefined) delete paint.strokeGradient;
  return { ...node, style: mergeStyles([paint, node.style]) };
}

/** PlantUML “Style (or CSS like style)”, Arrow and user-defined
 * targets. Project reusable appearance before placing name labels.
 * Placement rules apply here before caption measurement. An edge's
 * presentation class and caption placement leave its UML ends intact.
 * https://plantuml.com/style-evolution */
export function styleRelationship(edge: DiagramEdge, rules: readonly StyleRule[]): DiagramEdge {
  const selected = matchingStyleRules(rules, {
    id: edge.id, kind: edge.kind, labelPlacement: edge.labelPlacement,
    stereotypes: edge.styleClasses, styleClasses: edge.styleClasses,
  });
  if (!selected.length) return edge;
  const paints = selected.map(({ style }) => {
    if (!('actorStyle' in style || 'componentStyle' in style || 'packageStyle' in style || 'packageFrame' in style || 'messageLabelAlignment' in style || 'background' in style || 'fill' in style)) return style;
    const paint = { ...style };
    if ('actorStyle' in paint) delete paint.actorStyle;
    if ('componentStyle' in paint) delete paint.componentStyle;
    if ('packageStyle' in paint) delete paint.packageStyle;
    if ('packageFrame' in paint) delete paint.packageFrame;
    if ('messageLabelAlignment' in paint) delete paint.messageLabelAlignment;
    if ('background' in paint) delete paint.background;
    if ('fill' in paint) delete paint.fill;
    return paint;
  });
  const appearance = mergeStyles([...paints, edge.style]);
  return appearance ? { ...edge, style: appearance } : edge;
}
