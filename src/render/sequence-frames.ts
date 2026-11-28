import type { DrawingSurface } from './canvas.js';
import { LINE_HEIGHT, escapeXml, wrapMeasured, type TextMetrics } from './text.js';

type Box = { x: number; y: number; width: number; height: number };

export interface SequenceFrame extends Box {
  operator: string;
  headerLines: string[];
  labelLines: string[];
  tabWidth: number;
  headerHeight: number;
  guards: { y: number; lines: string[]; start: number; end: number; startPage?: number; endPage?: number; index?: number; divider?: boolean }[];
  index?: number;
  startPage?: number;
  endPage?: number;
  continued?: boolean;
}

export interface SequenceReference extends Box {
  lines: string[];
  tabWidth: number;
  index?: number;
  page?: number;
}

const headerFont = 15;
const lineGap = 4;

export function measureFrame(
  operator: string, label: string, x: number, y: number, width: number, text: TextMetrics,
): SequenceFrame {
  const headerLines = wrapMeasured(operator, Math.min(220, width - 40), text, headerFont);
  const tabWidth = Math.min(width - 28, Math.max(54, ...headerLines.map(line => text.measure(line, headerFont) + 24)));
  const labelLines = label ? wrapMeasured(label, width - tabWidth - 25, text, headerFont) : [];
  const headerHeight = Math.max(headerLines.length, labelLines.length) * LINE_HEIGHT + 2 * lineGap;
  return { x, y, width, height: headerHeight, operator, headerLines, labelLines, tabWidth, headerHeight, guards: [] };
}

/** Use the same measured caption boxes to interrupt the dashed stems. */
export function frameCaptionBoxes(frame: SequenceFrame, text: TextMetrics): Box[] {
  const lines = (captions: readonly string[], x: number, y: number): Box[] =>
    captions.map((caption, index) => ({
      x: x - 4, y: y + index * LINE_HEIGHT - 2, width: text.measure(caption, headerFont) + 8, height: LINE_HEIGHT + 4,
    }));
  return [
    ...lines(frame.headerLines, frame.x + 10, frame.y + lineGap),
    ...lines(frame.labelLines, frame.x + frame.tabWidth + 16, frame.y + lineGap),
    ...frame.guards.flatMap(guard => lines(guard.lines, frame.x + 12, guard.y + 8)),
  ];
}

export function drawSequenceFrame(canvas: DrawingSurface, frame: SequenceFrame, index: number, main = false): void {
  const { x, y, width, height, headerHeight, tabWidth } = frame;
  const tabBottom = y + headerHeight;
  const key = main ? 'sequence-mainframe' : 'sequence-frame-' + index;
  // UML 2.5.1 §§17.2.4.1 and 17.6.4.3 give the Interaction and
  // CombinedFragment a rectangular boundary with an upper-left tab.
  canvas.group(main ? 'data-sequence-mainframe="true"' : `data-sequence-fragment="${escapeXml(frame.operator)}"`, () => {
    canvas.line([{ x, y }, { x: x + width, y }, { x: x + width, y: y + height },
      { x, y: y + height }, { x, y }], key + ':box');
    if (!frame.continued)
      canvas.line([{ x: x + tabWidth + 10, y }, { x: x + tabWidth, y: tabBottom }, { x, y: tabBottom }], key + ':tab');
    frame.headerLines.forEach((line, position) =>
      canvas.text(line, x + 10, y + lineGap + position * LINE_HEIGHT, headerFont, 'left'));
    frame.labelLines.forEach((line, position) =>
      canvas.text(line, x + tabWidth + 16, y + lineGap + position * LINE_HEIGHT, headerFont, 'left'));
    frame.guards.forEach(({ y: guardY, lines, divider, index }, guard) => {
      if (divider ?? guard !== 0) canvas.line([{ x, y: guardY }, { x: x + width, y: guardY }], key + ':operand:' + (index ?? guard), true);
      lines.forEach((line, position) =>
        canvas.text(line, x + 12, guardY + 8 + position * LINE_HEIGHT, headerFont, 'left'));
    });
  });
}

export function drawSequenceReference(canvas: DrawingSurface, reference: SequenceReference, index: number): void {
  const { x, y, width, height, lines, tabWidth } = reference;
  // The referenced Interaction is represented by a passive ref frame
  // spanning its Lifelines in the view. See UML 2.5.1 §17.7.4.
  canvas.group('data-sequence-reference="true"', () => {
    canvas.tabbedFrame(x, y, width, height, tabWidth, 'sequence-reference-' + index);
    canvas.text('ref', x + 8, y + 1, 12, 'left');
    lines.forEach((line, position) =>
      canvas.text(line, x + width / 2, y + 28 + position * LINE_HEIGHT, headerFont));
  });
}
