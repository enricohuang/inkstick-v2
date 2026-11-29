import { DOMParser, XMLSerializer, type Element } from '@xmldom/xmldom';
import { createHash } from 'node:crypto';
import { maxImageBytes } from '../image-metadata.js';
import type { RenderResult } from '../render.js';
import { materializeSvgDimensions, svgDimensionAttributes } from './svg-viewport.js';
import { escapeXml } from './text.js';

type ColorScheme = 'light' | 'dark';
type AppearanceLayout = Pick<RenderResult, 'width' | 'height' | 'layout' | 'document' | 'export'>;
export interface ResponsiveAppearance {
  fallback: ColorScheme;
  light: AppearanceLayout;
  dark: AppearanceLayout;
}

const namespace = 'http://www.w3.org/2000/svg';
const viewportKey = 'data-inkstick-responsive-color';
const fallbackKey = 'data-inkstick-color-fallback';
const layerKey = 'data-inkstick-color-scheme';
const mediaKey = 'data-inkstick-responsive-media';
const schemes = ['light', 'dark'] as const;
const serializer = new XMLSerializer();
const childElements = (node: Element) =>
  Array.from(node.childNodes).filter((child): child is Element => child.nodeType === 1);

function parseAppearance(svg: string): Element {
  if (Buffer.byteLength(svg) > maxImageBytes) throw new RangeError('Responsive SVG exceeds 128 million bytes.');
  if (/<!DOCTYPE|<!ENTITY/i.test(svg)) throw new Error('Responsive SVG cannot contain document types or entities.');
  const root = new DOMParser({ onError: (_level, message) => { throw new Error('Malformed responsive SVG: ' + message); } })
    .parseFromString(svg, 'image/svg+xml').documentElement;
  if (root?.localName !== 'svg' || root.namespaceURI !== namespace) throw new Error('Responsive appearance requires a complete SVG.');
  return root;
}

/** SVG 2 §16.1.7.4 resolves fragment IDs in the owning document.
 * §§16.1.5 and 16.1.6 define href and its legacy XLink spelling.
 * Give each measured scene its own IDs before placing both in one document.
 * https://www.w3.org/TR/SVG2/linking.html#URLReference */
function scopeReferences(root: Element, scope: string): void {
  const nodes = [root, ...Array.from(root.getElementsByTagName('*'))];
  const ids = new Map<string, string>();
  for (const node of nodes) {
    const id = node.getAttribute('id');
    if (!id) continue;
    const scoped = scope + '-' + id;
    ids.set(id, scoped);
    node.setAttribute('id', scoped);
  }
  const scopePaint = (value: string) => value.replace(/url\(\s*['"]?#([^\s)'"]+)['"]?\s*\)/gi,
    (original, id: string) => ids.has(id) ? 'url(#' + ids.get(id) + ')' : original);
  for (const node of nodes) {
    for (const attribute of Array.from(node.attributes)) {
      const { name, value, namespaceURI, localName } = attribute;
      let scoped = scopePaint(value);
      if (localName === 'href' && value.startsWith('#') && ids.has(value.slice(1))) scoped = '#' + ids.get(value.slice(1));
      if (name === 'aria-labelledby' || name === 'aria-describedby' || name === 'aria-controls')
        scoped = value.replace(/\S+/g, id => ids.get(id) ?? id);
      if (scoped !== value) node.setAttributeNS(namespaceURI, name, scoped);
    }
    if (node.localName === 'style' && node.textContent) node.textContent = scopePaint(node.textContent);
  }
}

/** Prune marked layers in each SVG viewport before static traversal. Physical
 * tiles can wrap the responsive viewport. Its outer dimensions and metadata
 * stay intact when selecting the authored fallback. */
export function selectSvgAppearance(root: Element): boolean {
  let selected = false;
  for (const svg of [root, ...Array.from(root.getElementsByTagName('svg'))]) {
    if (!svg.hasAttribute(viewportKey)) continue;
    const fallback = svg.getAttribute(fallbackKey);
    if (fallback !== 'light' && fallback !== 'dark') continue;
    for (const child of childElements(svg)) {
      const layer = child.getAttribute(layerKey);
      if (child.hasAttribute(mediaKey) || ((layer === 'light' || layer === 'dark') && layer !== fallback))
        svg.removeChild(child);
      else if (layer === fallback) child.setAttribute('display', 'inline');
    }
    svg.removeAttribute(viewportKey);
    selected = true;
  }
  return selected;
}

export function staticSvgAppearance(svg: string): string {
  if (!svg.includes(viewportKey + '=')) return svg;
  const root = parseAppearance(svg);
  return selectSvgAppearance(root) ? serializer.serializeToString(root) : svg;
}

/** W3C Media Queries Level 5 §12.5 specifies prefers-color-scheme. Keep the
 * two viewBoxes intact so font and layout changes can be switched in CSS
 * while the enclosing diagram keeps the same size.
 * https://www.w3.org/TR/mediaqueries-5/#prefers-color-scheme */
export function responsiveSvg(
  light: RenderResult, dark: RenderResult, fallback: ColorScheme,
): Pick<RenderResult, 'svg' | 'width' | 'height'> & { responsive: ResponsiveAppearance } {
  const variants = { light, dark };
  const width = Math.max(light.width, dark.width), height = Math.max(light.height, dark.height);
  const scope = 'inkstick-color-' + createHash('sha256').update(light.svg).update(dark.svg).digest('hex').slice(0, 20);
  const scene = {
    light: parseAppearance(materializeSvgDimensions(light.svg)),
    dark: parseAppearance(materializeSvgDimensions(dark.svg)),
  };
  const primary = scene[fallback];
  const alternatives = childElements(primary).filter(el => el.localName === 'title' || el.localName === 'desc').map(el => {
    const copy = el.cloneNode(true) as Element;
    const id = scope + '-' + el.localName;
    copy.setAttribute('id', id);
    return { id, xml: serializer.serializeToString(copy) };
  });
  const aria = alternatives.length ? ' aria-labelledby="' + alternatives.map(({ id }) => id).join(' ') + '"' : '';
  const dimensions = svgDimensionAttributes(width, height, primary.getAttribute('data-svg-dimensions') === 'responsive');
  const presentation = ['data-renderer', 'data-export-dpi', 'data-svg-title-override', 'data-svg-description-override', 'role']
    .flatMap(name => primary.hasAttribute(name) ? [' ' + name + '="' + escapeXml(primary.getAttribute(name)!) + '"'] : []).join('');
  const selector = 'svg[' + viewportKey + '="' + scope + '"] > g[' + layerKey + '=';
  const css = schemes.map(active => {
    const rules = schemes.map(scheme => selector + '"' + scheme + '"]{display:' + (scheme === active ? 'inline' : 'none') + '!important}');
    return '@media (prefers-color-scheme:' + active + '){' + rules.join('') + '}';
  }).join('');
  const layers = [fallback, fallback === 'light' ? 'dark' : 'light'] as const;
  const contents = layers.map(scheme => {
    const root = scene[scheme], variant = variants[scheme];
    scopeReferences(root, scope + '-' + scheme);
    // Match the scene's canvas outside its own viewport. The hole leaves
    // gradient and translucent backgrounds inside the scene composited once.
    const background = childElements(root).find(el => el.localName === 'rect' && el.getAttribute('width') === '100%');
    const fill = background?.getAttribute('fill') ?? 'transparent';
    const padding = variant.width === width && variant.height === height ? '' :
      `<path d="M0 0H${width}V${height}H0Z M0 0H${variant.width}V${variant.height}H0Z" fill-rule="evenodd" fill="${escapeXml(fill)}"/>`;
    const display = scheme === fallback ? 'inline' : 'none';
    return `<g ${layerKey}="${scheme}" display="${display}">${padding}${serializer.serializeToString(root)}</g>`;
  }).join('');
  const layout = ({ width, height, layout, document, export: sizing }: RenderResult): AppearanceLayout =>
    ({ width, height, layout, document, ...(sizing && { export: sizing }) });
  const svg = `<svg xmlns="${namespace}" ${dimensions} viewBox="0 0 ${width} ${height}" ${viewportKey}="${scope}" ${fallbackKey}="${fallback}"${presentation}${aria}>` +
    alternatives.map(({ xml }) => xml).join('') + `<style ${mediaKey}="true">${css}</style>` + contents + '</svg>';
  return { svg, width, height, responsive: { fallback, light: layout(light), dark: layout(dark) } };
}
