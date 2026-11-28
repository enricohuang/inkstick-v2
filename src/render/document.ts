import type { Diagram, DocumentText, TextFormat } from '../model.js';
import { pageInsets, resolvePageStyle } from './page-style.js';
import { layoutPageBorder, type PageBorderLayout } from './page-border.js';
import type { DrawingSurface } from './canvas.js';
import { FONT_SIZE, measureCaptionRows, textMetricsFor, wrapMeasured, type TextMetrics } from './text.js';

interface TextBlock {
  role: 'title' | 'description' | 'header' | 'footer' | 'caption' | 'legend';
  alignment?: DocumentText['alignment'];
  textAlignment?: DocumentText['textAlignment'];
  padding?: number;
  textFormat?: TextFormat;
  rowHeights?: number[];
  structured?: boolean;
  x: number;
  y: number;
  width: number;
  height: number;
  lines: string[];
}

type UnplacedText = Omit<TextBlock, 'y'>;
const supplementSize = 16;
const supplementRow = 26;
const supplementInset = 16;

/** PlantUML “Common commands”, document caption and legend examples.
 * Measure the frame independently of its position and its text alignment.
 * https://plantuml.com/commons */
function measureSupplement(role: 'caption' | 'legend', block: DocumentText | undefined, text: TextMetrics) {
  if (!block) return;
  const metrics = textMetricsFor(text, block.textFormat);
  const rows = measureCaptionRows(block.text, Infinity, metrics, supplementSize);
  const padding = role === 'legend' ? supplementInset : 0;
  const rowHeights = rows.map(row => Math.max(supplementRow, row.height ?? 0));
  const width = Math.ceil(2 * padding + Math.max(0, ...rows.map(row => row.width ?? metrics.measure(row.text, supplementSize))));
  return {
    role, width, padding, rowHeights, lines: rows.map(row => row.text), height: 2 * padding + rowHeights.reduce((total, height) => total + height, 0),
    alignment: block.alignment, textAlignment: block.textAlignment ?? (role === 'legend' ? 'left' : block.alignment),
    ...(block.textFormat && { textFormat: block.textFormat }),
    ...(rows.some(row => row.structured) && { structured: true }),
  };
}

export interface DocumentLayout {
  width: number;
  height: number;
  body: { x: number; y: number; width: number; height: number };
  blocks: TextBlock[];
  pageBorder?: PageBorderLayout;
}

export function documentLayout(diagram: Diagram, layout: Pick<DocumentLayout, 'width' | 'height'>, text: TextMetrics): DocumentLayout {
  const headers: (Pick<DocumentText, 'text' | 'textFormat'> | undefined)[] = [
    { text: diagram.title }, { text: diagram.description }, diagram.header, diagram.footer,
  ];
  const caption = measureSupplement('caption', diagram.caption, text);
  const legend = measureSupplement('legend', diagram.legend, text);
  const outer = caption || legend ? 32 : 0;
  const gap = caption || legend ? 16 : 0;
  const width = Math.ceil(Math.max(layout.width, caption ? caption.width + 2 * outer : 0,
    legend ? legend.width + 2 * outer : 0, ...headers.map(block => {
    if (!block?.text) return 0;
    const metrics = textMetricsFor(text, block.textFormat);
    const structured = metrics.richBlock?.(block.text, 24);
    return structured ? structured.width + 48 : Math.min(480, metrics.measure(block.text, 24) + 48);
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
      const measured = styled?.marked ? styled.lines.reduce((total, row) => total + row.height, 0) : 0;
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
  const measureBox = (block: typeof caption): UnplacedText | undefined => {
    if (!block) return;
    const left = outer, right = width - outer - block.width;
    const x = block.alignment === 'left' ? left : block.alignment === 'right' ? right : (width - block.width) / 2;
    return { ...block, x };
  };
  const topLegend = diagram.legend?.position === 'top';
  const above = [
    margin('header', diagram.header), measure('title', diagram.title, 24), measure('description', diagram.description, FONT_SIZE),
    topLegend ? measureBox(legend) : undefined,
  ].filter(block => block !== undefined);
  const below = [
    topLegend ? undefined : measureBox(legend), measureBox(caption), margin('footer', diagram.footer),
  ].filter(block => block !== undefined);
  const blocks: TextBlock[] = [];
  let y = outer;
  const place = (block: UnplacedText) => {
    blocks.push({ ...block, y });
    y += block.height + gap;
  };
  above.forEach(place);
  const body = { x: (width - layout.width) / 2, y, width: layout.width, height: layout.height };
  y += layout.height;
  if (below.length) {
    y += gap;
    below.forEach(place);
    y -= gap;
  }
  y += outer;
  const pageStyle = resolvePageStyle(diagram);
  const { top, right, bottom, left } = pageInsets(pageStyle.margin ?? 0);
  // The margin counts outside the measured header, body and footer.
  // Translate together so their internal anchors and routes stay aligned.
  const sheetWidth = Math.ceil(width + left + right);
  const sheetHeight = pageStyle.margin === undefined ? y : Math.ceil(y + top + bottom);
  const pageBorder = layoutPageBorder(pageStyle.border, sheetWidth, sheetHeight);
  return {
    width: sheetWidth,
    height: sheetHeight,
    body: { ...body, x: body.x + left, y: body.y + top },
    blocks: blocks.map(block => ({ ...block, x: block.x + left, y: block.y + top })),
    ...(pageBorder && { pageBorder }),
  };
}

export function paintDocument(canvas: DrawingSurface, diagram: Diagram, document: DocumentLayout): void {
  if (document.pageBorder) canvas.pageOutline(document.pageBorder, document.width, document.height);
  for (const block of document.blocks) {
    const framed = block.role === 'legend';
    const supplement = framed || block.role === 'caption';
    const size = supplement ? supplementSize : block.role === 'title' ? 24 : block.role === 'description' ? FONT_SIZE : 14;
    const align = block.role === 'title' ? diagram.titleAlignment : block.textAlignment ?? block.alignment ?? 'center';
    const padding = block.padding ?? 0;
    const x = align === 'left' ? block.x + padding : align === 'right' ? block.x + block.width - padding : block.x + block.width / 2;
    const draw = () => {
      if (framed) canvas.legendFrame(block.x, block.y, block.width, block.height);
      let y = block.y + (supplement ? padding : 8);
      block.lines.forEach((line, index) => {
        canvas.text(line, x, y, size, align, { textFormat: block.textFormat, structured: block.structured });
        y += block.rowHeights?.[index] ?? size + 9;
      });
    };
    if (supplement) canvas.group(`data-document-block="${block.role}"`, draw);
    else draw();
  }
}
