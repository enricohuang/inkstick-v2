import type { Element } from '@xmldom/xmldom';
import { supportedHyperlinkTarget } from '../hyperlinks.js';
import { svgBundledFont, svgFontFamily } from './svg-fonts.js';
import {
  children, compose, identity, readStaticSvg, svgLength, svgStyle, svgTransform, svgViewport, translate,
  type Box, type Matrix, type SvgStyle,
} from './svg-scene.js';
import { intersectBoxes, pathBounds, rectangle, svgShape, unionBoxes, type Segment } from './svg-path.js';
import { registeredSvgFonts, type EmbeddedFace } from './font-resources.js';

export interface SvgLinkArea {
  href?: string;
  title?: string;
  label: string;
  box: Box;
}

interface Link extends Omit<SvgLinkArea, 'box'> {
  owner: Element | string;
  order: number;
  priority: number;
}
interface Region { link: Link; box: Box; preferred: boolean }
interface Context {
  matrix: Matrix;
  width: number;
  height: number;
  clip: Box;
  style: SvgStyle;
  owner?: { element: Element; depth: number };
  column?: string;
  link?: Link;
  instance?: { width: number; height: number };
}

const omitted = new Set(['defs', 'style', 'metadata', 'title', 'desc', 'script', 'clipPath']);
const containers = new Set(['svg', 'g', 'a', 'symbol']);
function textBounds(element: Element, { matrix, style }: Context, fonts: ReadonlyMap<string, EmbeddedFace>): Box | undefined {
  if (children(element).length) throw new Error('Image maps need explicit measured text rows. Split nested SVG text into rows.');
  const caption = element.textContent ?? '';
  const size = svgLength(style['font-size'], 16);
  if (!caption || size <= 0) return;
  const family = svgFontFamily(style['font-family']);
  const font = fonts.get(family)?.font ?? svgBundledFont(family);
  if (!font) throw new Error(`Image map text needs a bundled or registered snapshot font: ${family}`);
  const scale = size / font.unitsPerEm;
  const width = font.layout(caption).positions.reduce((total, position) => total + position.xAdvance, 0) * scale;
  const anchor = style['text-anchor'];
  const left = svgLength(style.x, 0) - (anchor === 'middle' ? width / 2 : anchor === 'end' ? width : 0);
  const baseline = svgLength(style.y, 0);
  const skew = style['font-style'] === 'italic' ? -Math.tan(Math.PI / 15) : 0;
  // Font advances include internal spaces. Match the face and baseline used
  // to measure and draw the caption so its full span can receive input.
  return pathBounds(rectangle(left, baseline - font.ascent * scale, width, (font.ascent - font.descent) * scale),
    compose(matrix, [1, 0, skew, 1, -skew * baseline, 0]));
}

function clipBox(context: Context, local: Segment[] | undefined, ids: ReadonlyMap<string, Element>): Box | undefined {
  const value = context.style['clip-path'];
  if (!value || value === 'none') return context.clip;
  const id = /^url\(\s*["']?#([^\s)'" ]+)["']?\s*\)$/.exec(value)?.[1];
  const clip = id && ids.get(id);
  if (!clip || clip.localName !== 'clipPath') throw new Error('Image map clips must reference a local clipPath.');
  let transform = context.matrix;
  // CSS Masking Level 1 §6.1 defines objectBoundingBox as a transform into
  // the owning shape's local coordinates before the scene transform.
  // https://www.w3.org/TR/css-masking-1/#ClipPathElement
  if (clip.getAttribute('clipPathUnits') === 'objectBoundingBox') {
    const box = local && pathBounds(local);
    if (!box) throw new Error('Object-bounding image map clips require an explicit shape.');
    transform = compose(transform, [box.width, 0, 0, box.height, box.x, box.y]);
  }
  transform = compose(transform, svgTransform(clip.getAttribute('transform') ?? ''));
  let bounds: Box | undefined;
  for (const child of children(clip)) {
    const path = svgShape(child, context);
    if (!path) throw new Error('Image map clips need explicit static geometry.');
    bounds = unionBoxes(bounds, pathBounds(path, compose(transform, svgTransform(child.getAttribute('transform') ?? ''))));
  }
  return bounds && intersectBoxes(context.clip, bounds);
}

function measureViewport(element: Element, context: Context, root: Element, view: { width: number; height: number }): Context | undefined {
  const { style } = context;
  const width = element === root ? view.width : context.instance?.width ?? svgLength(style.width, context.width, context.width);
  const height = element === root ? view.height : context.instance?.height ?? svgLength(style.height, context.height, context.height);
  if (width <= 0 || height <= 0) return;
  const x = svgLength(style.x, 0, context.width), y = svgLength(style.y, 0, context.height);
  let clip = context.clip;
  if (element !== root && style.overflow !== 'visible') {
    const area = pathBounds(rectangle(x, y, width, height), context.matrix)!;
    clip = intersectBoxes(clip, area);
  }
  const viewport = svgViewport(element, width, height);
  return { ...context, clip, instance: undefined, width: viewport.width, height: viewport.height,
    matrix: compose(context.matrix, compose(translate(x, y), viewport.matrix)) };
}

/** SVG 2 §16.2 supplies links and the HTML image-map processing model uses
 * the first matching area. A specific caption must precede its owning shape.
 * https://html.spec.whatwg.org/multipage/image-maps.html#processing-model */
export function svgLinkAreas(svg: string, view: { width: number; height: number }): SvgLinkArea[] {
  const root = readStaticSvg(svg);
  const fonts = registeredSvgFonts(root);
  const ids = new Map<string, Element>();
  for (const element of [root, ...Array.from(root.getElementsByTagName('*'))]) {
    if (element.hasAttribute('id')) ids.set(element.getAttribute('id')!, element);
    if (element.localName === 'style' && (element.textContent ?? '').replace(/@font-face\s*\{[^{}]*\}/g, '').trim())
      throw new Error('Image map SVG styles need explicit measured attributes. Arbitrary CSS selectors are unsupported.');
  }
  const active = new Set<Element>();
  const regions = new Map<Element | string, Map<string, Region>>();
  let visits = 0, order = 0, count = 0;

  function capture(box: Box | undefined, context: Context, preferred: boolean): void {
    const link = context.link;
    if (!box || !link) return;
    const clipped = intersectBoxes(box, context.clip);
    if (clipped.width <= 0 || clipped.height <= 0) return;
    const key = JSON.stringify([link.href, link.title]);
    let bucket = regions.get(link.owner);
    if (!bucket) { bucket = new Map(); regions.set(link.owner, bucket); }
    const prior = bucket.get(key);
    if (!prior) {
      if (++count > 100_000) throw new RangeError('Image maps exceed 100000 link regions. Export pages.');
      bucket.set(key, { link: { ...link }, box: clipped, preferred });
      return;
    }
    if (preferred && !prior.preferred) prior.box = clipped;
    else if (preferred === prior.preferred) prior.box = unionBoxes(prior.box, clipped)!;
    prior.preferred ||= preferred;
    prior.link.order = Math.max(prior.link.order, link.order);
    prior.link.label ||= link.label;
  }

  function visit(element: Element, parent: Context, depth: number, fromUse = false): void {
    if (++visits > 800_000 || depth > 128) throw new RangeError('Image map scene exceeds 800000 visits or 128 resource levels.');
    if (active.has(element)) throw new Error('Image map scene contains a cyclic local reference.');
    const name = element.localName ?? '';
    if (omitted.has(name) || (name === 'symbol' && !fromUse) || element.hasAttribute('data-svg-floating-header') ||
      element.hasAttribute('data-svg-pin') || element.getAttribute('data-shadow') === 'true') return;
    const style = svgStyle(element, parent.style);
    if (style.display === 'none') return;
    const matrix = compose(parent.matrix, svgTransform(element.getAttribute('transform') ?? ''));
    if (Math.abs(matrix[0] * matrix[3] - matrix[1] * matrix[2]) < 1e-14) return;
    let context: Context = { ...parent, style, matrix };
    if (element.getAttribute('data-hyperlink') === 'element') context.owner = { element, depth };
    const lifeline = element.getAttribute('data-participant') || element.getAttribute('data-footbox');
    if (lifeline) context.column = lifeline;
    else if (['data-node', 'data-edge', 'data-track'].some(key => element.hasAttribute(key))) context.column = undefined;
    if (name === 'svg' || name === 'symbol') {
      const scoped = measureViewport(element, context, root, view);
      if (!scoped) return;
      context = scoped;
    }
    if (name === 'a' || element.getAttribute('data-inline-tooltip') === 'true') {
      const href = element.getAttribute('href') || element.getAttribute('xlink:href') || undefined;
      if (href && !supportedHyperlinkTarget(href)) throw new Error('Image map links need supported passive URLs.');
      const title = children(element).find(child => child.localName === 'title')?.textContent ?? undefined;
      const owned = element.getAttribute('data-hyperlink-origin') === 'owner';
      const column = owned ? context.column : undefined;
      context.link = { href, title, order: order++, owner: column ?? (owned ? context.owner?.element ?? element : element),
        priority: column !== undefined ? -1 : owned ? context.owner?.depth ?? depth : depth,
        label: Array.from(element.getElementsByTagName('text')).map(text => text.textContent ?? '').join(' ').trim() };
    }
    if (style.visibility === 'hidden' && !containers.has(name)) return;
    const local = svgShape(element, context);
    const clip = clipBox(context, local, ids);
    if (!clip || !clip.width || !clip.height) return;
    context.clip = clip;
    active.add(element);
    try {
      if (name === 'use') {
        const href = element.getAttribute('href') || element.getAttribute('xlink:href') || '';
        const target = href.startsWith('#') && ids.get(href.slice(1));
        if (!target) throw new Error('Image map use references must resolve inside the SVG.');
        const x = svgLength(style.x, 0, context.width), y = svgLength(style.y, 0, context.height);
        const moved = compose(context.matrix, translate(x, y));
        const instance = target.localName === 'symbol' || target.localName === 'svg' ? {
          width: svgLength(style.width, context.width, context.width), height: svgLength(style.height, context.height, context.height),
        } : undefined;
        visit(target, { ...context, matrix: moved, instance }, depth + 1, true);
      } else if (containers.has(name)) {
        for (const child of children(element)) visit(child, context, depth + 1);
      } else {
        let box = name === 'text' ? textBounds(element, context, fonts) : local && pathBounds(local, context.matrix);
        if (name === 'image') {
          const { width, height } = context;
          box = pathBounds(rectangle(svgLength(style.x, 0, width), svgLength(style.y, 0, height),
            svgLength(style.width, 0, width), svgLength(style.height, 0, height)), context.matrix);
        }
        if (box && style.stroke && style.stroke !== 'none') {
          const [a, b, c, d] = context.matrix;
          const pad = svgLength(style['stroke-width'], 1) * Math.max(Math.hypot(a, b), Math.hypot(c, d)) / 2;
          box = { x: box.x - pad, y: box.y - pad, width: box.width + 2 * pad, height: box.height + 2 * pad };
        }
        capture(box, context, element.getAttribute('data-link-hit-area') === 'true');
      }
    } finally {
      active.delete(element);
    }
  }

  visit(root, { ...view, matrix: identity, style: {}, clip: { x: 0, y: 0, ...view } }, 0);
  return [...regions.values()].flatMap(bucket => [...bucket.values()])
    .sort((a, b) => b.link.priority - a.link.priority || Number(a.preferred) - Number(b.preferred) || b.link.order - a.link.order)
    .map(({ link: { href, title, label }, box }) => ({ href, title, label, box }));
}
