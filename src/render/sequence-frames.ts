import type { DrawingSurface } from './canvas.js';
import type { Hyperlink, TextAlignment } from '../model.js';
import { LINE_HEIGHT, captionRowsHeight, escapeXml, measureCaptionRows, wrapMeasured, type TextMetrics } from './text.js';

type Box = { x: number; y: number; width: number; height: number };

export interface SequenceFrame extends Box {
  operator: string;
  headerLines: string[];
  labelLines: string[];
  tabWidth: number;
  headerHeight: number;
  guards: {
    y: number; lines: string[]; start: number; end: number; startPage?: number; endPage?: number; index?: number; divider?: boolean;
    alignment?: TextAlignment; captionWidth?: number;
  }[];
  index?: number;
  startPage?: number;
  endPage?: number;
  continued?: boolean;
}

export interface SequenceReference extends Box {
  lines: string[];
  tabWidth: number;
  link?: Hyperlink;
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

/** PlantUML Sequence, “Grouping message”. The heading occupies the
 * tab, and the ordered group body determines the frame height.
 * https://plantuml.com/sequence-diagram */
export function measureSequenceBlockFrame(
  operator: string, label: string, secondary: string | undefined,
  x: number, y: number, width: number, text: TextMetrics,
): SequenceFrame {
  const headingWidth = operator === 'partition' ? width - 24 : width / 2 - 26;
  const captions = measureCaptionRows(label, Math.max(40, headingWidth), text, headerFont, undefined, false);
  const tabWidth = Math.max(40, ...captions.map(row => (row.width ?? text.measure(row.text, headerFont)) + 26));
  const detail = secondary ? measureCaptionRows(secondary, Math.max(40, width - tabWidth - 40), text, headerFont, undefined, false) : [];
  const headerHeight = Math.max(38, Math.max(captionRowsHeight(captions), captionRowsHeight(detail)) + 14);
  return {
    operator, x, y, width, height: headerHeight, headerHeight, tabWidth, guards: [],
    headerLines: captions.map(row => row.text), labelLines: detail.map(row => row.text),
  };
}

/** PlantUML “Newline” aligns the full guard caption. Derive the text
 * anchor once so the visible rows and the dashed Lifeline exclusions
 * use the same bounds. https://plantuml.com/newline */
function guardCaption(frame: SequenceFrame, guard: SequenceFrame['guards'][number]) {
  const alignment = guard.alignment ?? 'left';
  const left = frame.x + 12, width = guard.captionWidth ?? 0;
  if (alignment === 'right') return { x: left + width, alignment };
  if (alignment === 'center') return { x: left + width / 2, alignment };
  return { x: left, alignment };
}

/** Use the same measured caption boxes to interrupt the dashed stems. */
export function frameCaptionBoxes(frame: SequenceFrame, text: TextMetrics): Box[] {
  const lines = (captions: readonly string[], x: number, y: number, alignment: TextAlignment = 'left'): Box[] =>
    captions.map((caption, index) => {
      const width = text.measure(caption, headerFont);
      const shift = alignment === 'right' ? width : alignment === 'center' ? width / 2 : 0;
      return { x: x - shift - 4, y: y + index * LINE_HEIGHT - 2, width: width + 8, height: LINE_HEIGHT + 4 };
    });
  const heading = frameHeading(frame);
  return [
    ...lines(frame.headerLines, heading.x, frame.y + lineGap, heading.alignment),
    ...lines(frame.labelLines, frame.x + frame.tabWidth + 16, frame.y + lineGap),
    ...frame.guards.flatMap(guard => {
      const caption = guardCaption(frame, guard);
      return lines(guard.lines, caption.x, guard.y + 8, caption.alignment);
    }),
  ];
}

function frameHeading(frame: SequenceFrame): { x: number; alignment: TextAlignment } {
  return frame.operator === 'partition'
    ? { x: frame.x + frame.width / 2, alignment: 'center' }
    : { x: frame.x + 10, alignment: 'left' };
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
    if (!frame.continued) {
      if (frame.operator === 'partition') canvas.rectangle(x, y, width, headerHeight, key + ':header');
      else canvas.line([{ x: x + tabWidth + 10, y }, { x: x + tabWidth, y: tabBottom }, { x, y: tabBottom }], key + ':tab');
    }
    const heading = frameHeading(frame);
    frame.headerLines.forEach((line, position) =>
      canvas.text(line, heading.x, y + lineGap + position * LINE_HEIGHT, headerFont, heading.alignment));
    frame.labelLines.forEach((line, position) =>
      canvas.text(line, x + tabWidth + 16, y + lineGap + position * LINE_HEIGHT, headerFont, 'left'));
    frame.guards.forEach((guard, position) => {
      const { y: guardY, lines, divider, index } = guard;
      if (divider ?? position !== 0) canvas.line([{ x, y: guard.start }, { x: x + width, y: guard.start }], key + ':operand:' + (index ?? position), true);
      const caption = guardCaption(frame, guard);
      lines.forEach((line, row) =>
        canvas.text(line, caption.x, guardY + 8 + row * LINE_HEIGHT, headerFont, caption.alignment));
    });
  });
}

export function drawSequenceReference(canvas: DrawingSurface, reference: SequenceReference, index: number): void {
  const { x, y, width, height, lines, tabWidth, link } = reference;
  // UML 2.5.1 §17.7.4 places the "ref" tab inside the InteractionUse
  // boundary. SVG 2 §16.2 binds that measured frame as one destination.
  // Any explicitly linked caption span retains its independent anchor.
  // https://www.w3.org/TR/SVG2/linking.html#Links
  const key = 'sequence-reference-' + index;
  canvas.group('data-sequence-reference="true"', () => {
    canvas.rectangle(x, y, width, height, key);
    canvas.line([{ x: x + tabWidth + 10, y }, { x: x + tabWidth, y: y + 30 }, { x, y: y + 30 }], key + ':tab');
    canvas.text('ref', x + 10, y + lineGap, headerFont, 'left');
    lines.forEach((line, position) =>
      canvas.text(line, x + width / 2, y + 40 + position * LINE_HEIGHT));
  }, link, reference);
}
