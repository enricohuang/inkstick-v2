import type { Mainframe } from '../model.js';
import type { DrawingSurface } from './canvas.js';
import { measureCaptionRows, type TextMetrics } from './text.js';

interface FrameHeading {
  tabWidth: number;
  headerHeight: number;
  lines: string[];
  rowHeights: number[];
  structured?: boolean;
}

interface FrameMeasure extends FrameHeading { width: number; height: number; }

export interface MainframeLayout extends FrameMeasure { x: number; y: number; }
const headingFontSize = 15;

/** PlantUML “Mainframe” and its family examples describe an optional
 * boundary around the drawing. The tab reserves measured room above
 * the family body; its label never becomes a semantic family element.
 * https://plantuml.com/commons */
export function measureMainframe(
  mainframe: Mainframe, body: { width: number; height: number }, text: TextMetrics,
): FrameMeasure {
  const heading = measureMainframeHeading(mainframe.label, Math.max(400, body.width), text);
  return {
    ...heading,
    width: Math.ceil(Math.max(160, body.width + 64, heading.tabWidth + 64)) - 32,
    height: Math.ceil(body.height + heading.headerHeight + 32),
  };
}

export function measureMainframeHeading(label: string, span: number, text: TextMetrics): FrameHeading {
  const rows = measureCaptionRows(label, span, text, headingFontSize);
  const tabWidth = Math.max(54, ...rows.map(row => (row.width ?? text.measure(row.text, headingFontSize)) + 28));
  const rowHeights = rows.map(row => Math.max(26, row.height ?? 0));
  const headerHeight = Math.max(34, rowHeights.reduce((height, row) => height + row, 12));
  return {
    tabWidth, headerHeight, lines: rows.map(row => row.text), rowHeights,
    ...(rows.some(row => row.structured) && { structured: true }),
  };
}

export function drawMainframe(canvas: DrawingSurface, frame: MainframeLayout, family: string): void {
  const { x, y, width, height, tabWidth, headerHeight } = frame;
  const right = x + width, bottom = y + height, labelRight = x + tabWidth, labelBottom = y + headerHeight;
  canvas.group(`data-mainframe="${family}"`, () => {
    canvas.line([{ x, y }, { x: right, y }, { x: right, y: bottom }, { x, y: bottom }, { x, y }], 'document:mainframe:box');
    canvas.outline([
      { x, y }, { x: labelRight, y }, { x: labelRight, y: labelBottom - 10 },
      { x: labelRight - 10, y: labelBottom }, { x, y: labelBottom },
    ], 'document:mainframe:tab');
    let rowY = y + 5;
    frame.lines.forEach((line, index) => {
      canvas.text(line, x + 12, rowY, headingFontSize, 'left', { structured: frame.structured });
      rowY += frame.rowHeights[index]!;
    });
  });
}
