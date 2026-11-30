import type { Element } from '@xmldom/xmldom';
import { maxImageBytes } from '../image-metadata.js';
import { subdiagramLimits } from '../subdiagrams.js';
import { readStaticSvg } from './svg-scene.js';

export function preparedSvgImages(root: Element): Element[] {
  return Array.from(root.getElementsByTagName('image')).filter(image => image.hasAttribute('data-subdiagram-definition'));
}

// Embedded SVG can contain its own reference tree. Check each level before
// giving a rasterizer bytes, with the same local-resource rules as the root.
export function readEmbeddedSvgs(root: Element, transport: string): ReadonlyMap<Element, Element> {
  const documents = new Map<Element, Element>();
  // A prepared diagram can own an additional, independent SVG asset chain.
  const limit = 8 + (preparedSvgImages(root).length ? subdiagramLimits.depth : 0);
  let bytes = 0;
  const verify = (document: Element, depth: number): void => {
    if (depth > limit) throw new RangeError(`${transport} embedded SVG images may nest at most ${limit === 8 ? 'eight' : limit} levels.`);
    for (const image of Array.from(document.getElementsByTagName('image'))) {
      const href = image.getAttribute('href') || image.getAttribute('xlink:href') || '';
      if (!/^data:image\/svg\+xml;base64,/i.test(href)) continue;
      const resource = Buffer.from(href.slice(href.indexOf(',') + 1), 'base64');
      bytes += resource.length;
      if (bytes > maxImageBytes) throw new RangeError(`${transport} embedded SVG image resources exceed 128 million decoded bytes.`);
      const nested = readStaticSvg(resource.toString('utf8'));
      documents.set(image, nested);
      verify(nested, depth + 1);
    }
  };
  verify(root, 0);
  return documents;
}

function localTargets(element: Element, ids: ReadonlyMap<string, Element>): Element[] {
  const targets: Element[] = [];
  const resolve = (reference: string) => {
    const target = ids.get(reference);
    if (!target) throw new Error('Vector scene references must resolve locally.');
    targets.push(target);
  };
  for (const attribute of Array.from(element.attributes)) {
    for (const match of attribute.value.matchAll(/url\(\s*["']?#([^\s)'" ]+)/gi)) resolve(match[1]!);
  }
  if (element.localName !== 'a' && element.localName !== 'image') {
    const href = element.getAttribute('href') ?? element.getAttribute('xlink:href');
    if (href?.startsWith('#')) resolve(href.slice(1));
    else if (href !== null || element.localName === 'use') throw new Error('Vector scene references must resolve locally.');
  }
  return targets;
}

// A renderer may flatten an entire branch without otherwise visiting its
// descendants. Validate the reference graph first, including unused defs.
export function svgLocalResources(root: Element): ReadonlyMap<string, Element> {
  const ids = new Map<string, Element>();
  for (const element of [root, ...Array.from(root.getElementsByTagName('*'))]) {
    const id = element.getAttribute('id');
    if (id) ids.set(id, element);
  }
  const active = new Set<Element>();
  const done = new Set<Element>();
  function check(element: Element, depth: number): void {
    if (depth > 128) throw new RangeError('Vector references exceed 128 resource levels.');
    if (active.has(element)) throw new Error('Vector scene contains a cyclic local reference.');
    if (done.has(element)) return;
    active.add(element);
    for (const node of Array.from(element.childNodes)) if (node.nodeType === 1) check(node as Element, depth + 1);
    for (const target of localTargets(element, ids)) check(target, depth + 1);
    active.delete(element);
    done.add(element);
  }
  check(root, 0);
  return ids;
}
