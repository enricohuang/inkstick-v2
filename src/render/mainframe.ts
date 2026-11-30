import type { FrameStyle, Mainframe, SequenceHeaderStyle, Style, StyleRule } from '../model.js';
import { withTextAppearance } from '../text-appearance.js';
import type { DrawingSurface } from './canvas.js';
import { shadowDistance, type ShadowSilhouette } from './compact-shadow.js';
import { boxCorners, cornerBoxPath, type BoxCorners } from './corners.js';
import { measureSequenceCaption } from './sequence-caption.js';
import { resolveFrameRuleOptions } from './sequence-frame-style.js';
import { drawStyledCaption, type StyledCaptionRow } from './styled-caption.js';
import type { TextMetrics } from './text.js';

interface FrameHeading {
  tabWidth: number;
  headerHeight: number;
  lines: string[];
  rowHeights: number[];
  structured?: boolean;
  rows?: StyledCaptionRow[];
  style?: Style;
  headerStyle?: SequenceHeaderStyle;
}

interface FrameMeasure extends FrameHeading { width: number; height: number; }

export interface MainframeLayout extends FrameMeasure { x: number; y: number; }
const headingFontSize = 15;

export function styleMainframe(frame: Mainframe | undefined, rules: readonly StyleRule[]): Mainframe | undefined {
  if (!frame || !rules.length) return frame;
  return { ...frame, ...resolveFrameRuleOptions(frame, rules, 'frame', { kind: 'mainframe' }) };
}


/** PlantUML “Mainframe” and its family examples describe an optional
 * boundary around the drawing. The tab reserves measured room above
 * the family body. The heading stays on the presentation model.
 * https://plantuml.com/commons */
export function measureMainframe(
  mainframe: Mainframe, body: { width: number; height: number }, text: TextMetrics,
): FrameMeasure {
  const heading = measureMainframeHeading(mainframe, Math.max(400, body.width), text);
  return {
    ...heading,
    width: Math.ceil(Math.max(160, body.width + 64, heading.tabWidth + 64)) - 32,
    height: Math.ceil(body.height + heading.headerHeight + 32),
  };
}

export function measureMainframeHeading(mainframe: Mainframe, span: number, text: TextMetrics): FrameHeading {
  const { label, style, headerStyle, labelTextStyle } = mainframe;
  const headingFace = headerStyle?.text ? withTextAppearance(style?.text, headerStyle.text) : style?.text;
  const captionFace = labelTextStyle ? withTextAppearance(headingFace, labelTextStyle) : headingFace;
  const rows = measureSequenceCaption(label, span, text, headingFontSize, captionFace);
  const tabWidth = Math.max(54, ...rows.map(row => (row.width ?? text.measure(row.text, headingFontSize)) + 28));
  const rowHeights = rows.map(row => Math.max(26, row.height ?? 0));
  const headerHeight = Math.max(34, rowHeights.reduce((height, row) => height + row, 12));
  return {
    tabWidth, headerHeight, lines: rows.map(row => row.text), rowHeights,
    ...(rows.some(row => row.structured) && { structured: true }),
    ...(captionFace && { rows }),
    ...(style && { style }),
    ...(headerStyle && { headerStyle }),
  };
}

function mainframeShadow(frame: MainframeLayout, corners: BoxCorners): ShadowSilhouette | undefined {
  const distance = shadowDistance(frame.style, frame);
  if (!distance || frame.style?.width === 0) return;
  return { box: frame, distance, fill: false, strokeWidth: frame.style?.width, radius: 0,
    ...(corners.radius || corners.cut ? { outline: cornerBoxPath(frame, corners) } : {}) };
}

export function mainframePaintExtent(frame: MainframeLayout, size: { width: number; height: number }) {
  const shadow = mainframeShadow(frame, boxCorners(frame, frame.style));
  if (!shadow) return size;
  const padding = (shadow.strokeWidth ?? 2) / 2 + 2;
  return {
    width: Math.max(size.width, Math.ceil(frame.x + frame.width + shadow.distance + padding)),
    height: Math.max(size.height, Math.ceil(frame.y + frame.height + shadow.distance + padding)),
  };
}

export function drawMainframe(canvas: DrawingSurface, frame: MainframeLayout, family: string): void {
  const { x, y, width, height, tabWidth, headerHeight, style, headerStyle } = frame;
  const right = x + width, bottom = y + height, labelRight = x + tabWidth, labelBottom = y + headerHeight;
  canvas.group(`data-mainframe="${family}"`, () => {
    const corners = boxCorners(frame, style);
    const shadow = mainframeShadow(frame, corners);
    if (shadow) canvas.symbolShadow(shadow);
    if (style) canvas.rectangle(x, y, width, height, 'document:mainframe:box', false,
      { color: 'gray', fill: style.background === undefined ? 'none' : 'solid', ...style }, undefined, corners);
    else canvas.line([{ x, y }, { x: right, y }, { x: right, y: bottom }, { x, y: bottom }, { x, y }], 'document:mainframe:box');

    const tab: FrameStyle | undefined = headerStyle || style ? {
      color: 'gray', fill: 'solid',
      ...(headerStyle?.inherit !== false && { color: style?.color ?? 'gray', width: style?.width,
        roughness: style?.roughness, line: style?.line, dash: style?.dash }),
      ...headerStyle,
    } : undefined;
    const points = [
      { x, y }, { x: labelRight, y }, { x: labelRight, y: labelBottom - 10 },
      { x: labelRight - 10, y: labelBottom }, { x, y: labelBottom },
    ];
    canvas.clipBox(frame, corners, () => canvas.outline(points, 'document:mainframe:tab', false, tab));

    let rowY = y + 5;
    frame.lines.forEach((line, index) => {
      const row = frame.rows?.[index];
      if (row?.appearance) drawStyledCaption(canvas, row, x + 12, labelRight - 12, rowY, 'left', headerStyle?.background ?? style?.background);
      else canvas.text(line, x + 12, rowY, headingFontSize, 'left', { structured: frame.structured });
      rowY += frame.rowHeights[index]!;
    });
  });
}
