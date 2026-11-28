import { XMLSerializer, type Element } from '@xmldom/xmldom';
import { supportedHyperlinkTarget } from '../hyperlinks.js';
import { children, readStaticSvg, svgNumbers, svgStyle } from './svg-scene.js';
import type { PdfViewport } from './pdf.js';
import { preparePdfImages } from './pdf-media.js';
import { pdfPaintAttribute } from './pdf-paints.js';
import type { PdfTextLayers } from './pdf-text.js';
import { registeredSvgFontNotices, registeredSvgFonts } from './font-resources.js';

const usesFontRules = /@font-face\s*\{[^{}]*\}/g;
const serializer = new XMLSerializer();

/** SVG-to-PDFKit consumes a static drawing. Check local references and
 * strip the exported stylesheet after registering the identical font bytes.
 * https://github.com/alafr/SVG-to-PDFKit#supported-features */
export function pdfScene(svg: string, viewport: PdfViewport, textLayers: PdfTextLayers) {
  const root = readStaticSvg(svg);
  const fonts = registeredSvgFonts(root);
  const fontNotices = registeredSvgFontNotices(root, fonts);
  preparePdfImages(root);
  textLayers.validate(root);
  const direct = children(root);
  const title = direct.find(element => element.localName === 'title')?.textContent ?? undefined;
  const description = direct.find(element => element.localName === 'desc')?.textContent ?? undefined;
  const ids = new Map<string, Element>();
  for (const element of [root, ...Array.from(root.getElementsByTagName('*'))]) {
    if (element.hasAttribute('id')) ids.set(element.getAttribute('id')!, element);
    if (element.localName === 'a') {
      const href = element.getAttribute('href') || element.getAttribute('xlink:href');
      if (href && !supportedHyperlinkTarget(href)) throw new Error('PDF hyperlinks need supported passive URLs.');
    }
    if (element.localName === 'filter')
      throw new Error('PDF does not support SVG filter in the diagram scene. Use a static image resource for effects.');
    for (const attr of Array.from(element.attributes)) attr.value = pdfPaintAttribute(attr.localName ?? attr.name, attr.value);
    if (element.localName === 'style') {
      if ((element.textContent ?? '').replace(usesFontRules, '').trim())
        throw new Error('PDF styles need explicit SVG attributes and static font resources.');
      element.parentNode?.removeChild(element);
    }
    if (['metadata', 'script', 'title', 'desc'].includes(element.localName ?? '')) element.parentNode?.removeChild(element);
  }
  validateReferences(root, ids);
  const { width, height, svgWidth, svgHeight, dpi } = viewport;
  // Convert pixels to physical points in the outer viewport while preserving
  // the SVG body and its measured text positions. ISO 32000-1:2008 §8.3.2.
  if (!root.hasAttribute('viewBox')) root.setAttribute('viewBox', `0 0 ${svgWidth} ${svgHeight}`);
  root.setAttribute('width', String(width));
  root.setAttribute('height', String(height));
  if (!root.hasAttribute('font-family')) root.setAttribute('font-family', 'Kalam');
  textLayers.prepare(root);
  if (root.hasAttribute('data-page-number') && direct.some(element => element.localName === 'svg')) {
    // A physical page shell clips source SVG. Convert only its lengths to
    // points so the converter retains precision at small physical scales.
    root.setAttribute('viewBox', `0 0 ${width} ${height}`);
    for (const element of direct) scaleShell(element, 72 / dpi);
  }
  const geometry = svgNumbers(root.getAttribute('viewBox') ?? '');
  if (geometry.length !== 4 || geometry[2]! <= 0 || geometry[3]! <= 0)
    throw new Error('PDF needs a finite SVG viewBox with positive dimensions.');
  if (width / geometry[2]! < 0.000001 || height / geometry[3]! < 0.000001)
    throw new RangeError('PDF scale falls below coordinate precision. Increase the model export scale.');
  return { svg: serializer.serializeToString(root), title, description, fonts, fontNotices };
}

function scaleShell(element: Element, scale: number): void {
  for (const name of ['x', 'y', 'width', 'height', 'rx', 'ry', 'stroke-width']) {
    const value = element.getAttribute(name);
    if (!value || value.endsWith('%')) continue;
    const points = Number(value) * scale;
    if (!Number.isFinite(points)) throw new Error('PDF page shell has invalid physical geometry.');
    element.setAttribute(name, String(points));
    if (name === 'stroke-width' && points > 0 && points < 0.000001) element.setAttribute('stroke', 'none');
  }
  if (element.localName === 'svg') return;
  for (const child of children(element)) scaleShell(child, scale);
}

function validateReferences(root: Element, ids: ReadonlyMap<string, Element>): void {
  const stack = new Set<Element>();
  const checkedDepth = new Map<Element, number>();
  let count = 0;
  const visit = (element: Element, depth: number): void => {
    if (++count > 800_000 || depth > 128) throw new RangeError('PDF scene exceeds 800000 visits or 128 resource levels.');
    if (stack.has(element)) throw new Error('PDF SVG contains a cyclic resource reference.');
    const checked = checkedDepth.get(element);
    if (checked !== undefined && checked >= depth) return;
    stack.add(element);
    try {
      const style = svgStyle(element, {});
      const href = style.href || style['xlink:href'];
      const targets = ['clip-path', 'mask', 'fill', 'stroke', 'filter'].flatMap(key => {
        const ref = style[key]?.match(/^url\(\s*["']?#([^\s)'" ]+)["']?\s*\)$/)?.[1];
        return ref ? [ref] : [];
      });
      if (href && ['use', 'linearGradient', 'radialGradient', 'pattern'].includes(element.localName ?? '')) {
        if (!href.startsWith('#')) throw new Error('PDF SVG use and paint references must be local.');
        targets.push(href.slice(1));
      }
      for (const id of targets) {
        const target = ids.get(id);
        if (!target) throw new Error(`PDF SVG reference "${id}" was not found.`);
        visit(target, depth + 1);
      }
      for (const child of children(element)) visit(child, depth + 1);
      checkedDepth.set(element, depth);
    } finally { stack.delete(element); }
  };
  visit(root, 0);
}
