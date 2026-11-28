import { XMLSerializer, type Element } from '@xmldom/xmldom';
import type PDFKit from 'pdfkit';
import { children, svgLength, svgResourceStyle, svgStyle, type SvgStyle } from './svg-scene.js';
import { svgFontFamily } from './svg-fonts.js';

const prefix = '__InkstickPdfDecoration';
const namespace = 'http://www.w3.org/2000/svg';
const serialization = new XMLSerializer();
const textElements = new Set(['text', 'tspan', 'textPath', 'a']);

interface FontHandle {
  id: string;
  ref: (...args: unknown[]) => unknown;
  encode: (...args: unknown[]) => unknown;
}
type FontDocument = PDFKit.PDFDocument & { _font: FontHandle };

function setPresentation(element: Element, property: string, value: string): void {
  element.setAttribute(property, value);
  const css = element.getAttribute('style');
  if (css) element.setAttribute('style', css.split(';').filter(entry => entry.split(':', 1)[0]!.trim() !== property).join(';'));
}

/** ISO 32000-1:2008 §14.9.4. Mark decorative glyph paint with empty
 * replacement text. The real glyph program stays shared, including its
 * subset and advance widths. This adapter addresses the pinned PDFKit
 * font-selection boundary for SVG-to-PDFKit.
 * https://opensource.adobe.com/dc-acrobat-sdk-docs/standards/pdfstandards/pdf/PDF32000_2008.pdf */
export class PdfTextLayers {
  private readonly aliases = new Map<string, string>();
  private readonly byFace = new Map<string, string>();

  constructor(document: PDFKit.PDFDocument) {
    const select = document.font.bind(document);
    const emit = document.addContent.bind(document);
    const handles = new Map<string, FontHandle>();
    let marked = false;
    document.font = ((source: Parameters<PDFKit.PDFDocument['font']>[0], faceOrSize?: string | number, size?: number) => {
      const underlying = typeof source === 'string' ? this.aliases.get(source) : undefined;
      if (typeof faceOrSize === 'string') select(underlying ?? source, faceOrSize, size);
      else select(underlying ?? source, faceOrSize);
      if (!underlying) return document;
      const fontDocument = document as FontDocument;
      const face = fontDocument._font;
      let handle = handles.get(face.id);
      if (!handle) {
        handle = Object.create(face) as FontHandle;
        handle.id = face.id + prefix;
        handle.ref = face.ref.bind(face);
        handle.encode = face.encode.bind(face);
        handles.set(face.id, handle);
      }
      fontDocument._font = handle;
      return document;
    }) as typeof document.font;
    document.addContent = (data: unknown) => {
      if (typeof data === 'string' && /^\/F\d+__InkstickPdfDecoration\s/.test(data)) {
        if (marked) throw new Error('PDF decorative text scopes must not overlap.');
        emit('/Span << /ActualText () >> BDC');
        marked = true;
      } else if (data === 'ET' && marked) {
        emit('EMC');
        marked = false;
      }
      return emit(data);
    };
  }

  actualFamily(name: string): string {
    return this.aliases.get(name) ?? name;
  }

  validate(root: Element): void {
    for (const element of [root, ...Array.from(root.getElementsByTagName('*'))]) {
      if (svgFontFamily(element.getAttribute('font-family') ?? '').startsWith(prefix) ||
        /font-family\s*:\s*['"]?__InkstickPdfDecoration/i.test(element.getAttribute('style') ?? '') ||
        (element.localName === 'style' && /font-family\s*:\s*['"]?__InkstickPdfDecoration/i.test(element.textContent ?? '')))
        throw new Error('PDF input cannot name a private decorative font resource.');
    }
  }

  prepare(root: Element): void {
    for (const node of Array.from(root.getElementsByTagName('text'))) {
      const parent = node.parentNode;
      if (!parent || parent.nodeType !== 1) continue;
      const inherited = svgResourceStyle(parent as Element);
      const paint = svgStyle(node, inherited);
      const repeated = duplicateFill(node);
      const hasStroke = paint.stroke && paint.stroke !== 'none' && svgLength(paint['stroke-width'], 1) > 0 && svgLength(paint['stroke-opacity'], 1) > 0;
      const isFilled = paint.fill !== 'none' && svgLength(paint['fill-opacity'], 1) > 0;
      if (paint['paint-order']?.trimStart().startsWith('stroke') && hasStroke && isFilled) {
        const halo = node.cloneNode(true) as Element;
        for (const element of [halo, ...Array.from(halo.getElementsByTagName('*'))]) {
          setPresentation(element, 'fill', 'none');
          element.removeAttribute('id');
        }
        this.decorate(halo, inherited);
        if (repeated) this.decorate(node, inherited);
        for (const element of [node, ...Array.from(node.getElementsByTagName('*'))]) setPresentation(element, 'stroke', 'none');
        const id = node.getAttribute('id');
        if (id) {
          const wrapper = node.ownerDocument!.createElementNS(namespace, 'g');
          wrapper.setAttribute('id', id);
          node.removeAttribute('id');
          parent.replaceChild(wrapper, node);
          wrapper.appendChild(halo);
          wrapper.appendChild(node);
        } else parent.insertBefore(halo, node);
      }
    }
  }

  private decorate(element: Element, inherited: SvgStyle): void {
    const paint = svgStyle(element, inherited);
    if (textElements.has(element.localName ?? '')) {
      const family = svgFontFamily(paint['font-family']);
      let alias = this.byFace.get(family);
      if (!alias) {
        alias = prefix + (this.byFace.size + 1);
        this.byFace.set(family, alias);
        this.aliases.set(alias, family);
      }
      setPresentation(element, 'font-family', alias);
    }
    for (const child of children(element)) this.decorate(child, paint);
  }
}

// The explicit generated rich text wrapper distinguishes repeated paint
// from authored captions that happen to share wording and position.
function duplicateFill(element: Element): boolean {
  let rich = false;
  for (let parent = element.parentNode; parent?.nodeType === 1; parent = parent.parentNode) {
    if ((parent as Element).getAttribute('data-rich-text') === 'true') { rich = true; break; }
  }
  if (!rich) return false;
  let sibling = element.nextSibling;
  while (sibling && sibling.nodeType !== 1) sibling = sibling.nextSibling;
  if (!sibling || (sibling as Element).localName !== 'text') return false;
  const signature = (source: Element) => {
    const copy = source.cloneNode(true) as Element;
    for (const node of [copy, ...Array.from(copy.getElementsByTagName('*'))]) {
      for (const attr of Array.from(node.attributes)) {
        if (/^(?:paint-order|stroke(?:-.*)?)$/.test(attr.name)) node.removeAttributeNode(attr);
      }
      const css = node.getAttribute('style');
      if (css) node.setAttribute('style', css.split(';').filter(value => !/^\s*(?:paint-order|stroke(?:-[\w-]+)?)\s*:/.test(value)).join(';'));
    }
    return serialization.serializeToString(copy);
  };
  return signature(element) === signature(sibling as Element);
}
