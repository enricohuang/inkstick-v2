import { svgPhysicalViewport } from './svg-viewport.js';

export function svgExportPixels(svg: string) {
  const { width: svgWidth, height: svgHeight } = svgPhysicalViewport(svg);
  const dpi = Number(svg.match(/<svg\b[^>]*\sdata-export-dpi="([^"]+)"/)?.[1] ?? 96);
  return { svgWidth, svgHeight, dpi };
}

export function svgPrintViewport(svg: string, format: 'EPS' | 'PDF' | 'LaTeX', maximum: number) {
  const { svgWidth, svgHeight, dpi } = svgExportPixels(svg);
  const width = svgWidth * 72 / dpi, height = svgHeight * 72 / dpi;
  if (![dpi, width, height].every(value => Number.isFinite(value) && value > 0) || width > maximum || height > maximum) {
    const units = format === 'LaTeX' ? 'big points' : 'points';
    throw new RangeError(`${format} pages need positive finite dimensions up to ${maximum} ${units} per side. Use page tiles or reduce the model export scale.`);
  }
  return { width, height, dpi, svgWidth, svgHeight };
}
