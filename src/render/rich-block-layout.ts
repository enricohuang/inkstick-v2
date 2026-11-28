import type { RichDocument, RichTable } from '../rich-blocks.js';
import type { RichRun, RichStyle } from '../rich-text.js';
import type { RichLine, RichPrimitive } from './rich-layout.js';

type Shape = (runs: RichRun[], size?: number, defaults?: RichStyle) => RichLine;
const cellPadding = 8;
const treeIndent = 16;

function tableRows(table: RichTable, shape: Shape): RichLine[] {
  const source = table.rows.map(row => ({
    source: row, cells: row.cells.map(cell => ({ cell, ink: shape(cell.runs) })),
  }));
  const widths: number[] = [];
  // Measure all source rows once to establish one column grid, including
  // the empty cells contributed by a ragged continuation.
  for (const { cells } of source) {
    for (const [index, { ink }] of cells.entries()) {
      widths[index] = Math.max(widths[index] ?? 0, 36, Math.ceil(ink.width) + cellPadding * 2);
    }
  }
  const width = widths.reduce((sum, dimension) => sum + dimension, 0);
  return source.map(({ source: row, cells }, rowIndex) => {
    const height = Math.max(26, ...cells.map(({ ink }) => ink.height)) + cellPadding;
    const strokes: RichPrimitive[] = [];
    const fills: RichPrimitive[] = [];
    const runs: RichLine['runs'] = [];
    let x = 0;
    for (const [index, column] of widths.entries()) {
      const measured = cells[index];
      const fill = measured?.cell.background ?? row.background;
      if (fill) fills.push({ kind: 'rect', x, y: 0, width: column, height, fill });
      if (measured) {
        const { cell, ink } = measured;
        const offset = cell.alignment === 'right' ? column - cellPadding - ink.width :
          cell.alignment === 'center' ? (column - ink.width) / 2 : cellPadding;
        const lead = (height - ink.height) / 2;
        runs.push(...ink.runs.map(run => ({ ...run, x: run.x + x + offset, baseline: run.baseline + lead })));
      }
      strokes.push({ kind: 'line', x1: x, y1: 0, x2: x, y2: height, stroke: table.border });
      x += column;
    }
    strokes.push({ kind: 'line', x1: width, y1: 0, x2: width, y2: height, stroke: table.border });
    strokes.push({ kind: 'line', x1: 0, y1: 0, x2: width, y2: 0, stroke: table.border });
    if (rowIndex === source.length - 1)
      strokes.push({ kind: 'line', x1: 0, y1: height, x2: width, y2: height, stroke: table.border });
    return { width, height, runs, kind: 'table', primitives: [...fills, ...strokes] };
  });
}

function indent(line: RichLine, offset: number): RichLine {
  return { ...line, width: line.width + offset, runs: line.runs.map(run => ({ ...run, x: run.x + offset })) };
}

function rowWidth(rows: RichLine[]): RichLine[] {
  const width = rows.reduce((maximum, row) => Math.max(maximum, row.width), 0);
  return rows.map(row => ({ ...row, width }));
}

function tabs(value: string): string {
  let column = 0;
  let expanded = '';
  for (const character of value) {
    const count = character === '\t' ? 8 - column % 8 : 1;
    expanded += character === '\t' ? ' '.repeat(count) : character;
    column += count;
  }
  return expanded;
}

/** Project the public Creole blocks using the same shaped runs used for
 * ordinary captions. Table columns and tree stems depend on group geometry. */
export function placeRichBlocks(
  document: RichDocument, size: number, shape: Shape, proseRows: (runs: RichRun[], size?: number) => RichLine[],
): RichLine[] {
  return document.blocks.flatMap(block => {
    switch (block.kind) {
      case 'paragraph':
        return proseRows(block.runs);
      case 'heading': {
        // PlantUML “Creole”, Headings. Select the heading scale and
        // emphasis before wrapping so all continuation rows use it.
        // https://plantuml.com/creole
        const headingSize = size + ([0,4,2,1][block.level] ?? 0);
        const rows = block.level <= 3 ? block.runs.map(run => ({ ...run, style: { bold: true, ...run.style } })) : block.runs;
        return proseRows(rows, headingSize).map(row => ({ ...row, kind: 'heading' }));
      }
      case 'list':
        return rowWidth(block.items.map(item => ({
          ...indent(shape([{ text: item.number === undefined ? '• ' : item.number + '. ', style: {} }, ...item.runs]),
            Math.max(0, item.level - 1) * treeIndent),
          kind: 'list',
        })));
      case 'tree':
        return rowWidth(block.items.map(item => {
          const content = indent(shape(item.runs), item.level * treeIndent);
          const x = item.level * treeIndent - 8, middle = content.height / 2;
          const stem: RichPrimitive[] = item.branches.map(level => ({
            kind: 'line', x1: level * treeIndent - 8, y1: 0, x2: level * treeIndent - 8, y2: content.height,
          }));
          stem.push({ kind: 'line', x1: x, y1: 0, x2: x, y2: item.continues ? content.height : middle });
          stem.push({ kind: 'line', x1: x, y1: middle, x2: x + 6, y2: middle });
          return { ...content, kind: 'tree', primitives: stem };
        }));
      case 'rule': {
        const label = shape(block.runs);
        const side = block.runs.length ? 28 : 36;
        const width = label.width + side * 2;
        const middle = label.height / 2;
        const strokes: RichPrimitive[] = [];
        const draw = (x1: number, x2: number, y: number) => strokes.push({
          kind: 'line', x1, x2, y1: y, y2: y,
          ...(block.style === 'dotted' && { dash: '2 3' }),
          ...(block.style === 'strong' && { strokeWidth: 2 }),
        });
        for (const y of block.style === 'double' ? [middle - 2, middle + 2] : [middle]) {
          if (block.runs.length) {
            draw(0, side - 6, y);
            draw(width - side + 6, width, y);
          } else draw(0, width, y);
        }
        return [{ ...indent(label, side), width, kind: 'rule', primitives: strokes }];
      }
      case 'code':
        return rowWidth(block.lines.map(text => ({
          ...shape([{ text: tabs(text), style: block.style }]), kind: 'code',
        })));
      case 'table':
        return tableRows(block, shape);
    }
  });
}
