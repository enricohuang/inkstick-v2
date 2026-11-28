import type { BackgroundPaint, DiagramNode, StyleRule, StyleSelector, TextStyle } from '../model.js';
import { boxedClassifierKinds } from '../registry.js';
import type { RichStyle } from '../rich-text.js';
import { withTextAppearance } from '../text-appearance.js';
import type { DrawingSurface } from './canvas.js';
import { styleSpecificity } from './page-style.js';
import { styledCaption, wrapStyledCaption } from './rich-layout.js';
import { FONT_SIZE, LINE_HEIGHT, type CaptionRow, type TextMetrics } from './text.js';

const classifierTextParts = {
  'node-header': 'headerTextStyle', 'node-member': 'memberTextStyle', 'node-stereotype': 'stereotypeTextStyle',
} as const;
type ClassifierTextPart = keyof typeof classifierTextParts;
const boxedKinds = new Set<DiagramNode['kind']>(boxedClassifierKinds);
type CaptionOwner = Pick<DiagramNode, 'id' | 'stereotype' | 'stereotypes'>;

export function matchingGraphTextRules(
  rules: readonly StyleRule[], node: CaptionOwner | undefined, view?: Pick<DiagramNode, 'kind' | 'objectNotation' | 'interfaceNotation'>,
): StyleRule[] {
  const names = node?.stereotypes?.map(value => typeof value === 'string' ? value : value.name) ?? [node?.stereotype];
  const boxed = view && boxedKinds.has(view.kind) && view.objectNotation === undefined && view.interfaceNotation === undefined;
  const labelPositions = new Map<StyleRule, number>();
  const matched = rules.filter(rule => {
    const { selector } = rule;
    if (('id' in selector && selector.id !== undefined && selector.id !== node?.id)
      || ('kind' in selector && selector.kind !== undefined && selector.kind !== view?.kind)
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

export interface ClassifierCaption extends CaptionRow {
  italic?: boolean;
  underline?: boolean;
  appearance?: { style: TextStyle; typography: RichStyle; size: number };
}

/** Shaping and drawing both use the selected face and the same composed
 * emphasis. UML 2.5.1 §§9.2.4.1 and 9.8.4 supply the abstract/instance
 * emphasis carried by the caller. Font selection follows CSS Fonts 4 §5.
 * https://www.w3.org/TR/2024/WD-css-fonts-4-20240201/#font-matching-algorithm */
export function measureClassifierCaption(
  value: string, limit: number, text: TextMetrics, style: TextStyle,
  emphasis: Pick<ClassifierCaption, 'italic' | 'underline'>, allowBlocks = true,
): (ClassifierCaption & { underline: boolean })[] {
  const { font, bold, weight } = style;
  const underline = emphasis.underline ?? false;
  const typography = { font, bold, weight, italic: emphasis.italic || style.italic, underline };
  const size = style.size ?? FONT_SIZE;
  const wrapWidth = style.wrapWidth ?? limit;
  const block = allowBlocks ? text.richBlock?.(value, size, typography, style.wrapWidth) : undefined;
  const rows = block ? [value] : wrapStyledCaption(value, wrapWidth, text, size, typography);
  return rows.map(textValue => {
    const layout = block ?? styledCaption(textValue, text, size, typography);
    const height = Math.max(LINE_HEIGHT, layout.lines.reduce((sum, line) => sum + line.height, 0));
    return { ...emphasis, underline, text: textValue, width: layout.width, height, structured: Boolean(block), appearance: { style, typography, size } };
  });
}

export function drawClassifierCaption(
  canvas: DrawingSurface, row: ClassifierCaption, left: number, right: number, top: number,
  alignment: 'left' | 'center', background?: BackgroundPaint,
): void {
  const { text, underline, italic, structured, appearance } = row;
  const align = appearance?.style.alignment ?? alignment;
  const x = align === 'left' ? left : align === 'right' ? right : (left + right) / 2;
  const color = appearance?.style.color;
  canvas.text(text, x, top, appearance?.size, align, {
    italic, underline, structured, typography: appearance?.typography,
    wrapWidth: structured ? appearance?.style.wrapWidth : undefined,
    ...(color !== undefined && { textPaint: { color, background, contrastBackground: appearance?.style.contrastBackground } }),
  });
}
