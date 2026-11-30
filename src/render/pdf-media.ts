import { Resvg } from '@resvg/resvg-js';
import { XMLSerializer, type Element } from '@xmldom/xmldom';
import { fileURLToPath } from 'node:url';
import { children, readStaticSvg, svgLength } from './svg-scene.js';
import { excalifontPath, fontPath, monoFontPath } from './text.js';
import { cjkFontPaths } from './cjk-fonts.js';
import { prepareSubdiagramImagePixels } from './subdiagram-pixels.js';

const svgNamespace = 'http://www.w3.org/2000/svg';
const media = /^data:image\/(png|jpeg|svg\+xml);base64,([a-z0-9+/]+={0,2})$/i;
const raster = /^data:image\/(?:png|jpeg);base64,[a-z0-9+/]+={0,2}$/i;
const serializer = new XMLSerializer();
const fontFiles = [fontPath, excalifontPath, monoFontPath].map(file => fileURLToPath(file));

export function pdfImageSnapshot(href: string): string {
  if (!raster.test(href)) throw new Error('PDF image loading needs an embedded PNG or JPEG snapshot.');
  return href;
}

function verifyImageContext(svg: Element): void {
  const elements = [svg, ...Array.from(svg.getElementsByTagName('*'))];
  if (elements.length > 200_000) throw new RangeError('PDF SVG image exceeds 200000 elements.');
  for (const element of elements) {
    const href = element.getAttribute('href') || element.getAttribute('xlink:href');
    if (href && !/^#[^\s]+$/.test(href)) throw new Error('PDF SVG image references must stay inside the resource.');
    if (element.localName === 'style' && /@(?:font-face|import)|expression\s*\(|\\/i.test(element.textContent ?? ''))
      throw new Error('PDF SVG image contexts cannot import CSS or fonts.');
  }
  const checkDepth = (node: Element, depth: number): void => {
    if (depth > 128) throw new RangeError('PDF SVG image nesting exceeds 128 levels.');
    for (const child of children(node)) checkDepth(child, depth + 1);
  };
  checkDepth(svg, 0);
}

function prefixIds(svg: Element, reserved: Set<string>, prefixFor: (ids: string[]) => string): void {
  const elements = [svg, ...Array.from(svg.getElementsByTagName('*'))];
  const names = elements.flatMap(element => element.hasAttribute('id') ? [element.getAttribute('id')!] : []);
  const prefix = prefixFor(names);
  const lookup = new Map(names.map(name => [name, prefix + name]));
  for (const id of lookup.values()) reserved.add(id);
  const rewrite = (value: string) => value.replace(/url\(\s*["']?#([^\s)'" ]+)["']?\s*\)/g, (entry, id: string) =>
    lookup.has(id) ? `url(#${lookup.get(id)})` : entry);
  for (const element of elements) {
    if (element.hasAttribute('id')) element.setAttribute('id', lookup.get(element.getAttribute('id')!)!);
    for (const attr of Array.from(element.attributes)) {
      const href = attr.value.startsWith('#') ? lookup.get(attr.value.slice(1)) : undefined;
      attr.value = attr.localName === 'href' && href ? '#' + href : rewrite(attr.value);
    }
  }
}

/** SVG 2 §12.3. A simple embedded drawing keeps its own user-space
 * viewport and resource identifiers. Effects are composited only inside
 * the embedded region, at the image's authored size.
 * https://www.w3.org/TR/SVG2/embedded.html#ImageElement */
export function preparePdfImages(root: Element): void {
  prepareSubdiagramImagePixels(root, 2);
  const document = root.ownerDocument!;
  const ids = new Set([root, ...Array.from(root.getElementsByTagName('*'))].flatMap(element =>
    element.hasAttribute('id') ? [element.getAttribute('id')!] : []));
  let counter = 0;
  let rasterPixels = 0;
  let decodedBytes = 0;
  for (const image of Array.from(root.getElementsByTagName('image'))) {
    const href = image.getAttribute('href') || image.getAttribute('xlink:href') || '';
    const matched = media.exec(href);
    if (!matched) throw new Error('PDF images must be embedded PNG, JPEG or static SVG snapshots.');
    if (matched[1]!.toLowerCase() !== 'svg+xml') continue;
    const encoded = matched[2]!;
    if (encoded.length > Math.ceil(4_000_000 / 3) * 4) throw new RangeError('PDF SVG image exceeds four million bytes.');
    const bytes = Buffer.from(encoded, 'base64');
    if (bytes.length > 4_000_000 || bytes.toString('base64') !== encoded)
      throw new Error('PDF SVG image needs bounded canonical Base64.');
    if ((decodedBytes += bytes.length) > 128_000_000) throw new RangeError('PDF embedded SVG images exceed 128 million bytes.');
    const inner = readStaticSvg(bytes.toString('utf8'));
    verifyImageContext(inner);
    const size = ['width', 'height'].map(key => image.getAttribute(key));
    const needsReader = ['filter', 'mask', 'style'].some(tag => inner.getElementsByTagName(tag).length);
    if (needsReader) {
      const [width, height] = size.map(value => Number(value));
      const pixels = Math.ceil(width!) * Math.ceil(height!);
      if (!(width! > 0 && height! > 0 && Number.isFinite(pixels) && pixels <= 1_000_000) ||
        (rasterPixels += pixels) > 16_000_000) throw new RangeError('Filtered PDF image resources exceed the pixel budget.');
      if (!inner.hasAttribute('viewBox')) {
        const intrinsicWidth = svgLength(inner.getAttribute('width') ?? undefined, width!);
        const intrinsicHeight = svgLength(inner.getAttribute('height') ?? undefined, height!);
        if (intrinsicWidth > 0 && intrinsicHeight > 0) inner.setAttribute('viewBox', `0 0 ${intrinsicWidth} ${intrinsicHeight}`);
      }
      inner.setAttribute('width', String(width));
      inner.setAttribute('height', String(height));
      const preserve = image.getAttribute('preserveAspectRatio');
      if (preserve) inner.setAttribute('preserveAspectRatio', preserve);
      const drawing = serializer.serializeToString(inner);
      const png = Buffer.from(new Resvg(drawing, { font:{loadSystemFonts:false,fontFiles:[...fontFiles,...cjkFontPaths(drawing)]} }).render().asPng());
      image.setAttribute('href', 'data:image/png;base64,' + png.toString('base64'));
      image.removeAttribute('xlink:href');
    } else {
      prefixIds(inner, ids, names => {
        let prefix: string;
        do { prefix = `inkstick-pdf-resource-${++counter}-`; } while (names.some(name => ids.has(prefix + name)));
        return prefix;
      });
      if (!inner.hasAttribute('viewBox')) {
        const width = svgLength(inner.getAttribute('width') ?? undefined, Number(size[0]));
        const height = svgLength(inner.getAttribute('height') ?? undefined, Number(size[1]));
        if (width > 0 && height > 0) inner.setAttribute('viewBox', `0 0 ${width} ${height}`);
      }
      const wrapper = document.createElementNS(svgNamespace, 'g');
      const viewportKeys = ['x', 'y', 'width', 'height', 'preserveAspectRatio'];
      for (const attr of Array.from(image.attributes))
        if (attr.localName !== 'href' && !viewportKeys.includes(attr.name)) wrapper.setAttribute(attr.name, attr.value);
      const embedded = document.importNode(inner, true) as Element;
      for (const key of viewportKeys) {
        const value = image.getAttribute(key);
        if (value) embedded.setAttribute(key, value);
      }
      wrapper.appendChild(embedded);
      image.parentNode!.replaceChild(wrapper, image);
    }
  }
}
