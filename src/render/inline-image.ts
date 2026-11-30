import { Resvg } from '@resvg/resvg-js';
import { rasterImageFrame, type InlineImage } from '../images.js';
import { svgSpriteUri } from './svg-sprite.js';
import type { TextMetrics } from './text.js';

/** SVG 2 §2.2.6 provides the static embedded image context. Freeze
 * the first decoded raster frame in a PNG so each output surface sees
 * the same pixels. SVG resources retain their own vector viewport.
 * https://www.w3.org/TR/SVG2/conform.html#secure-static-mode */
export function inlineImageUri(image: InlineImage, text: TextMetrics): string {
  if (image.kind === 'svg') return svgSpriteUri(image, '#000000', undefined, text);
  const first = new Resvg(rasterImageFrame(image, image.data), { font: { loadSystemFonts: false } }).render().asPng();
  return 'data:image/png;base64,' + first.toString('base64');
}
