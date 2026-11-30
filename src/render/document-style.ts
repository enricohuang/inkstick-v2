import type { DocumentText, FrameStyle, Style, StyleRule } from '../model.js';
import { mergeStyles } from '../style-merge.js';

type Annotation = 'title' | 'header' | 'footer' | 'caption' | 'legend' | 'notice';

function framePaint(style?: Style): FrameStyle {
  const { actorStyle, packageStyle, packageFrame, text, margin, padding, ...paint } = style ?? {};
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
    !('descriptionShape' in selector && selector.descriptionShape !== undefined)
    && !('stereotype' in selector && selector.stereotype !== undefined)
    && (!('id' in selector) || selector.id === undefined || selector.id === id));
  const style = mergeStyles([...matching.filter(rule => rule.selector.target === target).map(rule => rule.style), block.style]);
  const frame = mergeStyles(matching.filter(rule => rule.selector.target === `${target}-frame`).map(rule => rule.style));
  const frameStyle = frame || block.frameStyle
    ? { ...framePaint(style), ...frame, ...framePaint(block.style), ...framePaint(block.frameStyle) } : undefined;
  return { ...block, style, frameStyle };
}
