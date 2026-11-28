import { jsonDataText, type JsonData } from '../json-data.js';
import type { DrawingSurface } from './canvas.js';
import type { PlacedNode } from './graph.js';
import { escapeXml, LINE_HEIGHT, measureCaptionRows, type TextMetrics } from './text.js';

interface JsonRowMetrics {
  key?: string;
  keyLines: string[];
  keyHeights: number[];
  value: JsonTableMetrics;
  height: number;
  offset: number;
}

export interface JsonTableMetrics {
  width: number;
  height: number;
  keyWidth: number;
  rows: JsonRowMetrics[];
  lines?: string[];
  lineHeights?: number[];
}

const sidePadding = 12;
const rowPadding = 16;

/** PlantUML Object Diagram, “Display JSON Data on Class or Object diagram”.
 * A child table is measured once with the drawing backend's font. Its box
 * sets the parent's row height and stays inside the same routed node.
 * https://plantuml.com/object-diagram */
export function measureJsonData(data: JsonData, text: TextMetrics, minimumWidth: number): JsonTableMetrics {
  const measureLines = (value: string, width: number) => {
    const rows = measureCaptionRows(value, width, text, undefined, undefined, false);
    const heights = rows.map(row => row.height ?? LINE_HEIGHT);
    return {
      lines: rows.map(row => row.text), heights,
      width: Math.max(32, ...rows.map(row => (row.width ?? text.measure(row.text)) + 2 * sidePadding)),
      height: heights.reduce((sum, height) => sum + height, 0),
    };
  };
  const measure = (value: JsonData, minimum = 0): JsonTableMetrics => {
    if (value.type !== 'object' && value.type !== 'array') {
      const cell = measureLines(value.type === 'null' ? 'null' : String(value.value), 280);
      return { width: Math.max(minimum, cell.width), height: cell.height + rowPadding,
        keyWidth: 0, rows: [], lines: cell.lines, lineHeights: cell.heights };
    }
    const entries = value.type === 'object' ? value.entries : value.items.map(value => ({ value, key: undefined }));
    let height = 0, keyWidth = 0, valueWidth = 0;
    const rows = entries.map(({ key, value }) => {
      const label = key === undefined ? undefined : measureLines(key, 220);
      const nested = measure(value);
      const rowHeight = Math.max((label?.height ?? LINE_HEIGHT) + rowPadding, nested.height);
      const row = { key, keyLines: label?.lines ?? [], keyHeights: label?.heights ?? [],
        value: nested, height: rowHeight, offset: height };
      height += rowHeight;
      if (label) keyWidth = Math.max(keyWidth, label.width);
      valueWidth = Math.max(valueWidth, nested.width);
      return row;
    });
    return { width: Math.max(minimum, 32, keyWidth + valueWidth), height, keyWidth, rows };
  };
  return measure(data, minimumWidth);
}

export function drawJsonData(canvas: DrawingSurface, node: PlacedNode, table: JsonTableMetrics): void {
  const { id, jsonData } = node.node;
  const top = node.y + node.headerHeight;
  const line = (path: string, x: number, y: number, endX: number, endY: number) =>
    canvas.line([{ x, y }, { x: endX, y: endY }], `${id}:json:${path}`);
  const rows = (lines: string[], heights: number[], x: number, y: number, height: number) => {
    let top = y + (height - heights.reduce((sum, row) => sum + row, 0)) / 2;
    for (const [index, value] of lines.entries()) {
      canvas.text(value, x + sidePadding, top, undefined, 'left');
      top += heights[index]!;
    }
  };
  const paint = (value: JsonTableMetrics, path: string, x: number, y: number, width: number, height: number) => {
    canvas.group(`data-json-path="${path}"`, () => {
      if (value.lines) {
        rows(value.lines, value.lineHeights!, x, y, height);
        return;
      }
      for (const [index, row] of value.rows.entries()) {
        const next = `${path}/${index}`, rowTop = y + row.offset;
        const rowHeight = row.height + (index === value.rows.length - 1 ? height - value.height : 0);
        if (index) line(`${next}:row`, x, rowTop, x + width, rowTop);
        if (value.keyWidth) {
          line(`${next}:key`, x + value.keyWidth, rowTop, x + value.keyWidth, rowTop + rowHeight);
          rows(row.keyLines, row.keyHeights, x, rowTop, rowHeight);
        }
        paint(row.value, next, x + value.keyWidth, rowTop, width - value.keyWidth, rowHeight);
      }
    });
  };
  canvas.group(`data-object-notation="json" role="group" aria-label="${escapeXml(jsonDataText(jsonData!))}"`, () => {
    if (table.height) line('heading', node.x, top, node.x + node.width, top);
    paint(table, 'root', node.x, top, node.width, table.height);
  });
}
