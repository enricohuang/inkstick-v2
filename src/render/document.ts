import type { Diagram, DocumentText, TextFormat } from '../model.js';
import type { DrawingSurface } from './canvas.js';
import { FONT_SIZE, textMetricsFor, wrapMeasured, type TextMetrics } from './text.js';

interface TextBlock {
  role: 'title' | 'description' | 'header' | 'footer';
  alignment?: DocumentText['alignment'];
  textFormat?: TextFormat;
  rowHeights?: number[];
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
}

export function documentLayout(diagram: Diagram, layout: Pick<DocumentLayout, 'width' | 'height'>, text: TextMetrics): DocumentLayout {
  const headers: (Pick<DocumentText, 'text' | 'textFormat'> | undefined)[] = [
    { text: diagram.title }, { text: diagram.description }, diagram.header, diagram.footer,
  ];
  const width = Math.ceil(Math.max(layout.width, ...headers.map(block =>
    block?.text ? Math.min(480, textMetricsFor(text, block.textFormat).measure(block.text, 24) + 48) : 0)));

  const blocks: TextBlock[] = [];
  let y = 0;
  const add = (role: TextBlock['role'], value: string, size: number, alignment?: TextBlock['alignment'], textFormat?: TextFormat) => {
    if (!value) return;
    const metrics = textMetricsFor(text, textFormat);
    const lines = wrapMeasured(value, Math.max(1, width - 32), metrics, size);
    const minimum = size + 9;
    const rows = lines.map(line => {
      const styled = metrics.richLine?.(line, size);
      return styled?.marked ? Math.max(minimum, ...styled.lines.map(row => row.height)) : minimum;
    });
    const height = rows.reduce((sum, row) => sum + row, 16);
    blocks.push({
      role, x: 16, y, width: width - 32, height, lines,
      ...(alignment && { alignment }), ...(textFormat && { textFormat }),
      ...(rows.some(row => row > minimum) && { rowHeights: rows }),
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
  return { width, height: y, body, blocks };
}

export function paintDocument(canvas: DrawingSurface, diagram: Diagram, document: DocumentLayout): void {
  for (const block of document.blocks) {
    const size = block.role === 'title' ? 24 : block.role === 'description' ? FONT_SIZE : 14;
    const align = block.role === 'title' ? diagram.titleAlignment : block.alignment ?? 'center';
    const x = align === 'left' ? block.x : align === 'right' ? block.x + block.width : block.x + block.width / 2;
    let y = block.y + 8;
    block.lines.forEach((line, index) => {
      canvas.text(line, x, y, size, align, { textFormat: block.textFormat });
      y += block.rowHeights?.[index] ?? size + 9;
    });
  }
}
