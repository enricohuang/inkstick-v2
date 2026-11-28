import { svgEpsViewport, svgToEps } from './eps.js';
import { svgPdfViewport, svgToPdf } from './pdf.js';
import { imageMapMimeType, svgToImageMap } from './image-map.js';
import { latexMimeType, svgToLatex } from './latex.js';
import { svgToVdx } from './vdx.js';
import { svgToPng } from './png.js';
import { svgPhysicalViewport } from './svg-viewport.js';
import { textExportFormats, type TextExportFormat } from './terminal-canvas.js';
import { excalidrawMimeType } from './excalidraw-file.js';
import { svgToExcalidraw } from './excalidraw-scene.js';
import type { RenderOptions } from './backend.js';

const svgExportFormats = ['svg', 'png', 'map', 'pdf', 'eps', 'eps:text', 'vdx', 'excalidraw', 'latex', 'latex:nopreamble'] as const;
type SvgExportFormat = typeof svgExportFormats[number];
export const exportFormats = [...svgExportFormats, 'scxml', 'xmi', 'html', ...textExportFormats] as const;
export type ExportFormat = typeof exportFormats[number];
// PlantUML EPS Support, https://plantuml.com/eps, names the outline and
// selectable modes eps and eps:text. They share one physical extension.
export const exportExtension = (format: string) => isLatexExportFormat(format) ? 'tex' : format === 'eps:text' ? 'eps' : format;

export function isLatexExportFormat(format: string): format is 'latex' | 'latex:nopreamble' {
  return format === 'latex' || format === 'latex:nopreamble';
}

export function isEpsExportFormat(format: string): format is 'eps' | 'eps:text' {
  return format === 'eps' || format === 'eps:text';
}

export function isPrintExportFormat(format: string): format is 'eps' | 'eps:text' | 'pdf' | 'vdx' | 'latex' | 'latex:nopreamble' {
  return format === 'pdf' || format === 'vdx' || isEpsExportFormat(format) || isLatexExportFormat(format);
}

export function isTextExportFormat(format: string | undefined): format is TextExportFormat {
  return format === 'atxt' || format === 'utxt';
}

export function isSvgExportFormat(format: string): format is SvgExportFormat {
  return (svgExportFormats as readonly string[]).includes(format);
}

/** Native editor text uses Excalifont metrics. Scene files also carry
 * the authored model by default so it survives edits to drawing elements. */
export function drawingExportOptions(format: string | undefined, options: RenderOptions): RenderOptions {
  if (format !== 'excalidraw') return options;
  return { ...options, renderer: options.renderer ?? 'excalidraw', metadata: options.metadata ?? true };
}

export async function encodeSvgExport(svg: string, format: SvgExportFormat, scale = 1) {
  if (format === 'svg') return { data: svg, mimeType: 'image/svg+xml', ...svgPhysicalViewport(svg) };
  if (format === 'excalidraw') {
    const { scene, json, sidecar, width, height } = svgToExcalidraw(svg);
    return { data: json, mimeType: excalidrawMimeType, width, height, scene: {
      elementCount: scene.elements.length,
      editableTextCount: scene.elements.filter(element => element.type === 'text').length,
      mediaCount: scene.elements.filter(element => element.type === 'image').length,
      fallbacks: sidecar.fallbacks,
    } };
  }
  if (format === 'map') {
    const { map, ...imageMap } = svgToImageMap(svg, { scale });
    const { width, height } = imageMap;
    return { data: map, mimeType: imageMapMimeType, imageMap, width, height };
  }
  if (format === 'pdf') {
    const { width, height, units } = svgPdfViewport(svg);
    return { data: await svgToPdf(svg), mimeType: 'application/pdf', width, height, outputUnits: units };
  }
  if (format === 'vdx') {
    const { xml, width, height, units, mimeType, shapeCount, pathCount, glyphCount, linkCount, fallbacks } = svgToVdx(svg);
    return { data: xml, mimeType, width, height, outputUnits: units, vdx: {
      shapeCount, pathCount, glyphCount, linkCount, fallbacks,
    } };
  }
  if (isLatexExportFormat(format)) {
    const { tex, units, width, height, assets, fallbacks, pathCount, glyphCount, linkCount } =
      svgToLatex(svg, { preamble: format === 'latex' });
    return { data: tex, outputUnits: units, mimeType: latexMimeType, width, height, assets,
      latex: { pathCount, glyphCount, linkCount, fallbacks, assets: assets.map(asset => asset.path) } };
  }
  if (isEpsExportFormat(format)) {
    const { width, height, units } = svgEpsViewport(svg);
    const data = svgToEps(svg, { text: format === 'eps:text' ? 'selectable' : 'outlines' });
    return { data, mimeType: 'application/postscript', width, height, outputUnits: units };
  }
  const data = svgToPng(svg, { scale });
  return { data, mimeType: 'image/png', width: data.readUInt32BE(16), height: data.readUInt32BE(20) };
}
