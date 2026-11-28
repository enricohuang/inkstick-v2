import { colorHex } from '../colors.js';
import type { ExportPages } from '../model.js';
import type { RenderResult } from '../render.js';
import type { ExportLayout } from './export-size.js';
import { describeTiledSvg } from './svg-accessibility.js';
import { isResponsiveSvg, materializeSvgDimensions, svgDimensionAttributes } from './svg-viewport.js';

/** A grid partitions the physical viewport after model zoom and DPI. */
export interface PageGridLayout {
  columns: number;
  rows: number;
  count: number;
  cellWidth: number;
  cellHeight: number;
  margin: number;
  width: number;
  height: number;
  sourceWidth: number;
  sourceHeight: number;
  externalColor?: string;
  borderColor?: string;
}

export interface LogicalPageViewport {
  number: number;
  count: number;
  title?: string;
  from: number;
  to: number;
  units: 'whole-interaction logical SVG units';
}

export interface PageViewport {
  number: number;
  count: number;
  column: number;
  row: number;
  x: number;
  y: number;
  width: number;
  height: number;
  margin: number;
  sourceWidth: number;
  sourceHeight: number;
  units: 'physical pixels after model export sizing';
  logical?: LogicalPageViewport;
}

export interface PageRenderResult extends Omit<RenderResult, 'export'> {
  page: PageViewport;
  sourceExport?: ExportLayout;
}

export function planExportPages(width: number, height: number, pages?: ExportPages): PageGridLayout {
  const columns = pages?.columns ?? 1, rows = pages?.rows ?? 1, count = columns * rows;
  if (!Number.isSafeInteger(columns) || !Number.isSafeInteger(rows) || columns < 1 || rows < 1)
    throw new RangeError('Page columns and rows must be positive whole numbers.');
  if (!Number.isSafeInteger(count) || count < 1)
    throw new RangeError('The page count must be a positive safe integer. Use fewer columns or rows.');
  if (!Number.isSafeInteger(width) || !Number.isSafeInteger(height) || width < 1 || height < 1)
    throw new RangeError('The source viewport must have positive safe-integer pixel dimensions.');
  if (pages?.margin !== undefined && (!Number.isFinite(pages.margin) || pages.margin < 0))
    throw new RangeError('Page margin must be finite and nonnegative.');
  const externalColor = pages?.externalColor === undefined ? undefined : colorHex(pages.externalColor);
  const borderColor = pages?.borderColor === undefined ? undefined : colorHex(pages.borderColor);
  // An explicit border occupies one physical pixel even at zero margin.
  const margin = count === 1 ? 0 : Math.max(pages?.margin ?? 0, borderColor === undefined ? 0 : 1);
  const cellWidth = Math.ceil(width / columns), cellHeight = Math.ceil(height / rows);
  const outputWidth = Math.ceil(cellWidth + 2 * margin), outputHeight = Math.ceil(cellHeight + 2 * margin);
  if (!Number.isSafeInteger(outputWidth) || !Number.isSafeInteger(outputHeight))
    throw new RangeError('Page dimensions must be finite positive safe integers. Use a smaller page margin.');
  return {
    columns, rows, count, cellWidth, cellHeight, margin, width: outputWidth, height: outputHeight,
    sourceWidth: width, sourceHeight: height,
    ...(pages?.externalColor !== undefined && { externalColor }), ...(borderColor !== undefined && { borderColor }),
  };
}

/** PlantUML Class, “Splitting large files” (https://plantuml.com/class-diagram).
 * Native export order visits each row of a column before moving right.
 * Preserve the nested viewport so percentages, font metrics, seeded strokes
 * and paint origins stay in the same coordinate system across tile edges. */
export function renderExportPage(image: RenderResult, grid: PageGridLayout, number: number): PageRenderResult {
  if (!Number.isSafeInteger(number) || number < 1 || number > grid.count)
    throw new RangeError(`Page must be a whole number from 1 through ${grid.count}.`);
  const column = Math.floor((number - 1) / grid.rows), row = (number - 1) % grid.rows;
  const page: PageViewport = {
    number, count: grid.count, column, row, x: column * grid.cellWidth, y: row * grid.cellHeight,
    width: grid.cellWidth, height: grid.cellHeight, margin: grid.margin,
    sourceWidth: grid.sourceWidth, sourceHeight: grid.sourceHeight, units: 'physical pixels after model export sizing',
  };
  const { export: sourceExport, ...original } = image;
  const result = { ...original, page, ...(sourceExport && { sourceExport }) };
  if (grid.count === 1) return result;

  const background = image.svg.match(/<rect width="100%" height="100%" fill="([^"]+)"/)?.[1] ?? 'transparent';
  const density = image.svg.match(/<svg[^>]*\bdata-export-dpi="([\d.eE+-]+)"/)?.[1];
  const clip = 'inkstick-export-page-clip-' + number;
  const origin = `x="${grid.margin - page.x}" y="${grid.margin - page.y}"`;
  // A nested scene uses its physical size within the tile. Responsive
  // sizing belongs to the tile's outer SVG viewport.
  const scene = materializeSvgDimensions(image.svg).replace(/^<svg /, `<svg overflow="visible" ${origin} `);
  // Explicit clipping is in physical units, before a raster engine applies
  // the nested SVG's viewBox transform. Last cells can contain blank padding.
  const clipWidth = Math.max(0, Math.min(grid.cellWidth, grid.sourceWidth - page.x));
  const clipHeight = Math.max(0, Math.min(grid.cellHeight, grid.sourceHeight - page.y));
  const border = grid.borderColor === undefined ? '' :
    `<rect x="${grid.margin - .5}" y="${grid.margin - .5}" width="${grid.cellWidth + 1}" height="${grid.cellHeight + 1}" fill="none" stroke="${grid.borderColor}" stroke-width="1"/>`;
  const densityAttr = density === undefined ? '' : ` data-export-dpi="${density}"`;
  const description = describeTiledSvg(image.svg, number, grid.count);
  const dimensions = svgDimensionAttributes(grid.width, grid.height, isResponsiveSvg(image.svg));
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" ${dimensions} viewBox="0 0 ${grid.width} ${grid.height}" data-renderer="${image.renderer}" data-page-number="${number}" data-page-count="${grid.count}"${densityAttr}${description.attributes}>` +
    description.elements +
    `<defs><clipPath id="${clip}"><rect x="${grid.margin}" y="${grid.margin}" width="${clipWidth}" height="${clipHeight}"/></clipPath></defs>` +
    `<rect width="100%" height="100%" fill="${grid.externalColor ?? 'transparent'}"/>` +
    `<rect x="${grid.margin}" y="${grid.margin}" width="${grid.cellWidth}" height="${grid.cellHeight}" fill="${background}"/>` +
    `<g clip-path="url(#${clip})">${scene}</g>${border}</svg>`;
  return { ...result, svg, width: grid.width, height: grid.height };
}
