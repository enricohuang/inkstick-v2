import { svgToPng } from './png.js';
import { svgPhysicalViewport } from './svg-viewport.js';
import { textExportFormats, type TextExportFormat } from './terminal-canvas.js';

export const exportFormats = ['svg', 'png', 'scxml', 'xmi', ...textExportFormats] as const;
export type ExportFormat = typeof exportFormats[number];

export function isTextExportFormat(format: string | undefined): format is TextExportFormat {
  return format === 'atxt' || format === 'utxt';
}

export function encodeSvgExport(svg: string, format: Extract<ExportFormat, 'svg' | 'png'>, scale = 1) {
  if (format === 'svg') return { data: svg, mimeType: 'image/svg+xml', ...svgPhysicalViewport(svg) };
  const data = svgToPng(svg, { scale });
  return { data, mimeType: 'image/png', width: data.readUInt32BE(16), height: data.readUInt32BE(20) };
}
