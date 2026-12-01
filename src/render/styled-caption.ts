import type { BackgroundPaint, TextColor, TextStyle } from '../model.js';
import type { RichStyle } from '../rich-text.js';
import type { DrawingSurface, ScopedLinkPaint } from './canvas.js';
import { styledCaption, wrapStyledCaption } from './rich-layout.js';
import { captionRowsHeight, FONT_SIZE, LINE_HEIGHT, type CaptionRow, type TextMetrics } from './text.js';

export interface StyledCaptionRow extends CaptionRow {
  italic?: boolean;
  underline?: boolean;
  appearance?: { style: TextStyle; typography: RichStyle; size: number };
}

/** Shaping and drawing both use the selected face and the same composed
 * emphasis. UML 2.5.1 §§9.2.4.1 and 9.8.4 supply the abstract/instance
 * emphasis carried by the caller. Font selection follows CSS Fonts 4 §5.
 * https://www.w3.org/TR/2024/WD-css-fonts-4-20240201/#font-matching-algorithm */
export function measureStyledCaption(
  value: string, limit: number, text: TextMetrics, style: TextStyle,
  emphasis: Pick<StyledCaptionRow, 'italic' | 'underline'>, allowBlocks = true,
): (StyledCaptionRow & { underline: boolean })[] {
  const { font, bold, weight, tabSize, monospacedFont } = style;
  const underline = emphasis.underline ?? false;
  const typography = { font, bold, weight, italic: emphasis.italic || style.italic, underline,
    ...(tabSize !== undefined && { tabSize }), ...(monospacedFont !== undefined && { monospacedFont }) };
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

export function scopedLinkPaint(style: TextStyle | undefined, background?: BackgroundPaint): ScopedLinkPaint | undefined {
  if (style?.hyperlinkColor === undefined && style?.hyperlinkUnderline === undefined && style?.hyperlinkDash === undefined) return;
  return { color: style.hyperlinkColor, underline: style.hyperlinkUnderline, dash: style.hyperlinkDash, background };
}

export function drawStyledCaption(
  canvas: DrawingSurface, row: StyledCaptionRow, left: number, right: number, top: number,
  alignment: 'left' | 'center' | 'right', background?: BackgroundPaint,
  ink: { color?: TextColor; halo?: BackgroundPaint | true } = {},
): void {
  const { text, underline, italic, structured, appearance } = row;
  const align = appearance?.style.alignment ?? alignment;
  const x = align === 'left' ? left : align === 'right' ? right : (left + right) / 2;
  const color = appearance?.style.color ?? ink.color;
  canvas.text(text, x, top, appearance?.size, align, {
    italic, underline, structured, typography: appearance?.typography ?? (ink.color === undefined ? undefined : {}),
    wrapWidth: structured ? appearance?.style.wrapWidth : undefined,
    halo: ink.halo,
    linkPaint: scopedLinkPaint(appearance?.style, background),
    ...(color !== undefined && { textPaint: { color, background, contrastBackground: appearance?.style.contrastBackground } }),
  });
}

export function styledCaptionExtent(rows: readonly StyledCaptionRow[]): { width: number; height: number } {
  return { width: Math.max(0, ...rows.map(row => row.width ?? 0)), height: captionRowsHeight(rows) };
}
