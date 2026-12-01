import { GraphBuilder, SequenceBuilder, TimingBuilder } from '../builder.js';
import { locatedLayoutDiagnostics, locatedSequencePlacement, transferAuthoring } from '../authoring-context.js';
import { validate } from '../compile.js';
import { DiagramError, type Diagnostic } from '../diagnostics.js';
import type { Diagram, SequenceDiagram } from '../model.js';
import { sequenceHasPageTemplates, sequencePageDiagram } from '../sequence-pages.js';
import type { RenderOptions } from './backend.js';
import { planDocumentExports, type DocumentArtifact, type DocumentExportOptions, type DocumentExportPlan, type SourceDocumentIdentity } from './document-exports.js';
import { documentLayout } from './document.js';
import { planExportPages } from './export-pages.js';
import { paintGraph, placeGraph } from './graph.js';
import { graphvizDiagnosticPresentation, graphvizDiagnosticReport, hasGraphvizDiagnosticView,
  type GraphvizDiagnosticReport } from './graphviz-diagnostic-view.js';
import { layoutSequencePage } from './sequence-pages.js';
import { paintSequence, placeSequence, type SequenceLayout } from './sequence.js';
import { TerminalCanvas, terminalTextMetrics, textExportFormats, type CellViewport, type TextExportFormat } from './terminal-canvas.js';
import { measureTiming, paintTiming } from './timing.js';

export { textExportFormats, type TextExportFormat } from './terminal-canvas.js';

export interface TextRenderOptions extends RenderOptions {
  format?: TextExportFormat;
}

export interface TextPage {
  number: number;
  count: number;
  column: number;
  row: number;
  logical?: { number: number; count: number; title?: string };
}

export interface TextRenderResult {
  text: string;
  format: TextExportFormat;
  mimeType: 'text/plain; charset=utf-8';
  units: 'terminal cells';
  width: number;
  height: number;
  columns: number;
  rows: number;
  model: Diagram;
  diagnostics: Diagnostic[];
  diagnosticReport?: GraphvizDiagnosticReport;
  page?: TextPage;
}

interface TextView {
  canvas: TerminalCanvas;
  viewport: CellViewport;
  title?: string;
}

interface TextDrawing {
  logicalCount: number;
  draw(index?: number): TextView;
}

type Picture = { width: number; height: number };

function drawing(
  model: Diagram, layout: Picture, format: TextExportFormat,
  paint: (canvas: TerminalCanvas, document: ReturnType<typeof documentLayout>) => void,
): TextView {
  const canvas = new TerminalCanvas(format, model.textFormat);
  const document = documentLayout(model, layout, terminalTextMetrics(model.textFormat));
  paint(canvas, document);
  return { canvas, viewport: canvas.viewport(document.width, document.height) };
}

function sequenceDrawing(diagram: SequenceDiagram, format: TextExportFormat, diagnostics: Diagnostic[]): TextDrawing {
  const metrics = terminalTextMetrics(diagram.textFormat);
  const measured = placeSequence(diagram, metrics);
  diagnostics.push(...locatedSequencePlacement(diagram, measured.diagnostics ?? []));
  const count = (measured.pageBreaks?.length ?? 0) + 1;
  const logical = count > 1 || sequenceHasPageTemplates(diagram);
  const draw = (view: SequenceDiagram, layout: SequenceLayout) =>
    drawing(view, layout, format, (canvas, document) => paintSequence(view, layout, document, canvas, metrics));
  return {
    logicalCount: logical ? count : 0,
    draw(index) {
      if (index === undefined || !logical) return draw(diagram, measured);
      // Reuse the globally measured axes and authored numbering. Only the
      // visible intervals and the page-relative document captions change.
      const layout = layoutSequencePage(measured, index);
      const view = sequencePageDiagram(diagram, index + 1, count, layout.page?.title);
      return { ...draw(view, layout), ...(view.title && { title: view.title }) };
    },
  };
}

async function prepareDrawing(diagram: Diagram, format: TextExportFormat, options: TextRenderOptions, diagnostics: Diagnostic[]): Promise<TextDrawing> {
  if (diagram.type === 'sequence') return sequenceDrawing(diagram, format, diagnostics);
  const metrics = terminalTextMetrics(diagram.textFormat);
  if (diagram.type === 'timing') {
    const layout = measureTiming(diagram, metrics);
    return { logicalCount: 0, draw: () =>
      drawing(diagram, layout, format, (canvas, document) => paintTiming(diagram, layout, document, canvas)) };
  }
  const layout = await placeGraph(diagram, metrics, options.renderer, options, diagnostics);
  return { logicalCount: 0, draw: () =>
    drawing(diagram, layout, format, (canvas, document) => paintGraph(diagram, layout, document, canvas)) };
}

async function prepareTextScene(input: unknown, options: TextRenderOptions) {
  const format = options.format ?? 'utxt';
  if (!textExportFormats.includes(format)) throw new RangeError('Text export format must be atxt or utxt.');
  const source = input instanceof GraphBuilder || input instanceof SequenceBuilder || input instanceof TimingBuilder ? input.build() : input;
  const { ok, diagram, diagnostics, logs } = validate(source, options.preprocess);
  if (!ok || !diagram) throw new DiagramError(diagnostics, logs);
  const check = hasGraphvizDiagnosticView(diagram) ? await graphvizDiagnosticReport(options.graphviz) : undefined;
  const report = check && { ...check, diagnostics: locatedLayoutDiagnostics(diagram, check.diagnostics) };
  const display = report && hasGraphvizDiagnosticView(diagram) ? graphvizDiagnosticPresentation(diagram, report) : diagram;
  if (display !== diagram) transferAuthoring(diagram, display);
  // Every terminal page crops the same measured notice and runtime probe.
  const picture = await prepareDrawing(display, format, options, diagnostics);
  if (report) diagnostics.push(...report.diagnostics.map(row => ({ ...row, severity: 'warning' as const })));
  const optionsGrid = diagram.exportOptions?.pages;
  const columns = optionsGrid?.columns ?? 1, rows = optionsGrid?.rows ?? 1;
  const tiles = columns * rows, count = Math.max(1, picture.logicalCount) * tiles;
  if (!Number.isSafeInteger(count) || count < 1)
    throw new RangeError('The combined logical/grid page count must be a positive safe integer.');
  // Group tiles of one logical drawing without retaining every page
  // in memory when the caller streams a long Interaction.
  let latest: { index?: number; view: TextView } | undefined;
  const viewFor = (index?: number) => {
    if (!latest || latest.index !== index) latest = { index, view: picture.draw(index) };
    return latest.view;
  };

  const result = (view: TextView, viewport?: CellViewport, page?: TextPage): TextRenderResult => {
    const output = view.canvas.output(viewport);
    const warnings: Diagnostic[] = view.canvas.reflowed.size ? [{
      severity: 'warning', code: 'terminal-reflow', path: '$',
      message: `${view.canvas.reflowed.size} captions moved to adjacent free terminal rows to preserve their text.`,
      hint: 'Cell output approximates fine geometry; SVG/PNG/PDF retain the original caption placement.',
    }] : [];
    return {
      ...output, format, width: output.columns, height: output.rows, mimeType: 'text/plain; charset=utf-8',
      units: 'terminal cells', model: structuredClone(diagram), diagnostics: [...structuredClone(diagnostics), ...warnings],
      ...(report && { diagnosticReport: structuredClone(report) }),
      ...(page && { page }),
    };
  };
  return {
    count,
    whole: () => result(viewFor()),
    page(number: number) {
      if (!Number.isSafeInteger(number) || number < 1 || number > count)
        throw new RangeError(`Page must be a whole number from 1 through ${count}.`);
      const index = Math.floor((number - 1) / tiles);
      const tile = (number - 1) % tiles;
      const column = Math.floor(tile / rows), row = tile % rows;
      const view = viewFor(picture.logicalCount ? index : undefined);
      const bounds = view.viewport;
      const grid = planExportPages(bounds.width, bounds.height, { columns, rows });
      const viewport = {
        x: bounds.x + column * grid.cellWidth, y: bounds.y + row * grid.cellHeight,
        width: grid.cellWidth, height: grid.cellHeight,
      };
      const page: TextPage = { number, count, column, row, ...(picture.logicalCount && {
        logical: { number: index + 1, count: picture.logicalCount, ...(view.title && { title: view.title }) },
      }) };
      return result(view, viewport, page);
    },
  };
}

export async function renderText(input: unknown, options: TextRenderOptions = {}): Promise<TextRenderResult> {
  return (await prepareTextScene(input, options)).whole();
}

export async function renderTextPage(input: unknown, number: number, options: TextRenderOptions = {}): Promise<TextRenderResult> {
  return (await prepareTextScene(input, options)).page(number);
}

export async function* iterateTextPages(input: unknown, options: TextRenderOptions = {}): AsyncGenerator<TextRenderResult> {
  const scene = await prepareTextScene(input, options);
  for (let number = 1; number <= scene.count; number++) yield scene.page(number);
}

export async function renderTextPages(
  input: unknown, options: TextRenderOptions & { maxPages?: number } = {},
): Promise<TextRenderResult[]> {
  const maximum = options.maxPages ?? 256;
  if (!Number.isSafeInteger(maximum) || maximum < 1) throw new RangeError('maxPages must be a positive safe integer.');
  const scene = await prepareTextScene(input, options);
  if (scene.count > maximum) throw new RangeError(
    `Text export has ${scene.count} pages, above maxPages ${maximum}. Stream iterateTextPages or select renderTextPage.`,
  );
  return Array.from({ length: scene.count }, (_, index) => scene.page(index + 1));
}


export type TextDocumentExportOptions = Omit<DocumentExportOptions, 'format'> & TextRenderOptions;
export type TextDocumentRenderResult = TextRenderResult & {
  sourceDocument: SourceDocumentIdentity;
  artifact: DocumentArtifact;
};

async function* renderTextPlan(plan: DocumentExportPlan, options: TextDocumentExportOptions): AsyncGenerator<TextDocumentRenderResult> {
  plan.preflight();
  let active: { id: string; scene: Awaited<ReturnType<typeof prepareTextScene>> } | undefined;
  for (const { sourceDocument, artifact, page } of plan.descriptors()) {
    const { id } = sourceDocument;
    if (active?.id !== id) {
      active = { id, scene: await prepareTextScene(plan.entry(id).diagram, options) };
    }
    const rendered = page === undefined ? active.scene.whole() : active.scene.page(page);
    yield { ...rendered, sourceDocument, artifact };
  }
}

export async function* iterateTextDocumentExports(
  input: unknown, options: TextDocumentExportOptions = {},
): AsyncGenerator<TextDocumentRenderResult> {
  yield* renderTextPlan(planDocumentExports(input, { ...options, format: options.format ?? 'utxt' }), options);
}

export async function renderTextDocuments(
  input: unknown, options: TextDocumentExportOptions & { maxExports?: number } = {},
): Promise<TextDocumentRenderResult[]> {
  const plan = planDocumentExports(input, { ...options, format: options.format ?? 'utxt' });
  const count = options.page === undefined ? plan.count : 1;
  const maximum = options.maxExports ?? 256;
  if (!Number.isSafeInteger(maximum) || maximum < 1) throw new RangeError('maxExports must be a positive safe integer.');
  if (count > maximum) throw new RangeError(
    `Text document set has ${count} outputs, above maxExports ${maximum}. Stream iterateTextDocumentExports or select a document/page.`,
  );
  const outputs: TextDocumentRenderResult[] = [];
  for await (const output of renderTextPlan(plan, options)) outputs.push(output);
  return outputs;
}
