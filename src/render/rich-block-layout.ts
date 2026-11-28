import type { RichBlock, RichDocument, RichList, RichRule, RichTable, RichTree } from '../rich-blocks.js';
import type { RichRun, RichStyle } from '../rich-text.js';
import type { RichLine, RichPrimitive } from './rich-layout.js';

type Shape = (runs: RichRun[], size?: number, defaults?: RichStyle) => RichLine;
type ProseRows = (runs: RichRun[], size?: number, width?: number) => RichLine[];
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

/** PlantUML “Creole”, List and Tree. Take the indentation and prefix
 * from the authored item before fitting its prose. Wrapped rows share
 * that hanging indent. Only the first row draws a bullet or branch stub.
 * https://plantuml.com/creole */
function wrappedOutline(block: RichList | RichTree, width: number, size: number, shape: Shape, proseRows: ProseRows): RichLine[] {
  const rows = block.items.flatMap(item => {
    const prefix = 'number' in item && item.number !== undefined
      ? shape([{ text: `${item.number}.`, style: {} }]) : undefined;
    const clearance = 24 * item.level + Math.max(0, (prefix?.width ?? 0) - 16);
    return proseRows(item.runs, size, Math.max(1, width - clearance)).map((row, index) => {
      const line = indent(row, clearance);
      const primitives: RichPrimitive[] = [];
      const first = index === 0;
      const stem = clearance - 12;
      const branchY = size * .65;
      if ('branches' in item) {
        if (item.continues || first) primitives.push({ kind: 'line', x1: stem, y1: 0,
          x2: stem, y2: item.continues ? line.height : branchY });
        if (first) primitives.push({ kind: 'line', x1: stem, y1: branchY, x2: clearance - 3, y2: branchY });
        for (const level of item.branches) {
          const x = 24 * level - 12;
          primitives.push({ kind: 'line', x1: x, y1: 0, x2: x, y2: line.height });
        }
      } else if (first) {
        if (!prefix) primitives.push({ kind: 'circle', x: stem, y: branchY, radius: 2 });
        else {
          const baseline = Math.max(size, ...row.runs.map(run => run.baseline));
          const x = clearance - prefix.width - 8;
          const y = baseline - prefix.runs[0]!.baseline;
          line.runs.unshift(...prefix.runs.map(run => ({ ...run, x: run.x + x, baseline: run.baseline + y })));
        }
      }
      return { ...line, kind: block.kind, primitives };
    });
  });
  return rowWidth(rows);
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

/** PlantUML “Creole”, Horizontal lines. Each line reserves the larger
 * of its own label aperture and the surrounding block width. Center the
 * gap on the widest continuation so the rule never crosses the label.
 * https://plantuml.com/creole */
function wrappedRule(block: RichRule, label: RichLine[], commonWidth: number): RichLine {
  const labelWidth = Math.max(0, ...label.map(row => row.width));
  const width = Math.max(commonWidth, labelWidth + 32);
  let height = 0;
  const runs = label.flatMap(row => {
    const left = (width - row.width) / 2;
    const runs = row.runs.map(run => ({ ...run, x: run.x + left, baseline: run.baseline + height }));
    height += row.height;
    return runs;
  });
  const gap = labelWidth / 2 + 8;
  const segments = labelWidth ? [[0, width / 2 - gap], [width / 2 + gap, width]] : [[0, width]];
  const offsets = block.style === 'double' ? [-1.5, 1.5] : [0];
  const primitives: RichPrimitive[] = segments.flatMap(([x1, x2]) => offsets.map(offset => {
    const y = height / 2 + offset;
    return { kind: 'line', x1: x1!, y1: y, x2: x2!, y2: y,
      ...(block.style === 'dotted' && { dash: '2 3' }),
      ...(block.style === 'strong' && { strokeWidth: 2.5 }) };
  }));
  return { width, height, runs, kind: 'rule', primitives };
}

/** Project the public Creole blocks using the same shaped runs used for
 * ordinary captions. Table columns and tree stems depend on group geometry. */
export function placeRichBlocks(
  document: RichDocument, size: number, shape: Shape, proseRows: ProseRows, wrapWidth = 0,
): RichLine[] {
  const placeBlock = (block: RichBlock): RichLine[] => {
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
        if (wrapWidth) return wrappedOutline(block, wrapWidth, size, shape, proseRows);
        return rowWidth(block.items.map(item => ({
          ...indent(shape([{ text: item.number === undefined ? '• ' : item.number + '. ', style: {} }, ...item.runs]),
            Math.max(0, item.level - 1) * treeIndent),
          kind: 'list',
        })));
      case 'tree':
        if (wrapWidth) return wrappedOutline(block, wrapWidth, size, shape, proseRows);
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
        if (wrapWidth) return proseRows(block.runs, size, Math.max(1, wrapWidth - 32));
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
        // PlantUML “Creole”, Code. Fenced rows have already been parsed
        // as literals. Expand their tabs before measuring continuations.
        // https://plantuml.com/creole
        return rowWidth(block.lines.flatMap(text => {
          const runs = [{ text: tabs(text), style: block.style }];
          return (wrapWidth ? proseRows(runs) : [shape(runs)]).map(row => ({ ...row, kind: 'code' }));
        }));
      case 'table':
        return tableRows(block, shape);
    }
  };
  if (!wrapWidth) return document.blocks.flatMap(placeBlock);
  const blocks = document.blocks.map(block => ({ block, rows: placeBlock(block) }));
  const width = Math.max(80, ...blocks.flatMap(({ block, rows }) => block.kind === 'rule' ? [] : rows.map(row => row.width)));
  return blocks.flatMap(({ block, rows }) => block.kind === 'rule' ? [wrappedRule(block, rows, width)] : rows);
}
