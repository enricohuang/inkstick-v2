import { imageMapMimeType, svgToImageMap } from './image-map.js';
import { svgToPng } from './png.js';
import { svgPhysicalViewport } from './svg-viewport.js';
import { textExportFormats, type TextExportFormat } from './terminal-canvas.js';

const svgExportFormats = ['svg', 'png', 'map'] as const;
type SvgExportFormat = typeof svgExportFormats[number];
export const exportFormats = [...svgExportFormats, 'scxml', 'xmi', ...textExportFormats] as const;
export type ExportFormat = typeof exportFormats[number];

export function isTextExportFormat(format: string | undefined): format is TextExportFormat {
  return format === 'atxt' || format === 'utxt';
}

export function isSvgExportFormat(format: string): format is SvgExportFormat {
  return (svgExportFormats as readonly string[]).includes(format);
}

export function encodeSvgExport(svg: string, format: SvgExportFormat, scale = 1) {
  if (format === 'svg') return { data: svg, mimeType: 'image/svg+xml', ...svgPhysicalViewport(svg) };
  if (format === 'map') {
    const { map, ...imageMap } = svgToImageMap(svg, { scale });
    const { width, height } = imageMap;
    return { data: map, mimeType: imageMapMimeType, imageMap, width, height };
  }
  const data = svgToPng(svg, { scale });
  return { data, mimeType: 'image/png', width: data.readUInt32BE(16), height: data.readUInt32BE(20) };
}
