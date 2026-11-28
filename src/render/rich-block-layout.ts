import type { RichBlock, RichDocument, RichList, RichRule, RichTable, RichTree } from '../rich-blocks.js';
import type { RichRun, RichStyle } from '../rich-text.js';
import type { RichLine, RichPrimitive } from './rich-layout.js';

type Shape = (runs: RichRun[], size?: number, defaults?: RichStyle) => RichLine;
type ProseRows = (runs: RichRun[], size?: number, width?: number) => RichLine[];
const cellPadding = 8;
const treeIndent = 16;

/** PlantUML “Creole”, Table. A column's minimum protects its glyphs and
 * bounded word width. Once each column gets that share, divide the rest
 * in proportion to how much each could still grow to its natural width.
 * https://plantuml.com/creole */
function fittedColumns(table: RichTable, width: number, size: number, shape: Shape, proseRows: ProseRows): number[] {
  const count = Math.max(0, ...table.rows.map(row => row.cells.length));
  const natural = Array<number>(count).fill(24);
  const minimum = Array<number>(count).fill(24);
  const inset = cellPadding * 2;
  for (const { cells } of table.rows) {
    cells.forEach((cell, index) => {
      const rows = proseRows(cell.runs, size, Infinity);
      natural[index] = Math.max(natural[index]!, ...rows.map(row => row.width + inset));
      for (const run of cell.runs) {
        for (const glyph of run.text) {
          // PlantUML “Creole”, Links, uses the target when a link has no
          // visible label. An isolated whitespace probe has that width.
          const label = glyph.trim() ? glyph : run.style.href ?? glyph;
          minimum[index] = Math.max(minimum[index]!, shape([{ ...run, text: label }]).width + inset);
        }
        for (const word of run.text.split(/\s+/)) {
          const label = word || run.style.href || '';
          const wordWidth = shape([{ ...run, text: label }]).width + inset;
          minimum[index] = Math.max(minimum[index]!, Math.min(120, wordWidth));
        }
      }
    });
  }
  const lower = minimum.map((value, index) => Math.min(value, natural[index]!));
  const preferredWidth = natural.reduce((sum, value) => sum + value, 0);
  const floorWidth = lower.reduce((sum, value) => sum + value, 0);
  if (preferredWidth <= floorWidth) return natural;
  const available = Math.max(floorWidth, Math.min(width, preferredWidth));
  const fraction = (available - floorWidth) / (preferredWidth - floorWidth);
  return natural.map((value, index) => lower[index]! + fraction * (value - lower[index]!));
}

function tableRows(table: RichTable, shape: Shape, size: number, proseRows: ProseRows, wrapWidth: number): RichLine[] {
  const widths = wrapWidth ? fittedColumns(table, wrapWidth, size, shape, proseRows) : [];
  const source = table.rows.map(row => ({
    source: row, cells: row.cells.map((cell, column) => ({ cell,
      rows: wrapWidth ? proseRows(cell.runs, size, Math.max(1, widths[column]! - cellPadding * 2)) : [shape(cell.runs)],
    })),
  }));
  // Measure all source rows once to establish one column grid, including
  // the empty cells contributed by a ragged continuation.
  if (!wrapWidth) {
    for (const { cells } of source) {
      for (const [index, { rows }] of cells.entries()) {
        widths[index] = Math.max(widths[index] ?? 0, 36, Math.ceil(rows[0]!.width) + cellPadding * 2);
      }
    }
  }
  const width = widths.reduce((sum, dimension) => sum + dimension, 0);
  return source.map(({ source: row, cells }, rowIndex) => {
    const height = Math.max(26, ...cells.map(({ rows }) => rows.reduce((sum, ink) => sum + ink.height, 0))) + cellPadding;
    const strokes: RichPrimitive[] = [];
    const fills: RichPrimitive[] = [];
    const runs: RichLine['runs'] = [];
    let x = 0;
    for (const [index, column] of widths.entries()) {
      const measured = cells[index];
      const fill = measured?.cell.background ?? row.background;
      if (fill) fills.push({ kind: 'rect', x, y: 0, width: column, height, fill });
      if (measured) {
        const { cell, rows } = measured;
        // Only a cell's own fill supplies a local contrast surface.
        // The table compares its RGB channels directly. An explicit
        // fully transparent cell selects the light surface.
        const contrastSurface = cell.background?.slice(7) === '00' ? '#ffffff' : cell.background?.slice(0, 7);
        let top = wrapWidth ? cellPadding / 2 : (height - rows[0]!.height) / 2;
        for (const ink of rows) {
          const offset = cell.alignment === 'right' ? column - cellPadding - ink.width :
            cell.alignment === 'center' ? (column - ink.width) / 2 : cellPadding;
          runs.push(...ink.runs.map(run => ({ ...run, x: run.x + x + offset, baseline: run.baseline + top, contrastSurface })));
          top += ink.height;
        }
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
        return tableRows(block, shape, size, proseRows, wrapWidth);
    }
  };
  if (!wrapWidth) return document.blocks.flatMap(placeBlock);
  const blocks = document.blocks.map(block => ({ block, rows: placeBlock(block) }));
  const width = Math.max(80, ...blocks.flatMap(({ block, rows }) => block.kind === 'rule' ? [] : rows.map(row => row.width)));
  return blocks.flatMap(({ block, rows }) => block.kind === 'rule' ? [wrappedRule(block, rows, width)] : rows);
}
