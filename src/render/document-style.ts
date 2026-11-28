import type { DocumentText, FrameStyle, Style, StyleRule } from '../model.js';
import { withTextAppearance } from '../text-appearance.js';

type Annotation = 'title' | 'header' | 'footer' | 'caption' | 'legend' | 'notice';

function mergeStyles(styles: readonly (Style | undefined)[]): Style | undefined {
  const result: Style = {};
  for (const style of styles) {
    if (!style) continue;
    const { text, ...fields } = style;
    if (fields.line !== undefined && fields.dash === undefined) delete result.dash;
    if (fields.dash !== undefined && fields.line === undefined) delete result.line;
    Object.assign(result, Object.fromEntries(Object.entries(fields).filter(([, value]) => value !== undefined)));
    if (text) result.text = withTextAppearance(result.text, text);
  }
  return Object.keys(result).length ? result : undefined;
}

function framePaint(style?: Style): FrameStyle {
  const { text, margin, padding, ...paint } = style ?? {};
  return Object.fromEntries(Object.entries(paint).filter(([, value]) => value !== undefined));
}

/** A legacy annotation style can provide a painted box and its text.
 * A dedicated frame rule inserts paint between the inherited legacy
 * style and the explicit inline style. It supplies no text defaults.
 * PlantUML “Style (or CSS like style)”, Current Working Model.
 * https://plantuml.com/style-evolution */
export function resolveDocumentText<T extends DocumentText>(rules: readonly StyleRule[], target: Annotation, block: T | undefined, id?: string): T | undefined {
  if (!block || !rules.length) return block;
  // Metadata has no UML stereotype identity. Keep qualified source
  // rules in the model so their scopes remain explicit and inactive.
  const matching = rules.filter(({ selector }) =>
    !('stereotype' in selector && selector.stereotype !== undefined)
    && (!('id' in selector) || selector.id === undefined || selector.id === id));
  const style = mergeStyles([...matching.filter(rule => rule.selector.target === target).map(rule => rule.style), block.style]);
  const frame = mergeStyles(matching.filter(rule => rule.selector.target === `${target}-frame`).map(rule => rule.style));
  const frameStyle = frame || block.frameStyle
    ? { ...framePaint(style), ...frame, ...framePaint(block.style), ...framePaint(block.frameStyle) } : undefined;
  return { ...block, style, frameStyle };
}
