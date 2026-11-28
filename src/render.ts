import { authoringMetadata } from './authoring-context.js';
import { withSvgMetadata, type DiagramMetadata } from './image-metadata.js';
import { GraphBuilder, SequenceBuilder, TimingBuilder } from './builder.js';
import { DiagramError, type Diagnostic } from './diagnostics.js';
import type { RenderOptions, RendererName } from './render/backend.js';
import { renderGraph, type GraphLayout } from './render/graph.js';
import { renderSequence, renderSequenceLayout, type SequenceLayout } from './render/sequence.js';
import { renderTiming, type TimingLayout } from './render/timing.js';
import type { DocumentLayout } from './render/document.js';
import { sequenceHasPageTemplates, sequencePageDiagram } from './sequence-pages.js';
import { validate } from './compile.js';
import { planExportPages, type PageGridLayout, type PageRenderResult } from './render/export-pages.js';
import { layoutSequencePage } from './render/sequence-pages.js';
import { pageExportCount, registerPageSources, renderPageFromResult, type PageExportSummary } from './render/page-sources.js';
import { sizeExport, type ExportLayout } from './render/export-size.js';
import { svgToPng } from './render/png.js';
import { describeDiagramSvg } from './render/svg-accessibility.js';
import { applySvgHoverPaint } from './render/svg-hover.js';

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
  pageExports?: PageExportSummary;
}

export async function render(input: unknown, options: RenderOptions = {}): Promise<RenderResult> {
  const source = input instanceof GraphBuilder || input instanceof SequenceBuilder || input instanceof TimingBuilder ? input.build() : input;
  const { ok, diagram, diagnostics, logs } = validate(source, options.preprocess);
  if (!ok || !diagram) throw new DiagramError(diagnostics, logs);
  const renderer = options.renderer ?? 'inkstick';
  const metadata: DiagramMetadata | undefined = options.metadata ? {
    version: 1, producer: 'inkstick', model: structuredClone(diagram), renderer, ...authoringMetadata(diagram),
  } : undefined;
  const image = diagram.type === 'sequence' ? renderSequence(diagram, options)
    : diagram.type === 'timing' ? renderTiming(diagram, options) : await renderGraph(diagram, options);
  const sized = sizeExport(image, diagram.exportOptions);
  const hoverColor = diagram.exportOptions?.svg?.hoverColor;
  const svg = describeDiagramSvg(applySvgHoverPaint(sized.svg, hoverColor), diagram, renderer);
  const pages = diagram.exportOptions?.pages;
  const result: RenderResult = {
    ...sized, svg: metadata ? withSvgMetadata(svg, metadata) : svg, renderer, diagnostics,
    ...(pages && { pagination: planExportPages(sized.width, sized.height, pages) }),
  };
  if (diagram.type === 'sequence') {
    const source = image.layout as SequenceLayout;
    const count = (source.pageBreaks?.length ?? 0) + 1;
    if (count > 1 || sequenceHasPageTemplates(diagram)) registerPageSources(result, count, index => {
      const layout = layoutSequencePage(source, index);
      const { title, ...window } = layout.page!;
      const view = sequencePageDiagram(diagram, index + 1, count, title);
      const pageImage = sizeExport(renderSequenceLayout(view, layout, options), diagram.exportOptions);
      const pageSvg = describeDiagramSvg(applySvgHoverPaint(pageImage.svg, hoverColor), view, renderer);
      return {
        image: {
          ...pageImage, svg: metadata ? withSvgMetadata(pageSvg, metadata) : pageSvg, renderer, diagnostics,
        },
        logical: { ...window, ...(view.title && { title: view.title }), units: 'whole-interaction logical SVG units' },
      };
    }, pages);
  }
  return result;
}

export async function renderSvg(input: unknown, options: RenderOptions = {}): Promise<string> {
  return (await render(input, options)).svg;
}

export async function renderPng(input: unknown, options: RenderOptions & { scale?: number } = {}): Promise<Buffer> {
  return svgToPng(await renderSvg(input, options), options);
}

export { pageExportCount, renderPageFromResult } from './render/page-sources.js';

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
