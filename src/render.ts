import { GraphBuilder, SequenceBuilder, TimingBuilder } from './builder.js';
import { DiagramError, type Diagnostic } from './diagnostics.js';
import type { RenderOptions, RendererName } from './render/backend.js';
import { renderGraph, type GraphLayout } from './render/graph.js';
import { renderSequence, type SequenceLayout } from './render/sequence.js';
import { renderTiming, type TimingLayout } from './render/timing.js';
import type { DocumentLayout } from './render/document.js';
import { validate } from './compile.js';
import { planExportPages, renderExportPage, type PageGridLayout, type PageRenderResult } from './render/export-pages.js';
import { sizeExport, type ExportLayout } from './render/export-size.js';
import { svgToPng } from './render/png.js';

export interface RenderResult {
  svg: string;
  width: number;
  height: number;
  renderer: RendererName;
  diagnostics: Diagnostic[];
  layout: GraphLayout | SequenceLayout | TimingLayout;
  document: DocumentLayout;
  export?: ExportLayout;
  pagination?: PageGridLayout;
}

export async function render(input: unknown, options: RenderOptions = {}): Promise<RenderResult> {
  const source = input instanceof GraphBuilder || input instanceof SequenceBuilder || input instanceof TimingBuilder ? input.build() : input;
  const { ok, diagram, diagnostics } = validate(source);
  if (!ok || !diagram) throw new DiagramError(diagnostics);
  const image = diagram.type === 'sequence' ? renderSequence(diagram, options)
    : diagram.type === 'timing' ? renderTiming(diagram, options) : await renderGraph(diagram, options);
  const sized = sizeExport(image, diagram.exportOptions);
  const pages = diagram.exportOptions?.pages;
  return {
    ...sized, renderer: options.renderer ?? 'inkstick', diagnostics,
    ...(pages && { pagination: planExportPages(sized.width, sized.height, pages) }),
  };
}

export async function renderSvg(input: unknown, options: RenderOptions = {}): Promise<string> {
  return (await render(input, options)).svg;
}

export async function renderPng(input: unknown, options: RenderOptions & { scale?: number } = {}): Promise<Buffer> {
  return svgToPng(await renderSvg(input, options), options);
}

export function pageExportCount(image: RenderResult): number {
  return image.pagination?.count ?? 1;
}

export function renderPageFromResult(image: RenderResult, number: number): PageRenderResult {
  return renderExportPage(image, image.pagination ?? planExportPages(image.width, image.height), number);
}

/** All pages reference one measured and seeded scene. */
export async function* iteratePages(input: unknown, options: RenderOptions = {}): AsyncGenerator<PageRenderResult> {
  const image = await render(input, options);
  for (let number = 1; number <= pageExportCount(image); number++) yield renderPageFromResult(image, number);
}

export async function renderPage(input: unknown, number: number, options: RenderOptions = {}): Promise<PageRenderResult> {
  return renderPageFromResult(await render(input, options), number);
}

export async function renderPages(
  input: unknown, options: RenderOptions & { maxPages?: number } = {},
): Promise<PageRenderResult[]> {
  const maximum = options.maxPages ?? 256;
  if (!Number.isSafeInteger(maximum) || maximum < 1)
    throw new RangeError('maxPages must be a positive safe integer.');
  const image = await render(input, options);
  const count = pageExportCount(image);
  if (count > maximum) throw new RangeError(
    `This export has ${count} pages, above maxPages ${maximum}. Increase maxPages, stream with iteratePages, or select one with renderPage.`,
  );
  return Array.from({ length: count }, (_, index) => renderPageFromResult(image, index + 1));
}
