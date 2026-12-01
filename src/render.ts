import { collectLayoutTrace, combineLayoutTraces, type LayoutTrace } from './render/layout-trace.js';
import { authoringMetadata, locatedLayoutDiagnostics, locatedSequencePlacement, transferAuthoring } from './authoring-context.js';
import { withSvgMetadata, type DiagramMetadata } from './image-metadata.js';
import { GraphBuilder, SequenceBuilder, TimingBuilder } from './builder.js';
import { DiagramError, type Diagnostic } from './diagnostics.js';
import type { Diagram } from './model.js';
import type { RenderOptions, RendererName } from './render/backend.js';
import { renderGraph, type GraphLayout } from './render/graph.js';
import { renderSequence, renderSequenceLayout, type SequenceLayout } from './render/sequence.js';
import { renderTiming, type TimingLayout } from './render/timing.js';
import type { DocumentLayout } from './render/document.js';
import { sequenceHasPageTemplates, sequencePageDiagram } from './sequence-pages.js';
import { validate } from './compile.js';
import { planExportPages, type PageGridLayout, type PageRenderResult } from './render/export-pages.js';
import { layoutSequencePage } from './render/sequence-pages.js';
import { logicalPageSource, pageExportCount, registerPageSources, renderPageFromResult, type PageExportSummary } from './render/page-sources.js';
import { sizeExport, type ExportLayout } from './render/export-size.js';
import { svgToPng } from './render/png.js';
import { resolvePngPresentation } from './render/png-presentation.js';
import { describeDiagramSvg } from './render/svg-accessibility.js';
import { applySvgHoverPaint } from './render/svg-hover.js';
import { colorModePaint, projectSvgPaint } from './render/color-mode.js';
import { responsiveSvg, type ResponsiveAppearance } from './render/svg-appearance.js';
import { prepareSubdiagramResources } from './render/subdiagrams.js';
import { graphvizDiagnosticPresentation, graphvizDiagnosticReport, hasGraphvizDiagnosticView,
  type GraphvizDiagnosticReport } from './render/graphviz-diagnostic-view.js';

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
  responsive?: ResponsiveAppearance;
  layoutTrace?: LayoutTrace;
  diagnosticReport?: GraphvizDiagnosticReport;
}

function validatedRenderInput(input: unknown, options: RenderOptions) {
  const source = input instanceof GraphBuilder || input instanceof SequenceBuilder || input instanceof TimingBuilder ? input.build() : input;
  const { ok, diagram, diagnostics, logs } = validate(source, options.preprocess);
  if (!ok || !diagram) throw new DiagramError(diagnostics, logs);
  return { diagram, diagnostics };
}

/** Prepare the canonical tree for direct family layout and custom canvases. */
export async function prepareSubdiagrams(input: unknown, options: RenderOptions = {}): Promise<Diagram> {
  const { diagram } = validatedRenderInput(input, options);
  return prepareSubdiagramResources(diagram, child => renderMeasuredScene(child, options, options.renderer ?? 'inkstick', []));
}

export async function render(input: unknown, options: RenderOptions = {}): Promise<RenderResult> {
  const { diagram, diagnostics } = validatedRenderInput(input, options);
  const braille = resolvePngPresentation(options.pngPresentation) === 'braille';
  const renderer = braille ? 'inkstick' : options.renderer ?? 'inkstick';
  const metadata: DiagramMetadata | undefined = options.metadata ? {
    version: 1, producer: 'inkstick', model: structuredClone(diagram), renderer, ...authoringMetadata(diagram),
  } : undefined;
  if (diagram.exportOptions?.svg?.responsiveColorScheme && !braille) {
    // Both appearances and any later page crops share the one probe.
    const report = hasGraphvizDiagnosticView(diagram) ? await graphvizDiagnosticReport(options.graphviz) : undefined;
    const fallback = diagram.colorScheme ?? 'light';
    const drawAppearance = (colorScheme: 'light' | 'dark') => {
      const appearance = { ...diagram, colorScheme };
      transferAuthoring(diagram,appearance);
      return renderMeasuredScene(appearance,options,renderer,diagnostics,undefined,report);
    };
    const [light, dark] = await Promise.all([drawAppearance('light'),drawAppearance('dark')]);
    const pages = diagram.exportOptions.pages;
    const combine = (light: RenderResult, dark: RenderResult): RenderResult => {
      const paired = responsiveSvg(light, dark, fallback);
      const composed = {
        ...(fallback === 'dark' ? dark : light), ...paired,
        svg: metadata ? withSvgMetadata(paired.svg, metadata) : paired.svg,
        ...(pages && { pagination: planExportPages(paired.width, paired.height, pages) }),
      };
      const trace = combineLayoutTraces(light.layoutTrace,dark.layoutTrace,composed);
      if (trace) composed.layoutTrace = trace;
      return composed;
    };
    const result = combine(light, dark);
    const logicalCount = light.pageExports?.logicalCount;
    // A break is an authored boundary shared by both layouts. Pair by
    // logical page first so the physical tile offsets use common dimensions.
    if (logicalCount !== dark.pageExports?.logicalCount)
      throw new Error('Responsive appearances must retain the same logical page identities.');
    if (logicalCount !== undefined) registerPageSources(result, logicalCount, index => {
      const l = logicalPageSource(light, index), d = logicalPageSource(dark, index);
      return { image: combine(l.image, d.image), logical: (fallback === 'dark' ? d : l).logical };
    }, pages);
    return result;
  }
  return renderMeasuredScene(diagram, options, renderer, diagnostics, metadata);
}

async function renderMeasuredScene(
  model: Diagram, options: RenderOptions, renderer: RendererName, authoringDiagnostics: readonly Diagnostic[], metadata?: DiagramMetadata,
  snapshot?: GraphvizDiagnosticReport,
): Promise<RenderResult> {
  const report = hasGraphvizDiagnosticView(model) ? snapshot ?? await graphvizDiagnosticReport(options.graphviz) : undefined;
  const display = report && hasGraphvizDiagnosticView(model) ? graphvizDiagnosticPresentation(model, report) : model;
  if (display !== model) transferAuthoring(model, display);
  const { result,trace } = await collectLayoutTrace(model.exportOptions?.layoutTrace === true,model.type,
    () => renderScene(display,options,renderer,authoringDiagnostics,metadata));
  if (report) {
    const diagnostics = locatedLayoutDiagnostics(model, report.diagnostics);
    result.diagnosticReport = { ...report, diagnostics };
    result.diagnostics.push(...diagnostics.map(row => ({ ...row, severity: 'warning' as const })));
  }
  if (trace) result.layoutTrace = trace;
  return result;
}

async function renderScene(
  model: Diagram, options: RenderOptions, renderer: RendererName, authoringDiagnostics: readonly Diagnostic[], metadata?: DiagramMetadata,
): Promise<RenderResult> {
  const diagnostics = [...authoringDiagnostics];
  const diagram = await prepareSubdiagramResources(model, child => renderMeasuredScene(child, options, renderer, []));
  transferAuthoring(model,diagram);
  const image = diagram.type === 'sequence' ? renderSequence(diagram, options)
    : diagram.type === 'timing' ? renderTiming(diagram, options) : await renderGraph(diagram, options, diagnostics);
  if (diagram.type === 'sequence') diagnostics.push(...locatedSequencePlacement(diagram, (image.layout as SequenceLayout).diagnostics ?? []));
  const sized = sizeExport(image, diagram.exportOptions);
  const hover = diagram.exportOptions?.svg?.hoverColor;
  const hoverColor = hover === undefined ? undefined : colorModePaint(hover, diagram.colorMode);
  const projectedSvg = (svg: string, view: Diagram) => describeDiagramSvg(options.pngPresentation === 'braille'
    ? svg : applySvgHoverPaint(projectSvgPaint(svg, view.colorMode), hoverColor), view, renderer);
  const svg = projectedSvg(sized.svg, diagram);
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
      const pageSvg = projectedSvg(pageImage.svg, view);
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
