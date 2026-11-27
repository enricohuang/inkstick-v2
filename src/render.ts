import { GraphBuilder, SequenceBuilder } from './builder.js';
import type { Diagnostic } from './diagnostics.js';
import type { RenderOptions, RendererName } from './render/backend.js';
import { renderGraph, type DocumentLayout, type GraphLayout } from './render/graph.js';
import { parseDiagram } from './compile.js';

export interface RenderResult {
  svg: string;
  width: number;
  height: number;
  renderer: RendererName;
  diagnostics: Diagnostic[];
  layout: GraphLayout;
  document: DocumentLayout;
}

export async function render(input: unknown, options: RenderOptions = {}): Promise<RenderResult> {
  const diagram = input instanceof GraphBuilder || input instanceof SequenceBuilder ? input.build() : parseDiagram(input);
  if (diagram.type === 'sequence') throw new RangeError('SVG rendering currently supports Class diagrams.');
  return { ...await renderGraph(diagram, options), renderer: options.renderer ?? 'inkstick', diagnostics: [] };
}

export async function renderSvg(input: unknown, options: RenderOptions = {}): Promise<string> {
  return (await render(input, options)).svg;
}
