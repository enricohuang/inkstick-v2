import { Resvg } from '@resvg/resvg-js';
import type { Element } from '@xmldom/xmldom';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';
import { maxImageBytes } from '../image-metadata.js';
import { postscriptOperands as operands } from './postscript.js';
import { intersectBoxes, unionBoxes } from './svg-path.js';
import { readStaticSvg, type Box } from './svg-scene.js';
import { materializeSvgDimensions } from './svg-viewport.js';
import { excalifontPath, fontPath, monoFontPath } from './text.js';

// Embedded SVG can contain its own reference tree. Check each level before
// giving a rasterizer bytes, with the same local-resource rules as the root.
export function readEmbeddedEpsSvgs(root: Element): ReadonlyMap<Element, Element> {
  const documents = new Map<Element, Element>();
  let bytes = 0;
  const verify = (document: Element, depth: number): void => {
    if (depth > 8) throw new RangeError('EPS embedded SVG images may nest at most eight levels.');
    for (const image of Array.from(document.getElementsByTagName('image'))) {
      const href = image.getAttribute('href') || image.getAttribute('xlink:href') || '';
      if (!/^data:image\/svg\+xml;base64,/i.test(href)) continue;
      const resource = Buffer.from(href.slice(href.indexOf(',') + 1), 'base64');
      bytes += resource.length;
      if (bytes > maxImageBytes) throw new RangeError('EPS embedded SVG image resources exceed 128 million decoded bytes.');
      const nested = readStaticSvg(resource.toString('utf8'));
      documents.set(image, nested);
      verify(nested, depth + 1);
    }
  };
  verify(root, 0);
  return documents;
}

function merged(boxes: readonly Box[], viewport: Box): Box[] {
  const result: Box[] = [];
  for (const source of boxes) {
    let box = intersectBoxes(source, viewport);
    if (box.width <= 0 || box.height <= 0) continue;
    for (let index = 0; index < result.length;) {
      const prior = result[index]!;
      const intersection = intersectBoxes(prior, box);
      if (intersection.width === 0 || intersection.height === 0) { index++; continue; }
      box = unionBoxes(prior, box)!;
      result.splice(index, 1);
      index = 0;
    }
    if (result.length === 4000) throw new RangeError('EPS compositing exceeds 4000 areas. Use fewer translucent resources.');
    result.push(box);
  }
  return result;
}

/** PostScript Language Reference, 3rd ed., §4.10 and §8.2 (image).
 * Composite complex regions from the final scene once, including any
 * intersecting earlier and later ink, then place them over the native paths.
 * Paper is opaque white and SVG pixel rows begin at the upper left.
 * https://www.adobe.com/jp/print/postscript/pdfs/PLRM.pdf */
export function epsRasterPatches(svg: string, view: { width: number; height: number }, boxes: readonly Box[], scale: number): string[] {
  const regions = merged(boxes, { x: 0, y: 0, ...view });
  if (!regions.length) return [];
  if (Math.ceil(view.width * scale) * Math.ceil(view.height * scale) > 64_000_000)
    throw new RangeError('EPS compositing exceeds 64 million raster pixels. Use page tiles or reduce rasterScale.');
  const image = new Resvg(materializeSvgDimensions(svg), {
    fitTo: { mode: 'zoom', value: scale },
    font: { loadSystemFonts: false, defaultFontFamily: 'Kalam', fontFiles: [fontPath, excalifontPath, monoFontPath].map(file => fileURLToPath(file)) },
  }).render();
  const pixels = image.pixels;
  return regions.flatMap(box => {
    const x = Math.max(0, Math.floor(box.x * scale)), y = Math.max(0, Math.floor(box.y * scale));
    const width = Math.min(image.width, Math.ceil((box.x + box.width) * scale)) - x;
    const height = Math.min(image.height, Math.ceil((box.y + box.height) * scale)) - y;
    if (width <= 0 || height <= 0) return [];
    const rgb = Buffer.allocUnsafe(3 * width * height);
    for (let row = 0; row < height; row++) {
      for (let col = 0; col < width; col++) {
        const source = ((y + row) * image.width + x + col) * 4;
        const destination = (row * width + col) * 3;
        const white = 255 - pixels[source + 3]!;
        // Resvg's RGBA buffer is already premultiplied. Adding the uncovered
        // white directly avoids applying the source alpha a second time.
        for (let channel = 0; channel < 3; channel++) rgb[destination + channel] = Math.min(255, pixels[source + channel]! + white);
      }
    }
    const hex = deflateSync(rgb).toString('hex').match(/.{1,120}/g)?.join('\n') ?? '';
    return [[
      'gsave', `${operands([x / scale, y / scale])} translate ${operands([width / scale, height / scale])} scale`,
      '/DeviceRGB setcolorspace',
      `<< /ImageType 1 /Width ${width} /Height ${height} /BitsPerComponent 8 /Decode [0 1 0 1 0 1]`,
      `/ImageMatrix [${width} 0 0 ${height} 0 0] /DataSource currentfile /ASCIIHexDecode filter /FlateDecode filter >> image`,
      hex + '>', 'grestore',
    ].join('\n')];
  });
}
