import type { MapEntry, TextStyle } from '../model.js';
import type { DrawingSurface } from './canvas.js';
import type { PlacedNode } from './graph.js';
import { drawStyledCaption, measureStyledCaption, type StyledCaptionRow } from './styled-caption.js';
import { captionRowsHeight, escapeXml, LINE_HEIGHT, measureCaptionRows, wrapMeasured, type TextMetrics } from './text.js';

interface MapRowMetrics {
  key: string;
  keyLines: string[];
  valueLines?: string[];
  keyRows: StyledCaptionRow[];
  valueRows?: StyledCaptionRow[];
  height: number;
  offset: number;
}

export interface MapTableMetrics {
  keyWidth: number;
  valueWidth: number;
  rows: MapRowMetrics[];
  width: number;
  height: number;
}

const cellInset = 14;
const rowPadding = 16;

/** PlantUML Object “Map table or associative array” draws a key
 * across the whole table when the value is omitted. An explicit empty
 * value keeps both columns. Layout and paint use the same cell metrics.
 * UML 2.5.1 §9.8 defines the underlying InstanceSpecification.
 * https://plantuml.com/object-diagram#map-table-or-associative-array
 * https://www.omg.org/spec/UML/2.5.1/PDF */
export function measureMapTable(entries: readonly MapEntry[], text: TextMetrics, headerWidth: number,
  typography?: TextStyle): MapTableMetrics {
  // A key-only row can carry authored padding. A trailing space
  // contributes to its displayed width even when its last line wraps.
  const cellText: TextMetrics = text.authoredLines ? text : { ...text,
    authoredLines: (value, width, size) => wrapMeasured(value, width, text, size, false),
  };
  const measure = (value: string, width: number): StyledCaptionRow[] => typography
    ? measureStyledCaption(value, width, text, typography, {})
    : measureCaptionRows(value, width, cellText);
  const cellWidth = (rows: readonly StyledCaptionRow[]) =>
    Math.max(48, ...rows.map(row => (row.width ?? text.measure(row.text)) + 2 * cellInset));
  let keyWidth = 48;
  let valueWidth = 48;
  let width = Math.max(160, headerWidth);
  let offset = 0;
  const rows = entries.map(({ key, value }): MapRowMetrics => {
    const keyRows = measure(key, value === undefined ? 480 : 220);
    const valueRows = value === undefined ? undefined : measure(value, 280);
    const height = Math.max(LINE_HEIGHT, captionRowsHeight(keyRows), captionRowsHeight(valueRows ?? [])) + rowPadding;
    const row = {
      key, keyRows, keyLines: keyRows.map(line => line.text), height, offset,
      ...(valueRows && { valueRows, valueLines: valueRows.map(line => line.text) }),
    };
    offset += height;
    if (valueRows) {
      keyWidth = Math.max(keyWidth, cellWidth(keyRows));
      valueWidth = Math.max(valueWidth, cellWidth(valueRows));
    } else width = Math.max(width, cellWidth(keyRows));
    return row;
  });
  width = Math.max(width, keyWidth + valueWidth);
  return { keyWidth, valueWidth: width - keyWidth, rows, width, height: offset };
}

export function drawMapTable(canvas: DrawingSurface, node: PlacedNode, table: MapTableMetrics): void {
  const id = node.node.id;
  const background = node.node.style?.background;
  canvas.group('data-object-notation="map"', () => {
    for (const [index, row] of table.rows.entries()) {
      const y = node.y + node.headerHeight + row.offset;
      const x = node.x;
      const end = x + node.width;
      const divider = x + table.keyWidth;
      const key = `${id}:map:${index}`;
      const draw = (lines: readonly StyledCaptionRow[], left: number, right: number, align: 'left' | 'center') => {
        let top = y + (row.height - captionRowsHeight(lines)) / 2;
        for (const line of lines) {
          if (line.appearance) drawStyledCaption(canvas, line, left, right, top, align, background);
          else canvas.text(line.text, align === 'left' ? left : (left + right) / 2, top, undefined, align, { structured: line.structured });
          top += line.height ?? LINE_HEIGHT;
        }
      };
      canvas.group(`data-map-row="${index}" data-map-key="${escapeXml(row.key)}"`, () => {
        canvas.line([{ x, y }, { x: end, y }], key + ':row');
        if (row.valueRows) {
          canvas.line([{ x: divider, y }, { x: divider, y: y + row.height }], key + ':split');
          draw(row.keyRows, x + cellInset, divider - cellInset, 'left');
          draw(row.valueRows, divider + cellInset, end - cellInset, 'left');
        } else draw(row.keyRows, x + cellInset, end - cellInset, 'center');
      });
    }
  });
}
