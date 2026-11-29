import type { BoxSpacing, Diagram, Insets, PageBorder, PageStyle, StyleRule } from '../model.js';

import { styleSpecificity } from '../style-matching.js';
import { baseAppearance } from './base-appearance.js';

export function orderedDiagramRules(diagram: Pick<Diagram, 'type' | 'colorScheme' | 'styleRules'>): StyleRule[] {
  // Select the variant before applying specificity and authored order.
  // Unqualified rules participate in both variants. A named appearance
  // can supply dark paints while the model's implicit scheme stays light.
  const scheme = diagram.colorScheme ?? 'light';
  const rules = (diagram.styleRules ?? []).filter(({ colorScheme, selector }) =>
    (colorScheme === undefined || colorScheme === scheme) && (selector.diagram === undefined || selector.diagram === diagram.type));
  return rules.sort((a, b) => styleSpecificity(a.selector) - styleSpecificity(b.selector));
}

/** The page selector matches the exact diagram family where qualified.
 * Specificity ranks outrank legacy and CSS source-order rules. Later
 * values win ties, and explicit canonical fields apply last. */
export function resolvePageStyle(diagram: Pick<Diagram, 'type' | 'theme' | 'colorScheme' | 'pageStyle' | 'styleRules'>): PageStyle {
  const style: PageStyle = diagram.theme === 'paper' && diagram.colorScheme !== 'dark'
    ? {} : { background: baseAppearance(diagram.theme, diagram.colorScheme).background };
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
