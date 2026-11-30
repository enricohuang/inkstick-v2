import { Resvg } from '@resvg/resvg-js';
import { XMLSerializer, type Element } from '@xmldom/xmldom';
import { fileURLToPath } from 'node:url';
import { cjkFontPaths } from './cjk-fonts.js';
import { withRegisteredFontFiles } from './font-resources.js';
import { preparedSvgImages, readEmbeddedSvgs } from './svg-embedded.js';
import { readStaticSvg } from './svg-scene.js';
import { materializeSvgDimensions, svgPhysicalViewport } from './svg-viewport.js';
import { fontPath, excalifontPath, monoFontPath } from './text.js';

const serialize = new XMLSerializer();
const fonts = [fontPath, excalifontPath, monoFontPath].map(path => fileURLToPath(path));
const maxSide = 8192;
const maxImagePixels = 16_000_000;
const maxWorkPixels = 64_000_000;

/** SVG 2 §12.3 keeps the child image in its own viewport. A native
 * rasterizer may stop loading the child's own embedded artwork in that
 * context. Render only those child views bottom-up as pixel snapshots.
 * Simple child views keep their isolated vectors for print transports.
 * https://www.w3.org/TR/SVG2/embedded.html#ImageElement */
export function prepareSubdiagramImagePixels(root: Element, density = 1): boolean {
  const children = preparedSvgImages(root);
  if (!children.length) return false;
  const resources = readEmbeddedSvgs(root, 'Embedded diagram drawing');
  let pixels = 0;
  let changed = false;

  function prepare(image: Element, targetDensity: number): boolean {
    const source = resources.get(image);
    const nested = source && Array.from(source.getElementsByTagName('image'));
    if (!source || !nested?.length) return false;
    const { width, height } = svgPhysicalViewport(serialize.serializeToString(source));
    const scale = Math.max((Number(image.getAttribute('width')) || width) / width,
      (Number(image.getAttribute('height')) || height) / height) * targetDensity;
    const zoom = Math.min(Math.max(scale, 1 / Math.min(width, height)), maxSide / Math.max(width, height),
      Math.sqrt((maxImagePixels - maxSide * 2) / (width * height)));
    const count = Math.ceil(width * zoom) * Math.ceil(height * zoom);
    if (!(zoom > 0 && Number.isFinite(zoom) && count <= maxImagePixels) || (pixels += count) > maxWorkPixels)
      throw new RangeError('Embedded diagram drawing exceeds the pixel budget. Reduce child dimensions or export scale.');
    for (const inner of nested) prepare(inner, zoom);
    const drawing = materializeSvgDimensions(serialize.serializeToString(source));
    const uri = withRegisteredFontFiles(drawing, files => {
      const raster = new Resvg(drawing, {
        font: { fontFiles: [...fonts, ...cjkFontPaths(drawing), ...files], loadSystemFonts: false, defaultFontFamily: 'Kalam' },
        fitTo: { mode: 'zoom', value: zoom },
      }).render();
      return 'data:image/png;base64,' + Buffer.from(raster.asPng()).toString('base64');
    });
    image.removeAttribute('xlink:href');
    image.setAttribute('href', uri);
    return true;
  }

  for (const child of children) if (prepare(child, density)) changed = true;
  return changed;
}

export function svgWithSubdiagramPixels(svg: string, density: number): string {
  if (!svg.includes('data-subdiagram-definition=')) return svg;
  const root = readStaticSvg(svg);
  return prepareSubdiagramImagePixels(root, density) ? serialize.serializeToString(root) : svg;
}
