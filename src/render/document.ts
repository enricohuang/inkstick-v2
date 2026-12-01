import { parseRichText } from '../rich-text.js';
import { diagramUsesEmoji } from '../display-text.js';
import { emojiAttributionText } from '../emoji-license.js';
import type { Diagram, DocumentText, FrameStyle, Insets, TextFormat } from '../model.js';
import type { RichStyle } from '../rich-text.js';
import { boxInsets, orderedDiagramRules, resolvePageStyle } from './page-style.js';
import { layoutPageBorder, type PageBorderLayout } from './page-border.js';
import { drawMainframe, mainframePaintExtent, measureMainframe, styleMainframe, type MainframeLayout } from './mainframe.js';
import { hasDocumentFrame } from './document-frame.js';
import { boxCorners } from './corners.js';
import { shadowDistance } from './compact-shadow.js';
import { resolveDocumentText } from './document-style.js';
import type { RenderingBackend } from './backend.js';
import type { DrawingSurface, ScopedLinkPaint, TextPaint } from './canvas.js';
import { scopedLinkPaint } from './styled-caption.js';
import { styledCaption, wrapStyledCaption } from './rich-layout.js';
import { FONT_SIZE, measureCaptionRows, textMetricsFor, wrapMeasured, type TextMetrics } from './text.js';

export interface TextBlock {
  role: 'title' | 'description' | 'header' | 'footer' | 'caption' | 'legend' | 'notice';
  index?: number;
  alignment?: DocumentText['alignment'];
  textAlignment?: DocumentText['textAlignment'];
  padding?: number;
  paddingInsets?: Insets;
  marginInsets?: Insets;
  fontSize?: number;
  framed?: boolean;
  frameStyle?: FrameStyle;
  typography?: RichStyle;
  textPaint?: TextPaint;
  linkPaint?: ScopedLinkPaint;
  legacyTextColor?: string;
  textFormat?: TextFormat;
  rowHeights?: number[];
  structured?: boolean;
  wrapWidth?: number;
  x: number;
  y: number;
  width: number;
  height: number;
  lines: string[];
}

export type DocumentBlockKind = TextBlock['role'];

/** The renderer's measured metrics, including the public kind and size
 * names used by callers that compose documents without painting them. */
export interface DocumentBlock extends TextBlock {
  kind: DocumentBlockKind;
  size: number;
  lineHeight: number;
  padding: number;
  framed: boolean;
}

type UnplacedText = Omit<TextBlock, 'y'>;
type MeasuredText = Omit<UnplacedText, 'x'>;
const documentTitleSize = 28;

/** PlantUML “Common commands”, document caption and legend examples.
 * Measure the frame independently of its position and its text alignment.
 * https://plantuml.com/commons
 * CSS Box Model Level 3 §2.1 distinguishes padding inside the stroke
 * and margin outside it. Glyph anchors use the padded content width.
 * https://www.w3.org/TR/css-box-3/#box-edges */
function measureDocumentBox(role: TextBlock['role'], block: DocumentText | undefined, text: TextMetrics): MeasuredText | undefined {
  if (!block) return;
  const metrics = textMetricsFor(text, block.textFormat);
  const { text: style, padding: authoredPadding, margin: authoredMargin, ...legacyFrame } = block.style ?? {};
  const ordinarySize = role === 'title' ? documentTitleSize : role === 'header' || role === 'footer' || role === 'notice' ? 14 : 16;
  const fontSize = metrics.terminal && (style || role === 'notice') ? 16 : style?.size ?? ordinarySize;
  const minimumRow = Math.max(26, Math.ceil(fontSize * 1.45));
  const typography: RichStyle | undefined = (style || legacyFrame.color) && !metrics.terminal ? {
    font: style?.font, bold: style?.bold, italic: style?.italic, weight: style?.weight,
    ...(style?.tabSize !== undefined && { tabSize: style.tabSize }),
    ...(style?.monospacedFont !== undefined && { monospacedFont: style.monospacedFont }),
  } : undefined;
  const structured = typography && metrics.richBlock?.(block.text, fontSize, typography, style?.wrapWidth);
  // Preserve the selected family when preparing Creole rows for replay.
  // Generic measurement serializes the default fixed-width span eagerly.
  const wrapped = typography && !structured && (style?.wrapWidth !== undefined || style?.monospacedFont !== undefined)
    ? wrapStyledCaption(block.text, style.wrapWidth ?? 0, metrics, fontSize, typography) : undefined;
  const rows = structured ? [{ text: block.text, width: structured.width,
    height: structured.lines.reduce((height, row) => height + row.height, 0), structured: true }]
    : typography ? (wrapped ?? wrapMeasured(block.text, Infinity, metrics, fontSize)).map(text => {
      const layout = styledCaption(text, metrics, fontSize, typography);
      return { text, width: layout.width, height: layout.lines.reduce((height, row) => height + row.height, 0), structured: false };
    }) : measureCaptionRows(block.text, Infinity, metrics, fontSize);
  const framed = role === 'legend' || hasDocumentFrame(block.frameStyle) || hasDocumentFrame(legacyFrame);
  const frameStyle = { ...legacyFrame, ...block.frameStyle };
  const linkPaint = scopedLinkPaint(style, frameStyle.background);
  const padding = framed ? 16 : 0;
  const frameInsets = boxInsets(authoredPadding ?? padding);
  const textPadding = metrics.terminal ? undefined : style?.padding;
  const textInsets = boxInsets(textPadding);
  const inner = {
    top: frameInsets.top + textInsets.top, right: frameInsets.right + textInsets.right,
    bottom: frameInsets.bottom + textInsets.bottom, left: frameInsets.left + textInsets.left,
  };
  const rowHeights = rows.map(row => Math.max(minimumRow, row.height ?? 0));
  // A width-only annotation keeps the tallest baseline interval for its
  // continuation rows. Authored typography gives each row its own metrics.
  if (wrapped && !Object.entries(style ?? {}).some(([key, value]) => key !== 'wrapWidth' && value !== undefined)) {
    rowHeights.fill(Math.max(minimumRow, ...rowHeights));
  }
  const textWidth = Math.max(0, ...rows.map(row => row.width ?? metrics.measure(row.text, fontSize)));
  const textHeight = rowHeights.reduce((total, height) => total + height, 0);
  // The measured outline supplies clearance for the cut or rounded
  // corner before the caption anchor and its frame paint are positioned.
  const corners = framed && !metrics.terminal
    ? boxCorners({ width: textWidth + inner.left + inner.right, height: textHeight + inner.top + inner.bottom }, frameStyle)
    : undefined;
  const clearance = corners ? corners.cut || corners.radius : 0;
  const content = {
    top: inner.top + clearance, right: inner.right + clearance,
    bottom: inner.bottom + clearance, left: inner.left + clearance,
  };
  const width = Math.ceil(content.left + content.right + textWidth);
  return {
    role, width, padding: padding + clearance, fontSize, framed, rowHeights, lines: rows.map(row => row.text),
    height: content.top + content.bottom + textHeight,
    alignment: block.alignment, textAlignment: block.textAlignment ?? style?.alignment ?? (role === 'legend' ? 'left' : block.alignment),
    ...(Object.keys(frameStyle).length && { frameStyle }),
    ...((authoredPadding !== undefined || textPadding !== undefined) && { paddingInsets: content }),
    ...(authoredMargin !== undefined && { marginInsets: boxInsets(authoredMargin) }),
    ...(typography && { typography }),
    ...(linkPaint && { linkPaint }),
    ...(style?.color !== undefined && { textPaint: {
      color: style.color, contrastBackground: style.contrastBackground, background: frameStyle.background,
    } }),
    ...(legacyFrame.color && { legacyTextColor: legacyFrame.color }),
    ...(block.textFormat && { textFormat: block.textFormat }),
    ...(rows.some(row => row.structured) && { structured: true }),
    ...(structured && style?.wrapWidth !== undefined && { wrapWidth: style.wrapWidth }),
  };
}

export interface DocumentLayout {
  width: number;
  height: number;
  body: { x: number; y: number; width: number; height: number };
  blocks: DocumentBlock[];
  pageBorder?: PageBorderLayout;
  mainframe?: MainframeLayout;
}

/** Compose page annotations around a measured body. The body's geometry
 * stays local to its family and the supplied backend measures the outer
 * captions with the same faces it uses to paint them. */
export function layoutDocument(diagram: Diagram, bodyWidth: number, bodyHeight: number, backend: RenderingBackend): DocumentLayout {
  return documentLayout(diagram, { width: bodyWidth, height: bodyHeight }, backend.text);
}

export function documentLayout(diagram: Diagram, layout: Pick<DocumentLayout, 'width' | 'height'>, text: TextMetrics): DocumentLayout {
  // Sequence owns its frame because page slicing needs the frame and
  // Lifelines in one coordinate space. Other bodies stay family-local.
  const rules = orderedDiagramRules(diagram);
  const styledFrame = diagram.type !== 'sequence' ? styleMainframe(diagram.mainframe, rules) : undefined;
  const frame = styledFrame ? measureMainframe(styledFrame, layout, text) : undefined;
  const bodyWidth = frame ? frame.width + 32 : layout.width;
  const bodyHeight = frame ? frame.height + 32 : layout.height;
  // A metadata-only sheet derives its entire footprint from the text
  // boxes. The empty body does not contribute an arbitrary minimum.
  const textOnly = bodyWidth === 0 && bodyHeight === 0;
  const title = diagram.title ? resolveDocumentText(rules, 'title', {
    text: diagram.title, alignment: diagram.titleAlignment, style: diagram.titleStyle, frameStyle: diagram.titleFrameStyle,
  }) : undefined;
  const header = resolveDocumentText(rules, 'header', diagram.header);
  const footer = resolveDocumentText(rules, 'footer', diagram.footer);
  // The single-row margin path already positions a whole caption.
  // Multiple rows with an explicit alignment share a measured box.
  const intoBox = (role: 'header' | 'title' | 'footer', field: DocumentText | undefined) =>
    textOnly || (field?.textAlignment && /[\r\n]/.test(field.text))
      || field?.style?.text || field?.style?.color || field?.style?.padding !== undefined || field?.style?.margin !== undefined
      || hasDocumentFrame(field?.style) || hasDocumentFrame(field?.frameStyle)
      ? measureDocumentBox(role, field, text) : undefined;
  const headerBox = intoBox('header', header);
  // A title containing a measured link uses the caption box whether the
  // link takes the default ink or an explicit style supplies its paint.
  // PlantUML “Common commands”, Title, and “Using Hyperlinks”.
  // https://plantuml.com/commons
  // https://plantuml.com/link
  const linkedTitle = title && diagram.textFormat === 'creole' && !text.terminal &&
    parseRichText(title.text).runs.some(({ style }) => style.href !== undefined || style.tooltip !== undefined);
  const titleBox = linkedTitle ? measureDocumentBox('title', title, text) : intoBox('title', title);
  const footerBox = intoBox('footer', footer);
  // Artwork credit sits after any authored footer and participates in
  // the same measured viewport and link rendering as other document text.
  const emojiCredit = diagramUsesEmoji(diagram) ? measureDocumentBox('footer', {
    text: emojiAttributionText, textFormat: 'creole', alignment: 'center', style: { text: { size: 10, font: 'mono' } },
  }, text) : undefined;
  const caption = measureDocumentBox('caption', resolveDocumentText(rules, 'caption', diagram.caption), text);
  const legend = measureDocumentBox('legend', resolveDocumentText(rules, 'legend', diagram.legend), text);
  // An index can select a notice's presentation. It is independent of
  // graph identities and stays stable across the selected Sequence views.
  const notices = (diagram.notices ?? []).map((notice, index) => ({
    ...measureDocumentBox('notice', resolveDocumentText(rules, 'notice', notice, `notice-${index}`), text)!, index,
  }));
  const measured = [headerBox, titleBox, footerBox, caption, legend, emojiCredit, ...notices].filter(block => block !== undefined);
  const outer = measured.length ? 32 : 0;
  const gap = measured.length ? 16 : 0;
  // Plain and boxed titles use the same font size. Measure the plain
  // title's width with that size before selecting its wrapped rows.
  const headers: { block?: Pick<DocumentText, 'text' | 'textFormat'>; size: number }[] = [
    { block: titleBox ? undefined : title, size: documentTitleSize },
    { block: { text: diagram.description }, size: 24 },
    { block: headerBox ? undefined : header, size: 24 },
    { block: footerBox ? undefined : footer, size: 24 },
  ];
  const width = Math.ceil(Math.max(bodyWidth, ...measured.map(block =>
    block.width + 2 * outer + (block.marginInsets?.left ?? 0) + (block.marginInsets?.right ?? 0)), ...headers.map(({ block, size }) => {
    if (!block?.text) return 0;
    const metrics = textMetricsFor(text, block.textFormat);
    const structured = metrics.richBlock?.(block.text, size);
    return structured ? structured.width + 48 : Math.min(480, metrics.measure(block.text, size) + 48);
  })));

  const measure = (role: TextBlock['role'], value: string, size: number, alignment?: TextBlock['alignment'],
    textFormat?: TextFormat): UnplacedText | undefined => {
    if (!value) return;
    const metrics = textMetricsFor(text, textFormat);
    const structured = metrics.richBlock?.(value, size);
    const lines = structured ? [value] : wrapMeasured(value, Math.max(1, width - 32), metrics, size);
    const minimum = size + 9;
    const rows = lines.map(line => {
      const styled = structured ?? metrics.richLine?.(line, size);
      const measured = styled?.marked && !styled.widthOnly ? styled.lines.reduce((total, row) => total + row.height, 0) : 0;
      return Math.max(minimum, measured);
    });
    const height = rows.reduce((sum, row) => sum + row, 16);
    return {
      role, x: 16, width: width - 32, height, lines,
      ...(alignment && { alignment }), ...(textFormat && { textFormat }),
      ...(rows.some(row => row > minimum) && { rowHeights: rows }),
      ...(structured && { structured: true }),
    };
  };
  const margin = (role: 'header' | 'footer', block: DocumentText | undefined) =>
    block && measure(role, block.text, 14, block.textAlignment ?? block.alignment, block.textFormat);
  const positionBox = (block: MeasuredText | undefined): UnplacedText | undefined => {
    if (!block) return;
    const margin = block.marginInsets ?? boxInsets();
    const left = outer + margin.left, right = width - outer - block.width - margin.right;
    const x = block.alignment === 'left' ? left : block.alignment === 'right' ? right : (left + right) / 2;
    return { ...block, x };
  };
  const topLegend = diagram.legend?.position === 'top';
  const above = [
    headerBox ? positionBox(headerBox) : margin('header', header),
    titleBox ? positionBox(titleBox) : measure('title', diagram.title, documentTitleSize),
    measure('description', diagram.description, FONT_SIZE),
    ...notices.map(positionBox),
    topLegend ? positionBox(legend) : undefined,
  ].filter(block => block !== undefined);
  const below = [
    topLegend ? undefined : positionBox(legend), positionBox(caption),
    footerBox ? positionBox(footerBox) : margin('footer', footer),
    positionBox(emojiCredit),
  ].filter(block => block !== undefined);
  const blocks: TextBlock[] = [];
  let y = outer;
  const place = (block: UnplacedText) => {
    const top = block.marginInsets?.top ?? 0;
    blocks.push({ ...block, y: y + top });
    y += top + block.height + (block.marginInsets?.bottom ?? 0) + gap;
  };
  above.forEach(place);
  const body = { x: (width - layout.width) / 2, y: y + (frame ? frame.headerHeight + 32 : 0), width: layout.width, height: layout.height };
  const mainframe = frame ? { ...frame, x: (width - bodyWidth) / 2 + 16, y: y + 16 } : undefined;
  y += bodyHeight;
  if (below.length) {
    y += gap;
    below.forEach(place);
    y -= gap;
  }
  y += outer;
  const pageStyle = resolvePageStyle(diagram);
  const { top, right, bottom, left } = boxInsets(pageStyle.margin);
  // The margin counts outside the measured header, body and footer.
  // Translate together so their internal anchors and routes stay aligned.
  const placedMainframe = mainframe && { ...mainframe, x: mainframe.x + left, y: mainframe.y + top };
  const size = { width: Math.ceil(width + left + right), height: Math.ceil(y + top + bottom) };
  const { width: sheetWidth, height: sheetHeight } = placedMainframe ? mainframePaintExtent(placedMainframe, size) : size;
  const shadowBounds = blocks.reduce((bounds, block) => {
    const distance = block.framed && !text.terminal ? shadowDistance(block.frameStyle, block) : 0;
    if (distance <= 0) return bounds;
    const margin = (block.frameStyle?.width ?? 2) / 2 + 2;
    return {
      width: Math.max(bounds.width, Math.ceil(block.x + left + block.width + distance + margin)),
      height: Math.max(bounds.height, Math.ceil(block.y + top + block.height + distance + margin)),
    };
  }, { width: sheetWidth, height: sheetHeight });
  const pageBorder = layoutPageBorder(pageStyle.border, shadowBounds.width, shadowBounds.height);
  return {
    width: sheetWidth,
    height: sheetHeight,
    body: { ...body, x: body.x + left, y: body.y + top },
    blocks: blocks.map(block => {
      const size = block.fontSize ?? (block.role === 'title' ? documentTitleSize : block.role === 'description' ? FONT_SIZE : 14);
      const lineHeight = block.rowHeights?.length ? Math.max(...block.rowHeights) : size + 9;
      return { ...block, kind: block.role, size, lineHeight, padding: block.padding ?? 0, framed: block.framed ?? false,
        x: block.x + left, y: block.y + top };
    }),
    ...(pageBorder && { pageBorder }),
    ...(placedMainframe && { mainframe: placedMainframe }),
  };
}

export function paintDocument(canvas: DrawingSurface, diagram: Diagram, document: DocumentLayout): void {
  if (document.pageBorder) canvas.pageOutline(document.pageBorder, document.width, document.height);
  if (document.mainframe) drawMainframe(canvas, document.mainframe, diagram.type);
  for (const block of document.blocks) {
    const size = block.size;
    const align = block.textAlignment ?? (block.role === 'title' ? diagram.titleAlignment : block.alignment ?? 'center');
    const padding = block.paddingInsets ?? boxInsets(block.padding);
    const left = block.x + padding.left, right = block.x + block.width - padding.right;
    const x = align === 'left' ? left : align === 'right' ? right : (left + right) / 2;
    const linkSurface = block.frameStyle?.fill === 'none' ? undefined : block.frameStyle?.background;
    const draw = () => canvas.withLinkSurface(linkSurface, () => {
      if (block.framed) canvas.documentFrame(block.x, block.y, block.width, block.height, block.role, block.frameStyle);
      let y = block.y + (block.fontSize !== undefined ? padding.top : 8);
      block.lines.forEach((line, index) => {
        canvas.text(line, x, y, size, align, {
          textFormat: block.textFormat, structured: block.structured, typography: block.typography,
          textPaint: block.textPaint, linkPaint: { ...block.linkPaint, styledDocumentCaption: block.typography !== undefined }, legacyTextColor: block.legacyTextColor, wrapWidth: block.wrapWidth,
        });
        y += block.rowHeights?.[index] ?? size + 9;
      });
    });
    const index = block.index === undefined ? '' : ` data-document-notice="${block.index}"`;
    if (block.framed || block.fontSize !== undefined) canvas.group(`data-document-block="${block.role}"${index}`, draw);
    else draw();
  }
}
