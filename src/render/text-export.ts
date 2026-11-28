import { GraphBuilder, SequenceBuilder, TimingBuilder } from '../builder.js';
import { validate } from '../compile.js';
import { DiagramError, type Diagnostic } from '../diagnostics.js';
import type { Diagram } from '../model.js';
import type { RenderOptions } from './backend.js';
import { documentLayout } from './document.js';
import { paintGraph, placeGraph } from './graph.js';
import { paintSequence, placeSequence } from './sequence.js';
import { measureTiming, paintTiming } from './timing.js';
import { TerminalCanvas, terminalMetrics, textExportFormats, type TextExportFormat } from './terminal-canvas.js';

export { textExportFormats, type TextExportFormat } from './terminal-canvas.js';

export interface TextRenderOptions extends RenderOptions {
  format?: TextExportFormat;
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
}

export async function renderText(input: unknown, options: TextRenderOptions = {}): Promise<TextRenderResult> {
  const format = options.format ?? 'utxt';
  if (!textExportFormats.includes(format)) throw new RangeError('Text export format must be atxt or utxt.');
  const source = input instanceof GraphBuilder || input instanceof SequenceBuilder || input instanceof TimingBuilder ? input.build() : input;
  const { ok, diagram, diagnostics, logs } = validate(source, options.preprocess);
  if (!ok || !diagram) throw new DiagramError(diagnostics, logs);
  const canvas = new TerminalCanvas(format);
  if (diagram.type === 'sequence') {
    const layout = placeSequence(diagram, terminalMetrics);
    const document = documentLayout(diagram, layout, terminalMetrics);
    paintSequence(diagram, layout, document, canvas, terminalMetrics);
  } else if (diagram.type === 'timing') {
    const layout = measureTiming(diagram, terminalMetrics);
    const document = documentLayout(diagram, layout, terminalMetrics);
    paintTiming(diagram, layout, document, canvas);
  } else {
    const layout = await placeGraph(diagram, terminalMetrics);
    const document = documentLayout(diagram, layout, terminalMetrics);
    paintGraph(diagram, layout, document, canvas);
  }
  const output = canvas.output();
  const warnings: Diagnostic[] = canvas.reflowed.size ? [{
    severity: 'warning', code: 'terminal-reflow', path: '$',
    message: `${canvas.reflowed.size} captions moved to adjacent free terminal rows to preserve their text.`,
    hint: 'Cell output approximates fine geometry; SVG/PNG/PDF retain the original caption placement.',
  }] : [];
  return {
    ...output, format, width: output.columns, height: output.rows, mimeType: 'text/plain; charset=utf-8',
    units: 'terminal cells', model: diagram, diagnostics: [...diagnostics, ...warnings],
  };
}
