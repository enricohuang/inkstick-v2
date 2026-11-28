import type { DiagramInput, TextStyle } from './model.js';

type FontDocument = Pick<DiagramInput, 'titleStyle' | 'header' | 'footer' | 'caption' | 'legend' | 'notices' | 'styleRules'>;

/** Use the same document font slots for source lowering and canonical validation. */
export function* documentFontStyles(diagram: FontDocument): Generator<{ style: TextStyle; path: string }> {
  if (diagram.titleStyle?.text) yield { style: diagram.titleStyle.text, path: 'titleStyle.text.font' };
  for (const role of ['header', 'footer', 'caption', 'legend'] as const) {
    const style = diagram[role]?.style?.text;
    if (style) yield { style, path: role + '.style.text.font' };
  }
  for (const [index, notice] of (diagram.notices ?? []).entries()) {
    if (notice.style?.text) yield { style: notice.style.text, path: `notices.${index}.style.text.font` };
  }
  for (const [index, rule] of (diagram.styleRules ?? []).entries()) {
    if ('text' in rule.style && rule.style.text) yield { style: rule.style.text, path: `styleRules.${index}.style.text.font` };
  }
}
