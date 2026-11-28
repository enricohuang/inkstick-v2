import { GraphBuilder, SequenceBuilder, TimingBuilder } from '../builder.js';
import { render, type RenderResult } from '../render.js';
import type { RenderOptions } from './backend.js';
import { iterateDocumentExports, type DocumentExportOptions, type DocumentRenderResult } from './document-exports.js';
import type { ExcalidrawOptions, ExcalidrawResult } from './excalidraw-file.js';
import { svgToExcalidraw } from './excalidraw-scene.js';
import { drawingExportOptions } from './export-format.js';

export type ExcalidrawRenderResult = RenderResult & ExcalidrawResult;

export async function renderExcalidraw(input: unknown, options: RenderOptions & ExcalidrawOptions = {}): Promise<ExcalidrawRenderResult> {
  const image = await render(input, drawingExportOptions('excalidraw', options));
  return { ...image, ...svgToExcalidraw(image.svg, options) };
}

export async function* iterateExcalidrawDocuments(
  input: unknown, options: DocumentExportOptions & ExcalidrawOptions = {},
): AsyncGenerator<DocumentRenderResult & ExcalidrawResult> {
  const source = input instanceof GraphBuilder || input instanceof SequenceBuilder || input instanceof TimingBuilder ? input.build() : input;
  for await (const image of iterateDocumentExports(source, { ...options, format: 'excalidraw' }))
    yield { ...image, ...svgToExcalidraw(image.svg, options) };
}
