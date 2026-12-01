import type { BackgroundPaint, Diagram } from '../model.js';
import type { RenderOptions, RenderingBackend } from './backend.js';
import { BrailleCanvas } from './braille-canvas.js';
import { Canvas } from './canvas.js';

export function diagramDrawingSurface(diagram: Diagram, options: RenderOptions, backend: RenderingBackend, background?: BackgroundPaint) {
  if (options.pngPresentation === 'braille') return new BrailleCanvas(diagram.textFormat);
  return new Canvas(backend, diagram.seed, background, diagram.linkOptions);
}
