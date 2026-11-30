import { DOMParser, XMLSerializer, type Document, type Element, type Node } from '@xmldom/xmldom';
import { z } from 'zod';

export const maxSvgSpriteCharacters = 200_000;
export const maxSvgSpriteElements = 10_000;
export const maxSvgSpriteDepth = 100;
export const maxSvgSpriteText = 10_000;
export const maxSvgSpriteTotalCharacters = 1_000_000;

const svgNamespace = 'http://www.w3.org/2000/svg';
const maxSvgExtent = 1024;
const maxSvgArea = 1_000_000;
const textElements = new Set(['text', 'tspan', 'textPath']);
const dynamicElements = new Set(['script', 'foreignObject', 'animate', 'animateMotion', 'animateTransform', 'set', 'image']);
const localFragment = /^#[^\s]+$/;

export class SvgSpriteError extends Error {
  constructor(message: string, readonly unsupported = false, readonly line = 1, readonly column = 1,
    readonly hint = 'Use one complete static <svg> with positive width/height or a viewBox.') {
    super(message);
  }
}

function spriteIssue(node: Node, message: string, unsupported = true, hint?: string): never {
  throw new SvgSpriteError(message, unsupported, node.lineNumber ?? 1, node.columnNumber ?? 1, hint);
}

function parseSpriteSvg(svg: string): Document {
  if (svg.length > maxSvgSpriteCharacters) {
    throw new SvgSpriteError(`SVG sprites are limited to ${maxSvgSpriteCharacters} characters.`, true);
  }
  if (/<!DOCTYPE|<!ENTITY/i.test(svg)) {
    throw new SvgSpriteError('SVG document types and entity declarations are not supported.', true);
  }
  let syntaxIssue: SvgSpriteError | undefined;
  try {
    return new DOMParser({ onError: (_level, message, { locator }) => {
      syntaxIssue = new SvgSpriteError('Malformed SVG XML: ' + message, false,
        locator?.lineNumber ?? 1, locator?.columnNumber ?? 1, 'Close matching tags and quote XML attribute values.');
      throw syntaxIssue;
    } }).parseFromString(svg, 'image/svg+xml');
  } catch (error) {
    if (syntaxIssue) throw syntaxIssue;
    const cause = error as { message?: string; locator?: { lineNumber?: number; columnNumber?: number } };
    throw new SvgSpriteError('Malformed SVG XML: ' + (cause.message ?? String(error)), false,
      cause.locator?.lineNumber ?? 1, cause.locator?.columnNumber ?? 1);
  }
}

function checkLocalCss(css: string, node: Node): void {
  // CSS Syntax Level 3 §4.3.7 resolves escapes before token use. Check
  // resource references in the decoded spelling as well as plain CSS.
  // https://www.w3.org/TR/css-syntax-3/#consume-escaped-code-point
  const normalized = css.replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\\([\da-f]{1,6})(?:\s)?|\\(.)/gi, (_, hex: string | undefined, character: string) =>
      hex ? String.fromCodePoint(Math.min(Number.parseInt(hex, 16), 0x10ffff)) : character);
  if (/@(?:import|font-face)|expression\s*\(|[\u0000-\u0008]/i.test(normalized)) {
    spriteIssue(node, 'SVG imports, external fonts and executable styles need a resource loader.', true,
      'Use static styles and the bundled diagram/monospaced fonts.');
  }
  for (const match of normalized.matchAll(/url\s*\(\s*(?:"([^"]*)"|'([^']*)'|([^)]*))\s*\)/gi)) {
    const url = (match[1] ?? match[2] ?? match[3] ?? '').trim();
    if (!localFragment.test(url)) spriteIssue(node, 'SVG paint references must stay inside this resource.', true,
      'Use url(#localId); external SVG/image/font resources require an explicit loader.');
  }
}

/** SVG 2 §§2.2.6 and 2.3 describe noninteractive embedded images.
 * Keep the resource self-contained when inspecting and serializing XML.
 * https://www.w3.org/TR/SVG2/conform.html#secure-static-mode */
function checkStaticElement(element: Element): void {
  const elementName = element.localName ?? element.tagName;
  if (element.namespaceURI !== svgNamespace || dynamicElements.has(elementName)) {
    spriteIssue(element, `SVG element ${elementName} needs additional resource/rendering support.`, true,
      'Use static vector shapes, groups, definitions, local use references, gradients, clips, masks, filters and bundled-font text.');
  }
  for (const attribute of Array.from(element.attributes)) {
    const name = attribute.localName ?? attribute.name;
    if (/^on/i.test(name) || name === 'base') spriteIssue(element, 'SVG event handlers and document-base overrides are not supported.');
    if (name === 'href' && !localFragment.test(attribute.value)) {
      spriteIssue(element, 'SVG references must stay inside this resource.', true,
        'Use a local #id; wrap the sprite in an Inkstick rich-text link for a clickable caption.');
    }
    checkLocalCss(attribute.value, element);
  }
  if (elementName === 'style') checkLocalCss(element.textContent ?? '', element);
}

function viewBoxSize(root: Element): { width: number; height: number } | undefined {
  if (!root.hasAttribute('viewBox')) return;
  const raw = root.getAttribute('viewBox')!;
  const values = raw.trim().split(/[\s,]+/).map(Number);
  const [, , width, height] = values;
  if (values.length !== 4 || values.some(value => !Number.isFinite(value)) || !(width! > 0 && height! > 0)) {
    spriteIssue(root, 'SVG viewBox needs four finite numbers with positive width and height.', false,
      'Use viewBox="0 0 24 24"; the first two numbers may be negative.');
  }
  return { width: width!, height: height! };
}

function inspectSpriteSvg(svg: string) {
  const document = parseSpriteSvg(svg);
  const root = document.documentElement;
  if (!root || root.localName !== 'svg' || root.namespaceURI !== svgNamespace) {
    throw new SvgSpriteError('A sprite resource needs one SVG root in the SVG namespace.');
  }
  const viewBox = viewBoxSize(root);
  let elements = 0;
  let textCharacters = 0;
  function visit(node: Node, depth: number, inText: boolean): void {
    if (depth > maxSvgSpriteDepth) spriteIssue(node, `SVG nesting exceeds ${maxSvgSpriteDepth} levels.`);
    if (node.nodeType === 1) {
      if (++elements > maxSvgSpriteElements) spriteIssue(node, `SVG sprites are limited to ${maxSvgSpriteElements} elements.`);
      const element = node as Element;
      checkStaticElement(element);
      inText ||= textElements.has(element.localName ?? element.tagName);
    } else if (node.nodeType === 7) {
      spriteIssue(node, 'SVG processing instructions need additional resource support.');
    } else if (inText && (node.nodeType === 3 || node.nodeType === 4)) {
      textCharacters += (node.nodeValue ?? '').length;
      if (textCharacters > maxSvgSpriteText) spriteIssue(node, `SVG text exceeds ${maxSvgSpriteText} characters.`);
    }
    for (const child of Array.from(node.childNodes)) visit(child, depth + 1, inText);
  }
  visit(document, 0, false);
  return { root, viewBox };
}

const pixelsPerUnit: Readonly<Record<string, number>> = { px: 1, in: 96, cm: 96 / 2.54, mm: 96 / 25.4, pt: 96 / 72, pc: 16, '%': 1 };
function svgPixels(value: string | null): number {
  const length = value?.match(/^\s*([+]?(?:\d+(?:\.\d*)?|\.\d+))\s*(px|in|cm|mm|pt|pc|%)?\s*$/i);
  return length ? Number(length[1]) * pixelsPerUnit[length[2]?.toLowerCase() ?? 'px']! : NaN;
}

function exceedsSvgViewport(width: number, height: number): boolean {
  return Math.max(width, height) > maxSvgExtent || Math.ceil(width) * Math.ceil(height) > maxSvgArea;
}

function compactXml(node: Node, inText = false): void {
  if (node.nodeType === 1) {
    const element = node as Element;
    inText ||= textElements.has(element.localName ?? element.tagName);
  }
  for (const child of Array.from(node.childNodes)) {
    if (!inText && child.nodeType === 3 && !child.nodeValue?.trim()) node.removeChild(child);
    else compactXml(child, inText);
  }
}

export const SvgSpriteSchema = z.strictObject({
  kind: z.literal('svg'),
  width: z.number().positive().max(maxSvgExtent),
  height: z.number().positive().max(maxSvgExtent),
  svg: z.string().min(1).max(maxSvgSpriteCharacters),
}).superRefine((sprite, context) => {
  try {
    inspectSpriteSvg(sprite.svg);
    if (Math.ceil(sprite.width) * Math.ceil(sprite.height) > maxSvgArea) {
      throw new SvgSpriteError('SVG sprite area exceeds one million logical pixels.', true);
    }
  } catch (error) {
    context.addIssue({ code: 'custom', path: ['svg'], message: error instanceof Error ? error.message : String(error) });
  }
}).meta({ id: 'SvgSprite' });
export type SvgSprite = z.infer<typeof SvgSpriteSchema>;

/** SVG 2 §§8.6 and 8.9 define user-space viewBox and dimension units.
 * Snapshot the viewBox extents for diagram measurement when it exists.
 * The schema also permits a caller to supply an explicit viewport.
 * https://www.w3.org/TR/SVG2/coords.html#ViewBoxAttribute */
export function svgSprite(svg: string): SvgSprite {
  const { root, viewBox } = inspectSpriteSvg(svg);
  const size = viewBox ?? { width: svgPixels(root.getAttribute('width')), height: svgPixels(root.getAttribute('height')) };
  if (!Number.isFinite(size.width) || !Number.isFinite(size.height) || size.width <= 0 || size.height <= 0) {
    spriteIssue(root, 'SVG sprites need positive numeric/px dimensions or a four-number positive viewBox.', false,
      'Use <svg width="24" height="24"> or <svg viewBox="0 0 24 24">.');
  }
  if (exceedsSvgViewport(size.width, size.height)) spriteIssue(root, 'SVG sprite dimensions exceed the resource budget.', true,
    'Use dimensions through 1024 and at most one million logical pixels.');
  compactXml(root);
  return { kind: 'svg', ...size, svg: new XMLSerializer().serializeToString(root) };
}

/** SVG 2 §§8.6, 8.8 and 13.2. An embedded resource gets the captured
 * viewport and its own paint context. Recolor concrete paints while
 * local paint servers and transparent regions retain their meaning.
 * https://www.w3.org/TR/SVG2/coords.html#EstablishingANewSVGViewport
 * https://www.w3.org/TR/SVG2/painting.html */
export function spriteDrawingXml(sprite: SvgSprite, ink: string, tint: string | undefined,
  fonts: { proportional: string; monospaced: string }): string {
  const { root } = inspectSpriteSvg(sprite.svg);
  root.setAttribute('xmlns', svgNamespace);
  root.setAttribute('width', String(sprite.width));
  root.setAttribute('height', String(sprite.height));
  root.setAttribute('color', tint ?? ink);
  if (!root.hasAttribute('fill')) root.setAttribute('fill', tint ?? ink);
  const fontFamily = (name: string) => /mono|courier/i.test(name) ? fonts.monospaced : fonts.proportional;
  root.setAttribute('font-family', fontFamily(root.getAttribute('font-family') ?? ''));

  const tintPaint = (value: string) => tint && !/^(?:none|transparent|url\()/i.test(value.trim()) ? tint : value;
  const tintStyles = (value: string) => value
    .replace(/(^|[;{])\s*(fill|stroke|stop-color)\s*:\s*([^;}]+)/gi,
      (_, before: string, property: string, paint: string) => before + property + ':' + tintPaint(paint))
    .replace(/(^|[;{])\s*font-family\s*:\s*([^;}]+)/gi,
      (_, before: string, name: string) => before + 'font-family:' + fontFamily(name));

  for (const element of [root, ...Array.from(root.getElementsByTagName('*'))]) {
    for (const attribute of Array.from(element.attributes)) {
      if (['fill', 'stroke', 'stop-color'].includes(attribute.localName ?? attribute.name)) {
        element.setAttribute(attribute.name, tintPaint(attribute.value));
      } else if (attribute.localName === 'style') {
        element.setAttribute(attribute.name, tintStyles(attribute.value));
      } else if (element !== root && attribute.localName === 'font-family') {
        element.setAttribute(attribute.name, fontFamily(attribute.value));
      }
    }
    if (element.localName === 'style') element.textContent = tintStyles(element.textContent ?? '');
  }
  return new XMLSerializer().serializeToString(root);
}
