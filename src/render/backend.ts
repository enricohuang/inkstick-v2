import { inkstickTextMetrics, type TextMetrics } from './text.js';

export const rendererNames = ['inkstick'] as const;
export type RendererName = typeof rendererNames[number];

export interface RenderOptions {
  renderer?: RendererName;
}

export interface RenderingBackend {
  readonly id: RendererName;
  readonly text: TextMetrics;
  readonly strokeWidth: number;
}

export function getRenderingBackend(name: RendererName = 'inkstick'): RenderingBackend {
  if (name !== 'inkstick') throw new RangeError(`Unknown renderer "${name}". Use inkstick.`);
  return { id: name, text: inkstickTextMetrics(), strokeWidth: 1.6 };
}
