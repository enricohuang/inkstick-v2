import type { Diagram, DocumentText, TextFormat } from '../model.js';
import { pageInsets, resolvePageStyle } from './page-style.js';
import { layoutPageBorder, type PageBorderLayout } from './page-border.js';
import type { DrawingSurface } from './canvas.js';
import { FONT_SIZE, textMetricsFor, wrapMeasured, type TextMetrics } from './text.js';

interface TextBlock {
  role: 'title' | 'description' | 'header' | 'footer';
  alignment?: DocumentText['alignment'];
  textFormat?: TextFormat;
  rowHeights?: number[];
  structured?: boolean;
  x: number;
  y: number;
  width: number;
  height: number;
  lines: string[];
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
  const width = Math.ceil(Math.max(layout.width, ...headers.map(block => {
    if (!block?.text) return 0;
    const metrics = textMetricsFor(text, block.textFormat);
    const structured = metrics.richBlock?.(block.text, 24);
    return structured ? structured.width + 48 : Math.min(480, metrics.measure(block.text, 24) + 48);
  })));

  const blocks: TextBlock[] = [];
  let y = 0;
  const add = (role: TextBlock['role'], value: string, size: number, alignment?: TextBlock['alignment'], textFormat?: TextFormat) => {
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
    blocks.push({
      role, x: 16, y, width: width - 32, height, lines,
      ...(alignment && { alignment }), ...(textFormat && { textFormat }),
      ...(rows.some(row => row > minimum) && { rowHeights: rows }),
      ...(structured && { structured: true }),
    });
    y += height;
  };
  const margin = (role: 'header' | 'footer', block: DocumentText | undefined) => {
    if (block) add(role, block.text, 14, block.textAlignment ?? block.alignment, block.textFormat);
  };
  margin('header', diagram.header);
  add('title', diagram.title, 24);
  add('description', diagram.description, FONT_SIZE);
  const body = { x: (width - layout.width) / 2, y, width: layout.width, height: layout.height };
  y += layout.height;
  margin('footer', diagram.footer);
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
    const size = block.role === 'title' ? 24 : block.role === 'description' ? FONT_SIZE : 14;
    const align = block.role === 'title' ? diagram.titleAlignment : block.alignment ?? 'center';
    const x = align === 'left' ? block.x : align === 'right' ? block.x + block.width : block.x + block.width / 2;
    let y = block.y + 8;
    block.lines.forEach((line, index) => {
      canvas.text(line, x, y, size, align, { textFormat: block.textFormat, structured: block.structured });
      y += block.rowHeights?.[index] ?? size + 9;
    });
  }
}
