import { DOMParser, XMLSerializer, type Element } from '@xmldom/xmldom';
import type { Hyperlink } from '../hyperlinks.js';

const svgNamespace = 'http://www.w3.org/2000/svg';
const linkable = new Set(['path', 'rect', 'circle', 'ellipse', 'polyline', 'polygon', 'line', 'text', 'image', 'use']);

/** SVG 2 §16.2 defines outgoing anchors. Bind measured primitives in
 * place so an explicit inline anchor keeps its own target and SVG
 * transforms continue to apply to each linked primitive.
 * https://www.w3.org/TR/SVG2/linking.html#Links */
export function linkOwnedSvg(body: string, { href, tooltip }: Hyperlink, target = '_top'): string {
  const document = new DOMParser().parseFromString(`<svg xmlns="${svgNamespace}"><g data-hyperlink="element">${body}</g></svg>`, 'image/svg+xml');
  const group = document.documentElement!.firstChild as Element;
  const children = (element: Element) => Array.from(element.childNodes).filter(node => node.nodeType === 1) as Element[];
  const visit = (element: Element): void => {
    if (element.localName === 'a' || element.getAttribute('data-inline-tooltip') === 'true') return;
    // A visibility glyph is a single paint surface. Keep its metadata and
    // all of its fill and outline primitives under the same owner anchor.
    const visibilityGlyph = element.localName === 'g' &&
      (element.hasAttribute('data-visibility-icon') || element.hasAttribute('data-mandatory-icon'));
    // A Timing heading can wrap into multiple rows. Give the complete
    // caption one owner link unless an inline span already owns a link
    // or tooltip. Keep the inline targets independent under SVG 2 §16.2.
    // https://www.w3.org/TR/SVG2/linking.html#Links
    const trackHeading = element.hasAttribute('data-timing-track-heading') &&
      !Array.from(element.getElementsByTagName('*')).some(child =>
        child.localName === 'a' || child.hasAttribute('data-inline-tooltip'));
    if (!visibilityGlyph && !trackHeading && !linkable.has(element.localName ?? '')) {
      for (const child of children(element)) visit(child);
      return;
    }
    const anchor = document.createElementNS(svgNamespace, 'a');
    anchor.setAttribute('data-hyperlink-origin', 'owner');
    if (href) {
      anchor.setAttribute('href', href);
      anchor.setAttribute('target', target);
    }
    if (tooltip !== undefined) {
      const title = document.createElementNS(svgNamespace, 'title');
      title.appendChild(document.createTextNode(tooltip));
      anchor.appendChild(title);
    }
    element.parentNode!.replaceChild(anchor, element);
    anchor.appendChild(element);
  };
  for (const child of children(group)) visit(child);
  return new XMLSerializer().serializeToString(group);
}
