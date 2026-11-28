import type { Diagram, DocumentText } from '../model.js';
import type { DrawingSurface } from './canvas.js';
import { FONT_SIZE, wrapMeasured, type TextMetrics } from './text.js';

interface TextBlock {
  role: 'title' | 'description' | 'header' | 'footer';
  alignment?: DocumentText['alignment'];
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
  const width = Math.ceil(Math.max(
    layout.width, ...[diagram.title, diagram.description, diagram.header?.text, diagram.footer?.text]
      .filter((value): value is string => Boolean(value))
      .map(value => Math.min(480, text.measure(value, 24) + 48)),
  ));
  const blocks: TextBlock[] = [];
  let y = 0;
  const add = (role: TextBlock['role'], value: string, size: number, alignment?: TextBlock['alignment']) => {
    if (!value) return;
    const lines = wrapMeasured(value, Math.max(1, width - 32), text, size);
    const height = lines.length * (size + 9) + 16;
    blocks.push({ role, x: 16, y, width: width - 32, height, lines, ...(alignment && { alignment }) });
    y += height;
  };
  const margin = (role: 'header' | 'footer', block: DocumentText | undefined) => {
    if (block) add(role, block.text, 14, block.textAlignment ?? block.alignment);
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
    block.lines.forEach((line, index) => canvas.text(line, x, block.y + 8 + index * (size + 9), size, align));
  }
}
