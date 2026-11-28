import { GraphBuilder, SequenceBuilder, TimingBuilder } from './builder.js';
import { DiagramError, type Diagnostic } from './diagnostics.js';
import type { RenderOptions, RendererName } from './render/backend.js';
import { renderGraph, type GraphLayout } from './render/graph.js';
import { renderSequence, type SequenceLayout } from './render/sequence.js';
import { renderTiming, type TimingLayout } from './render/timing.js';
import type { DocumentLayout } from './render/document.js';
import { validate } from './compile.js';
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
}

export async function render(input: unknown, options: RenderOptions = {}): Promise<RenderResult> {
  const source = input instanceof GraphBuilder || input instanceof SequenceBuilder || input instanceof TimingBuilder ? input.build() : input;
  const { ok, diagram, diagnostics } = validate(source);
  if (!ok || !diagram) throw new DiagramError(diagnostics);
  const image = diagram.type === 'sequence' ? renderSequence(diagram, options)
    : diagram.type === 'timing' ? renderTiming(diagram, options) : await renderGraph(diagram, options);
  return { ...sizeExport(image, diagram.exportOptions), renderer: options.renderer ?? 'inkstick', diagnostics };
}

export async function renderSvg(input: unknown, options: RenderOptions = {}): Promise<string> {
  return (await render(input, options)).svg;
}

export async function renderPng(input: unknown, options: RenderOptions & { scale?: number } = {}): Promise<Buffer> {
  return svgToPng(await renderSvg(input, options), options);
}
