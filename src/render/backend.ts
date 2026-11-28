import type { TextFormat } from '../model.js';
import type { PreprocessOptions } from '../preprocess/types.js';
import type { Options } from 'roughjs/bin/core.js';
import { excalidrawTextMetrics, inkstickTextMetrics, type TextMetrics } from './text.js';
import { generateRoughOptions } from './vendor/excalidraw.js';
import { richTextMetrics } from './rich-layout.js';

export const rendererNames = ['inkstick', 'excalidraw'] as const;
export type RendererName = typeof rendererNames[number];

export interface RenderOptions {
  renderer?: RendererName;
  metadata?: boolean;
  preprocess?: PreprocessOptions;
}

export interface PrimitiveGeometry {
  type: 'rectangle' | 'ellipse' | 'polygon' | 'line' | 'path';
  width: number;
  height: number;
  rounded?: boolean;
}

export interface RenderingBackend {
  readonly id: RendererName;
  readonly text: TextMetrics;
  readonly ink: string;
  readonly strokeWidth: number;
  roughOptions(input: Options, geometry: PrimitiveGeometry): Options;
}

export function getRenderingBackend(name: RendererName = 'inkstick', format: TextFormat = 'plain'): RenderingBackend {
  const formatText = (text: TextMetrics) => format === 'creole' ? richTextMetrics(text) : text;
  if (name === 'excalidraw') {
    return {
      id: name,
      text: formatText(excalidrawTextMetrics()),
      ink: '#1e1e1e',
      strokeWidth: 2,
      roughOptions: (input, geometry) => generateRoughOptions(geometry, input),
    };
  }
  if (name === 'inkstick') {
    return { id: name, text: formatText(inkstickTextMetrics()), ink: '#263449', strokeWidth: 1.6, roughOptions: input => input };
  }
  throw new RangeError(`Unknown renderer "${name}". Use ${rendererNames.join(' or ')}.`);
}
