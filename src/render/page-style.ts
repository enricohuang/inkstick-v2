import type { BoxSpacing, Diagram, Insets, PageStyle } from '../model.js';

const specificity = (mode?: 'specificity' | 'source-order') => mode === 'source-order' ? 0 : 1;

/** The page selector matches the exact diagram family where qualified.
 * Specificity ranks outrank legacy and CSS source-order rules. Later
 * values win ties, and explicit canonical fields apply last. */
export function resolvePageStyle(diagram: Pick<Diagram, 'type' | 'pageStyle' | 'styleRules'>): PageStyle {
  const rules = (diagram.styleRules ?? []).filter(rule => !rule.selector.diagram || rule.selector.diagram === diagram.type);
  rules.sort((a, b) => specificity(a.selector.cascade) - specificity(b.selector.cascade));
  const style: PageStyle = {};
  for (const { background, margin } of [...rules.map(rule => rule.style), diagram.pageStyle ?? {}]) {
    if (background !== undefined) style.background = background;
    if (margin !== undefined) style.margin = margin;
  }
  return style;
}

export function pageInsets(margin: BoxSpacing): Insets {
  return typeof margin === 'number' ? { top: margin, right: margin, bottom: margin, left: margin } : margin;
}
