import { render, type RenderResult } from '../render.js';
import type { RenderOptions } from './backend.js';
import { svgLinkAreas } from './svg-link-areas.js';
import { svgPhysicalViewport } from './svg-viewport.js';
import { svgToPng } from './png.js';
import { escapeXml } from './text.js';

export interface ImageMapOptions { name?: string; scale?: number; target?: string }
export interface ImageMapArea {
  href?: string;
  title?: string;
  alt?: string;
  coords: [number, number, number, number];
}
export interface ImageMapResult { map: string; name: string; width: number; height: number; areas: ImageMapArea[] }
export type ImageMapRenderResult = RenderResult & ImageMapResult;
export type MappedPngResult = ImageMapRenderResult & { png: Buffer };
export const imageMapMimeType = 'text/html';

const attribute = (value: string) => escapeXml(value).replace(/[\n\r\t]/g, character => `&#${character.charCodeAt(0)};`);

/** Produce a passive WHATWG HTML §4.8.12–4.8.14 image map of a measured SVG.
 * https://html.spec.whatwg.org/multipage/image-maps.html */
export function svgToImageMap(svg: string, options: ImageMapOptions = {}): ImageMapResult {
  const { name = 'inkstick_map', scale = 1, target } = options;
  if (!/^[A-Za-z_][A-Za-z0-9_.:-]{0,127}$/.test(name))
    throw new RangeError('Image map name needs 1–128 ASCII letters, digits, underscores, dots, colons or hyphens, starting with a letter or underscore.');
  if (!Number.isFinite(scale) || scale <= 0 || scale > 8)
    throw new RangeError('Image map scale must be greater than zero and at most eight.');
  if (target !== undefined && (!target || target.length > 256 || /[\u0000-\u001f\u007f]/.test(target)))
    throw new RangeError('Image map target needs a nonempty browsing-context name without control characters, at most 256 characters.');
  const view = svgPhysicalViewport(svg);
  if (!Number.isFinite(view.width * view.height) || view.width <= 0 || view.height <= 0)
    throw new RangeError('Image maps need a positive finite SVG viewport.');
  // The viewport uses the rasterizer's nearest integer pixel dimensions.
  // Outward rounding applies only to the hit areas clipped to those pixels.
  const width = Math.round(view.width * scale), height = Math.round(view.height * scale);
  if (width < 1 || height < 1) throw new RangeError('Image map scale produces a zero-size PNG viewport. Increase the scale.');
  const areas = svgLinkAreas(svg, view).flatMap(({ href, title, label, box }) => {
    const coords: ImageMapArea['coords'] = [Math.max(0, Math.floor(box.x * scale)), Math.max(0, Math.floor(box.y * scale)),
      Math.min(width, Math.ceil((box.x + box.width) * scale)), Math.min(height, Math.ceil((box.y + box.height) * scale))];
    if (coords[2] <= coords[0] || coords[3] <= coords[1]) return [];
    return [{ ...(href && { href, alt: label || title || href }), ...(title !== undefined && { title }), coords }];
  });
  const rows = areas.map((area, index) => {
    const details = (area.href ? ` href="${attribute(area.href)}" alt="${attribute(area.alt!)}"` : '') +
      (area.href && target ? ` target="${attribute(target)}"` : '') + (area.title !== undefined ? ` title="${attribute(area.title)}"` : '');
    return `<area shape="rect" id="${attribute(name)}-area-${index + 1}"${details} coords="${area.coords.join(',')}"/>`;
  });
  const map = rows.length ? `<map id="${attribute(name)}" name="${attribute(name)}">\n${rows.join('\n')}\n</map>\n` : '';
  return { map, name, width, height, areas };
}

export async function renderImageMap(input: unknown, options: RenderOptions & ImageMapOptions = {}): Promise<ImageMapRenderResult> {
  const image = await render(input, options);
  return { ...image, ...svgToImageMap(image.svg, options) };
}

export async function renderMappedPng(input: unknown, options: RenderOptions & ImageMapOptions = {}): Promise<MappedPngResult> {
  const image = await renderImageMap(input, options);
  const png = svgToPng(image.svg, options);
  if (png.readUInt32BE(16) !== image.width || png.readUInt32BE(20) !== image.height)
    throw new Error('Image-map viewport differs from the PNG raster.');
  return { ...image, png };
}
