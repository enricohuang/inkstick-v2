import { fileURLToPath } from 'node:url';
import { Resvg } from '@resvg/resvg-js';
import { excalifontPath, fontPath } from './text.js';
import { svgPhysicalViewport } from './svg-viewport.js';

export function svgToPng(svg: string, options: { scale?: number } = {}): Buffer {
  const scale = options.scale ?? 1;
  if (!Number.isFinite(scale) || scale <= 0 || scale > 8) {
    throw new RangeError('PNG scale must be greater than 0 and at most 8.');
  }
  const { width, height } = svgPhysicalViewport(svg);
  // Bound the allocation before handing off to the rasterizer.
  const pixels = Math.ceil(width * scale) * Math.ceil(height * scale);
  if (!(width > 0 && height > 0 && pixels <= 64_000_000)) {
    throw new RangeError('PNG export is limited to 64 million pixels. Use SVG or a smaller scale.');
  }
  return Buffer.from(new Resvg(svg, {
    // SVG uses the same font bytes in its embedded face. Disable fallback to
    // system fonts so headless machines produce the same measured glyphs.
    font: { fontFiles: [fileURLToPath(fontPath), fileURLToPath(excalifontPath)], loadSystemFonts: false, defaultFontFamily: 'Kalam' },
    fitTo: { mode: 'zoom', value: scale },
  }).render().asPng());
}
