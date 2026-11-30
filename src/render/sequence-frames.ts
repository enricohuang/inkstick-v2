import type { RendererName } from './backend.js';
import { documentFramePaint, documentPaletteStroke } from './document-frame.js';
import type { DrawingSurface } from './canvas.js';
import type { BackgroundPaint, FrameStyle, Hyperlink, PageBorder, SequenceFrameOptions, SequenceHeaderStyle, Style, TextAlignment, TextStyle } from '../model.js';
import { withTextAppearance } from '../text-appearance.js';
import { measureSequenceCaption } from './sequence-caption.js';
import { drawStyledCaption, type StyledCaptionRow } from './styled-caption.js';
import { LINE_HEIGHT, captionRowsHeight, escapeXml, type TextMetrics } from './text.js';

type Box = { x: number; y: number; width: number; height: number };

export interface SequenceFrame extends Box {
  operator: string;
  headerLines: string[];
  labelLines: string[];
  tabWidth: number;
  headerHeight: number;
  style?: Style;
  headerStyle?: SequenceHeaderStyle;
  headerRows?: StyledCaptionRow[];
  labelRows?: StyledCaptionRow[];
  labelTextStyle?: TextStyle;
  guards: {
    y: number; lines: string[]; start: number; end: number; startPage?: number; endPage?: number; index?: number; divider?: boolean;
    captionRows?: StyledCaptionRow[];
    alignment?: TextAlignment; captionWidth?: number; style?: FrameStyle;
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

/** PlantUML Sequence, “Grouping message”. The heading occupies the
 * tab, and the ordered group body determines the frame height.
 * https://plantuml.com/sequence-diagram */
export function measureSequenceBlockFrame(
  operator: string, label: string, secondary: string | undefined,
  x: number, y: number, width: number, text: TextMetrics, options: SequenceFrameOptions,
): SequenceFrame {
  const { style, headerStyle, labelTextStyle } = options;
  const headingFace = headerStyle?.text ? withTextAppearance(style?.text, headerStyle.text) : style?.text;
  const detailFace = labelTextStyle ? withTextAppearance(style?.text, labelTextStyle) : style?.text;
  const headingWidth = operator === 'partition' ? width - 24 : width / 2 - 26;
  const captions = measureSequenceCaption(label, Math.max(40, headingWidth), text, headerFont, headingFace, false);
  const tabWidth = Math.max(40, ...captions.map(row => (row.width ?? text.measure(row.text, headerFont)) + 26));
  const detail = secondary ? measureSequenceCaption(secondary, Math.max(40, width - tabWidth - 40), text, headerFont, detailFace, false) : [];
  const headerHeight = Math.max(38, Math.max(captionRowsHeight(captions), captionRowsHeight(detail)) + 14);
  return {
    operator, x, y, width, height: headerHeight, headerHeight, tabWidth, guards: [],
    headerLines: captions.map(row => row.text), labelLines: detail.map(row => row.text),
    ...(style && { style }),
    ...(headerStyle && { headerStyle }),
    ...(headingFace && { headerRows: captions }),
    ...(detailFace && { labelRows: detail, labelTextStyle: detailFace }),
  };
}

export function measureSequenceGuard(label: string | undefined, width: number, text: TextMetrics, style?: TextStyle) {
  const { alignment: _alignment, ...typography } = style ?? {};
  const face = Object.keys(typography).length ? style : undefined;
  return label ? measureSequenceCaption('[' + label + ']', Math.max(40, width), text, headerFont, face, false) : [];
}

interface FrameCaption {
  lines: readonly string[];
  styled?: readonly StyledCaptionRow[];
  left: number;
  right: number;
  y: number;
  alignment: TextAlignment;
}

function frameHeading(frame: SequenceFrame): FrameCaption {
  const partition = frame.operator === 'partition';
  return { lines: frame.headerLines, styled: frame.headerRows, left: frame.x + (partition ? 12 : 10),
    right: frame.x + (partition ? frame.width - 12 : frame.tabWidth - 8),
    y: frame.y + lineGap, alignment: partition ? 'center' : 'left' };
}

function frameDetail(frame: SequenceFrame): FrameCaption {
  return { lines: frame.labelLines, styled: frame.labelRows, left: frame.x + frame.tabWidth + 16,
    right: frame.x + frame.width - 12, y: frame.y + lineGap, alignment: 'left' };
}

// PlantUML “Newline” aligns the full guard caption. Share its measured
// position with the exclusion in the dashed lifeline.
// https://plantuml.com/newline
function guardCaption(frame: SequenceFrame, guard: SequenceFrame['guards'][number]): FrameCaption {
  const left = frame.x + 12;
  return { lines: guard.lines, styled: guard.captionRows, left, right: left + (guard.captionWidth ?? 0),
    y: guard.y + 8, alignment: guard.alignment ?? 'left' };
}

function captionAnchor({ left, right }: FrameCaption, alignment: TextAlignment): number {
  return alignment === 'left' ? left : alignment === 'right' ? right : (left + right) / 2;
}

/** The measured text and its lifeline exclusions use one positioned
 * caption. CSS Fonts 4 §5 keeps every selected face on the same metrics.
 * https://www.w3.org/TR/2024/WD-css-fonts-4-20240201/#font-matching-algorithm */
export function frameCaptionBoxes(frame: SequenceFrame, text: TextMetrics): Box[] {
  const captions = [frameHeading(frame), frameDetail(frame), ...frame.guards.map(guard => guardCaption(frame, guard))];
  return captions.flatMap(caption => {
    let y = caption.y;
    return caption.lines.map((line, index) => {
      const row = caption.styled?.[index];
      const width = row?.width ?? text.measure(line, headerFont);
      const height = row?.height ?? LINE_HEIGHT;
      const alignment = row?.appearance?.style.alignment ?? caption.alignment;
      const shift = alignment === 'right' ? width : alignment === 'center' ? width / 2 : 0;
      const box = { x: captionAnchor(caption, alignment) - shift - 4, y: y - 2, width: width + 8, height: height + 4 };
      y += height;
      return box;
    });
  });
}

function drawFrameCaption(canvas: DrawingSurface, caption: FrameCaption, background?: BackgroundPaint, halo?: BackgroundPaint | true): void {
  let y = caption.y;
  for (const [index, line] of caption.lines.entries()) {
    const row = caption.styled?.[index];
    if (row?.appearance) drawStyledCaption(canvas, row, caption.left, caption.right, y, caption.alignment, background, { halo });
    else canvas.text(line, captionAnchor(caption, caption.alignment), y, headerFont, caption.alignment, halo ? { halo } : undefined);
    y += row?.height ?? LINE_HEIGHT;
  }
}

function drawStyledSequenceHeader(
  canvas: DrawingSurface, frame: SequenceFrame, key: string, renderer: RendererName,
  authored: SequenceHeaderStyle, inherited?: PageBorder,
): void {
  // PlantUML Sequence, “Color a group message”, gives the tab and body
  // separate backgrounds. An independent tab also starts with a fresh
  // outline and its own neutral default fill.
  // https://plantuml.com/sequence-diagram
  const { inherit, ...override } = authored;
  const shared = inherit === false ? undefined : inherited;
  const paint: FrameStyle = { ...shared, color: shared?.color ?? 'gray', fill: 'solid', ...override };
  const { x, y, width, headerHeight, tabWidth } = frame;
  const fillColor = inherit === false ? 'gray' : paint.color;
  const underlay = paint.background ?? documentFramePaint({ color: fillColor, fill: 'solid' }, false, renderer).fill;
  const resolved = { ...paint, background: underlay };
  if (frame.operator === 'partition') {
    canvas.rectangle(x, y, width, headerHeight, key, false, resolved);
    return;
  }
  const tabBottom = y + headerHeight - 8;
  const points = [
    { x, y }, { x: x + tabWidth + 8, y }, { x: x + tabWidth + 8, y: tabBottom - 10 },
    { x: x + tabWidth, y: tabBottom }, { x, y: tabBottom },
  ];
  const color = paint.width === 0 ? 'transparent' : documentPaletteStroke(paint.color ?? 'gray', renderer);
  canvas.outline(points, key, false, {
    ...resolved, color, ...(paint.width === 0 && { strokeGradient: null }),
  });
}

/** Paint measured bands in event order before the outlines and Lifelines.
 * SVG 2 §13.4 applies a separate fill to each closed region. An authored
 * band fill can clear the body underlay while leaving the frame boundary.
 * https://www.w3.org/TR/SVG2/painting.html#FillProperties */
export function drawSequenceFrameFills(canvas: DrawingSurface, frame: SequenceFrame, index: number): void {
  const { x, y, width, height, style, guards } = frame;
  const divided = guards.length > 0;
  const regions = divided ? guards : [{ start: y, end: y + height, style: undefined, index: undefined }];
  for (const [offset, region] of regions.entries()) {
    const paint = { ...style, ...region.style };
    if (region.end <= region.start || paint.fill === 'none' || (!paint.fill && paint.background === undefined)) continue;
    const slot = region.index ?? offset;
    const marker = divided ? `data-operand-fill="${index}:${slot}"` : `data-frame-fill="${index}"`;
    canvas.group(marker, () => canvas.frameFill(x, region.start, width, region.end - region.start,
      `sequence-frame-${index}:fill:${slot}`, paint));
  }
}

export function drawSequenceFrame(canvas: DrawingSurface, frame: SequenceFrame, index: number, renderer: RendererName): void {
  const { x, y, width, height, headerHeight, tabWidth, style } = frame;
  const tabBottom = y + headerHeight;
  // SVG 2 §§13.4–13.5 treats fill and stroke independently. The tab
  // and separators inherit the scalar outline. The body owns its gradient
  // and seeded fill.
  // https://www.w3.org/TR/SVG2/painting.html#StrokeProperties
  const stroke = style && { color: style.color, width: style.width, roughness: style.roughness, dash: style.dash };
  const headerStroke = stroke && { ...stroke, line: style?.line };
  const key = 'sequence-frame-' + index;
  // UML 2.5.1 §17.6.4.3 places the CombinedFragment descriptor
  // in the upper-left tab of its rectangular boundary.
  canvas.group(`data-sequence-fragment="${escapeXml(frame.operator)}"`, () => {
    if (style) canvas.rectangle(x, y, width, height, key + ':box', false, { ...style, fill: 'none' });
    else canvas.line([{ x, y }, { x: x + width, y }, { x: x + width, y: y + height },
      { x, y: y + height }, { x, y }], key + ':box');
    if (!frame.continued) {
      if (frame.headerStyle) drawStyledSequenceHeader(canvas, frame, key + ':header', renderer, frame.headerStyle, headerStroke);
      else if (frame.operator === 'partition') {
        const paint = headerStroke && { ...headerStroke, color: headerStroke.color ?? 'gray', fill: 'solid' as const };
        canvas.rectangle(x, y, width, headerHeight, key + ':header', false, paint);
      } else if (stroke?.width !== 0) {
        const points = [{ x: x + tabWidth + 10, y }, { x: x + tabWidth, y: tabBottom }, { x, y: tabBottom }];
        canvas.line(points, key + ':tab', false, headerStroke);
      }
    }
    drawFrameCaption(canvas, frameHeading(frame), frame.headerStyle?.background ?? style?.background);
    drawFrameCaption(canvas, frameDetail(frame), style?.background);
    frame.guards.forEach((guard, position) => {
      const { divider, index } = guard;
      if ((divider ?? position !== 0) && stroke?.width !== 0)
        canvas.line([{ x, y: guard.start }, { x: x + width, y: guard.start }], key + ':operand:' + (index ?? position), true, stroke);
      // Guard labels cross dashed lifelines. Select the halo from the
      // authored band, the enclosing frame or the page backing paint.
      const background = guard.style?.background ?? style?.background;
      drawFrameCaption(canvas, guardCaption(frame, guard), background, background ?? true);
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
