import { DOMParser, type Element } from '@xmldom/xmldom';
import { colorHex } from '../colors.js';
import { maxImageBytes } from '../image-metadata.js';
import { isBrowserStyle } from './svg-browser-style.js';
import { selectSvgAppearance } from './svg-appearance.js';

export type Matrix = [number, number, number, number, number, number];
export type Box = { x: number; y: number; width: number; height: number };
export type Point = [number, number];
export type SvgStyle = Record<string, string>;
export const identity: Matrix = [1, 0, 0, 1, 0, 0];
const namespace = 'http://www.w3.org/2000/svg';
export const children = (element: Element): Element[] =>
  Array.from(element.childNodes).filter((node): node is Element => node.nodeType === 1);

export function finite(value: number): number {
  if (!Number.isFinite(value) || Math.abs(value) > 1e9)
    throw new RangeError('Scene geometry needs finite coordinates within 1e9.');
  return value;
}

export function svgTokens(value: string, commands = false): string[] {
  const pattern = commands ? /[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?|[a-z]/gi
    : /[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi;
  const tokens: string[] = [];
  let end = 0;
  for (const match of value.matchAll(pattern)) {
    if (!/^[\s,]*$/.test(value.slice(end, match.index))) throw new Error('Malformed SVG scene geometry.');
    if (tokens.length === 2_000_000) throw new RangeError('SVG scene geometry exceeds 2000000 tokens.');
    tokens.push(match[0]);
    end = match.index + match[0].length;
  }
  if (!/^[\s,]*$/.test(value.slice(end))) throw new Error('Malformed SVG scene geometry.');
  return tokens;
}

export function svgNumbers(value: string): number[] {
  return svgTokens(value).map(token => finite(Number(token)));
}

export function compose(a: Matrix, b: Matrix): Matrix {
  return [a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1],
    a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3],
    a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5]].map(finite) as Matrix;
}

export const translate = (x: number, y: number): Matrix => [1, 0, 0, 1, x, y];
export const apply = ([x, y]: Point, [a, b, c, d, e, f]: Matrix): Point =>
  [finite(a * x + c * y + e), finite(b * x + d * y + f)];

// SVG 2 §§8.5–8.8, https://www.w3.org/TR/SVG2/coords.html.
// ViewBox scaling and transforms map scene units into the actual PNG viewport.
export function svgTransform(value: string): Matrix {
  let result = identity;
  let end = 0;
  for (const match of value.matchAll(/([a-z]+)\s*\(([^)]*)\)/gi)) {
    if (!/^[\s,]*$/.test(value.slice(end, match.index))) throw new Error('Malformed SVG scene transform.');
    end = match.index + match[0].length;
    const kind = match[1];
    const values = svgNumbers(match[2]!);
    const [a = 0, b = 0, c = 0] = values;
    const tangent = Math.tan(a * Math.PI / 180);
    let next: Matrix;
    if (kind === 'matrix' && values.length === 6) next = values as Matrix;
    else if (kind === 'translate' && (values.length === 1 || values.length === 2)) next = translate(a, b);
    else if (kind === 'scale' && (values.length === 1 || values.length === 2)) next = [a, 0, 0, values[1] ?? a, 0, 0];
    else if (kind === 'rotate' && (values.length === 1 || values.length === 3)) {
      const cosine = Math.cos(a * Math.PI / 180);
      const sine = Math.sin(a * Math.PI / 180);
      next = compose(translate(b, c), compose([cosine, sine, -sine, cosine, 0, 0], translate(-b, -c)));
    } else if (kind === 'skewX' && values.length === 1) next = [1, 0, tangent, 1, 0, 0];
    else if (kind === 'skewY' && values.length === 1) next = [1, tangent, 0, 1, 0, 0];
    else throw new Error(`Unsupported or malformed SVG scene transform ${kind}.`);
    result = compose(result, next);
  }
  if (!/^[\s,]*$/.test(value.slice(end))) throw new Error('Malformed SVG scene transform.');
  return result;
}

export function svgViewport(element: Element, width: number, height: number) {
  const view = svgNumbers(element.getAttribute('viewBox') ?? '');
  if (!view.length) return { matrix: identity, width, height };
  const [x, y, w, h] = view as [number, number, number, number];
  if (view.length !== 4 || w <= 0 || h <= 0) throw new Error('Malformed SVG scene viewBox.');
  const [align, mode] = (element.getAttribute('preserveAspectRatio') ?? 'xMidYMid meet').trim().split(/\s+/);
  let sx = width / w;
  let sy = height / h;
  let dx = 0;
  let dy = 0;
  if (align !== 'none') {
    sx = sy = mode === 'slice' ? Math.max(sx, sy) : Math.min(sx, sy);
    dx = (width - w * sx) * (align?.includes('xMax') ? 1 : align?.includes('xMid') ? 0.5 : 0);
    dy = (height - h * sy) * (align?.includes('YMax') ? 1 : align?.includes('YMid') ? 0.5 : 0);
  }
  return { matrix: [sx, 0, 0, sy, dx - x * sx, dy - y * sy] as Matrix, width: w, height: h };
}

const inheritedStyle = ['fill', 'fill-rule', 'fill-opacity', 'stroke', 'stroke-opacity', 'stroke-width', 'stroke-dasharray',
  'stroke-dashoffset', 'stroke-linecap', 'stroke-linejoin', 'stroke-miterlimit', 'visibility', 'color', 'font-family',
  'font-size', 'font-style', 'font-weight', 'text-decoration', 'text-anchor', 'clip-rule', 'paint-order'];

export function svgStyle(element: Element, parent: SvgStyle): SvgStyle {
  const result: SvgStyle = {};
  for (const key of inheritedStyle) if (parent[key] !== undefined) result[key] = parent[key];
  for (const attribute of Array.from(element.attributes)) result[attribute.name] = attribute.value;
  for (const entry of (element.getAttribute('style') ?? '').split(';')) {
    const colon = entry.indexOf(':');
    if (colon > 0) result[entry.slice(0, colon).trim()] = entry.slice(colon + 1).trim();
  }
  return result;
}

export function svgResourceStyle(element: Element): SvgStyle {
  const parents: Element[] = [];
  for (let current: Element | null = element; current; current = current.parentNode?.nodeType === 1 ? current.parentNode as Element : null) {
    if (parents.length === 128) throw new RangeError('SVG resource styles exceed 128 resource levels.');
    parents.unshift(current);
  }
  return parents.reduce((style, node) => svgStyle(node, style), {});
}

// CSS Color 4 §5.2 includes the compact RGBA hexadecimal spelling.
export function svgColorHex(value: string): string | undefined {
  const paint = value.trim();
  return /^#[a-f0-9]{4}$/i.test(paint) ? '#' + [...paint.slice(1)].map(digit => digit.repeat(2)).join('') : colorHex(paint);
}

export function svgLength(value: string | undefined, fallback: number, reference = 1): number {
  if (!value) return fallback;
  return finite(value.endsWith('%') ? Number(value.slice(0, -1)) * reference / 100 : Number(value.replace(/px$/, '')));
}

export function readStaticSvg(source: string): Element {
  if (Buffer.byteLength(source) > maxImageBytes) throw new RangeError('Scene SVG input exceeds 128 million bytes.');
  if (/<!DOCTYPE|<!ENTITY/i.test(source)) throw new Error('Scene SVG cannot contain document types or entities.');
  const document = new DOMParser({ onError: (_level, message) => { throw new Error(`Malformed scene SVG: ${message}`); } })
    .parseFromString(source, 'image/svg+xml');
  const root = document.documentElement;
  if (!root || root.localName !== 'svg' || root.namespaceURI !== namespace)
    throw new Error('Scene input needs a complete SVG in the SVG namespace.');
  selectSvgAppearance(root);
  for (const element of [root, ...Array.from(root.getElementsByTagName('*'))]) {
    if (element.namespaceURI !== namespace || ['foreignObject', 'animate', 'animateMotion', 'animateTransform', 'set', 'feImage'].includes(element.localName ?? ''))
      throw new Error('Scene input needs static SVG.');
    for (const attribute of Array.from(element.attributes)) {
      if (/^on/i.test(attribute.localName ?? '') || attribute.localName === 'base')
        throw new Error('Scene SVG cannot contain event handlers or base overrides.');
      if (attribute.localName === 'href' && element.localName !== 'a' && !attribute.value.startsWith('#') &&
        !/^data:image\/(?:svg\+xml|png|jpeg|gif);base64,[a-z0-9+/=]+$/i.test(attribute.value))
        throw new Error('Scene image references must be embedded.');
      verifyUrls(attribute.value, false);
    }
    if (element.localName === 'style') {
      const css = element.textContent ?? '';
      if (/@import|expression\s*\(/i.test(css)) throw new Error('Scene styles cannot import external resources.');
      verifyUrls(css, true);
      if (isBrowserStyle(element)) element.parentNode?.removeChild(element);
    }
  }
  return root;
}

function verifyUrls(value: string, embeddedFonts: boolean): void {
  for (const match of value.matchAll(/url\(\s*["']?([^\s)'" ]+)/gi)) {
    const target = match[1]!;
    if (target.startsWith('#')) continue;
    if (embeddedFonts && /^data:font\/(?:ttf|otf);base64,[a-z0-9+/=]+$/i.test(target)) continue;
    throw new Error('Scene paints must reference local resources.');
  }
}
