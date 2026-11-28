import { svgToPng } from './png.js';
import { svgPhysicalViewport } from './svg-viewport.js';

export const exportFormats = ['svg', 'png', 'scxml', 'xmi'] as const;
export type ExportFormat = typeof exportFormats[number];

export function encodeSvgExport(svg: string, format: Extract<ExportFormat, 'svg' | 'png'>, scale = 1) {
  if (format === 'svg') return { data: svg, mimeType: 'image/svg+xml', ...svgPhysicalViewport(svg) };
  const data = svgToPng(svg, { scale });
  return { data, mimeType: 'image/png', width: data.readUInt32BE(16), height: data.readUInt32BE(20) };
}
