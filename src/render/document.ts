import type { Diagram } from '../model.js';
import type { Canvas } from './canvas.js';
import { FONT_SIZE, wrapMeasured, type TextMetrics } from './text.js';

interface TextBlock {
  role: 'title' | 'description';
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
    layout.width, ...[diagram.title, diagram.description].filter(Boolean)
      .map(value => Math.min(480, text.measure(value, 24) + 48)),
  ));
  const blocks: TextBlock[] = [];
  let y = 0;
  for (const [role, value, size] of [
    ['title', diagram.title, 24], ['description', diagram.description, FONT_SIZE],
  ] as const) {
    if (!value) continue;
    const lines = wrapMeasured(value, Math.max(1, width - 32), text, size);
    const height = lines.length * (size + 9) + 16;
    blocks.push({ role, x: 16, y, width: width - 32, height, lines });
    y += height;
  }
  const body = { x: (width - layout.width) / 2, y, width: layout.width, height: layout.height };
  return { width, height: y + layout.height, body, blocks };
}

export function paintDocument(canvas: Canvas, diagram: Diagram, document: DocumentLayout): void {
  for (const block of document.blocks) {
    const size = block.role === 'title' ? 24 : FONT_SIZE;
    const align = block.role === 'title' ? diagram.titleAlignment : 'center';
    const x = align === 'left' ? block.x : align === 'right' ? block.x + block.width : block.x + block.width / 2;
    block.lines.forEach((line, index) => canvas.text(line, x, block.y + 8 + index * (size + 9), size, align));
  }
}
