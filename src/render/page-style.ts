import type { BoxSpacing, Diagram, Insets, PageBorder, PageStyle, StyleRule, StyleSelector } from '../model.js';

export const styleSpecificity = (selector: StyleSelector): number =>
  (selector.id === undefined ? 0 : 1_000) + (selector.stereotype === undefined && selector.styleClass === undefined ? 0 : 100)
  + (selector.cascade === 'source-order' ? 0 : (selector.kind === undefined ? 0 : 10)
    + (selector.notation === undefined ? 0 : 10) + (selector.target === 'element' ? 0 : 1));

export function orderedDiagramRules(diagram: Pick<Diagram, 'type' | 'styleRules'>): StyleRule[] {
  const rules = (diagram.styleRules ?? []).filter(rule => !rule.selector.diagram || rule.selector.diagram === diagram.type);
  return rules.sort((a, b) => styleSpecificity(a.selector) - styleSpecificity(b.selector));
}

/** The page selector matches the exact diagram family where qualified.
 * Specificity ranks outrank legacy and CSS source-order rules. Later
 * values win ties, and explicit canonical fields apply last. */
export function resolvePageStyle(diagram: Pick<Diagram, 'type' | 'pageStyle' | 'styleRules'>): PageStyle {
  const style: PageStyle = {};
  let border: PageBorder = {};
  for (const rule of orderedDiagramRules(diagram)) {
    // The rule's target determines which independent surface owns the paint.
    if (isBorderRule(rule)) border = { ...border, ...rule.style };
    else if (isPageRule(rule)) {
      if (rule.style.background !== undefined) style.background = rule.style.background;
      if (rule.style.margin !== undefined) style.margin = rule.style.margin;
    }
  }
  const inline = diagram.pageStyle;
  if (inline?.background !== undefined) style.background = inline.background;
  if (inline?.margin !== undefined) style.margin = inline.margin;
  if (Object.values(border).some(value => value !== undefined) || inline?.border !== undefined)
    style.border = { ...border, ...inline?.border };
  return style;
}

function isPageRule(rule: StyleRule): rule is Extract<StyleRule, { selector: { target: 'page' } }> {
  return rule.selector.target === 'page';
}

function isBorderRule(rule: StyleRule): rule is Extract<StyleRule, { selector: { target: 'page-border' } }> {
  return rule.selector.target === 'page-border';
}

export function boxInsets(spacing: BoxSpacing = 0): Insets {
  return typeof spacing === 'number' ? { top: spacing, right: spacing, bottom: spacing, left: spacing } : spacing;
}
