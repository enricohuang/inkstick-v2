import type { ExportPages } from '../model.js';
import type { RenderResult } from '../render.js';
import { planExportPages, renderExportPage, type LogicalPageViewport, type PageRenderResult } from './export-pages.js';

export interface PageExportSummary {
  kind: 'logical';
  logicalCount: number;
  tilesPerPage: number;
  count: number;
  columns: number;
  rows: number;
  order: 'logical pages, then down each column';
}
interface PageSource {
  image: RenderResult;
  logical: LogicalPageViewport;
}
interface PageSources {
  tilesPerPage: number;
  pages?: ExportPages;
  render(index: number): PageSource;
}
const providers = new WeakMap<RenderResult, PageSources>();

/** Keep lazy view creation private and let the carrier expose its total. */
export function registerPageSources(
  image: RenderResult, logicalCount: number, render: PageSources['render'], pages?: ExportPages,
): void {
  const columns = pages?.columns ?? 1, rows = pages?.rows ?? 1, tilesPerPage = columns * rows;
  const count = logicalCount * tilesPerPage;
  if (!Number.isSafeInteger(count) || count < 1)
    throw new RangeError('The combined logical/grid page count must be a positive safe integer. Use fewer page breaks, columns or rows.');
  image.pageExports = {
    kind: 'logical', logicalCount, tilesPerPage, count, columns, rows, order: 'logical pages, then down each column',
  };
  providers.set(image, { tilesPerPage, pages, render });
}

export function logicalPageSource(image: RenderResult, index: number): PageSource {
  const provider = providers.get(image);
  if (!provider) throw new Error('Logical page export requires a measured page source.');
  return provider.render(index);
}

export function pageExportCount(image: RenderResult): number {
  return image.pageExports?.count ?? image.pagination?.count ?? 1;
}

/** Pick one logical view before applying its physical grid. */
export function renderPageFromResult(image: RenderResult, number: number): PageRenderResult {
  const count = pageExportCount(image);
  if (!Number.isSafeInteger(number) || number < 1 || number > count)
    throw new RangeError(`Page must be a whole number from 1 through ${count}.`);
  const provider = providers.get(image);
  if (!provider) {
    if (image.pageExports) throw new RangeError(
      'Logical page export requires the original measured render result. Use renderPage(input, number) to recreate it from canonical source.',
    );
    return renderExportPage(image, image.pagination ?? planExportPages(image.width, image.height), number);
  }
  const index = Math.floor((number - 1) / provider.tilesPerPage);
  const tileNumber = (number - 1) % provider.tilesPerPage + 1;
  const source = provider.render(index);
  const grid = planExportPages(source.image.width, source.image.height, provider.pages);
  const tile = renderExportPage(source.image, grid, tileNumber);
  return {
    ...tile, pageExports: image.pageExports, ...(provider.pages && { pagination: grid }),
    ...(image.layoutTrace && { layoutTrace: image.layoutTrace }),
    page: { ...tile.page, number, count, logical: source.logical },
  };
}
