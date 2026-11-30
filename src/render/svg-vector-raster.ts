import { Resvg } from '@resvg/resvg-js';
import { createHash } from 'node:crypto';
import { XMLSerializer, type Element } from '@xmldom/xmldom';
import { fileURLToPath } from 'node:url';
import { intersectBoxes, unionBoxes } from './svg-path.js';
import { materializeSvgDimensions } from './svg-viewport.js';
import type { Box } from './svg-scene.js';
import { excalifontPath, fontPath, monoFontPath } from './text.js';
import { cjkFontPaths } from './cjk-fonts.js';
import { withRegisteredFontFiles, type EmbeddedFace } from './font-resources.js';
import { prepareSubdiagramImagePixels } from './subdiagram-pixels.js';

export interface VectorImage {
  kind: 'image';
  data: Buffer;
  bounds: Box;
  reason: string;
  sha256?: string;
}

const serializer = new XMLSerializer();
const fontFiles = [fontPath, excalifontPath, monoFontPath].map(file => fileURLToPath(file));
function omitted(element: Element): boolean {
  return element.localName === 'script' || element.hasAttribute('data-svg-floating-header') || element.hasAttribute('data-svg-pin');
}

const isResourceGroup = (element: Element): boolean => ['defs', 'style'].includes(element.localName ?? '');

function isNestedResource(element: Element): boolean {
  for (let parent = element.parentNode; parent?.nodeType === 1; parent = parent.parentNode) {
    if (isResourceGroup(parent as Element)) return true;
  }
  return false;
}

function cleanClone(source: Element): Element {
  const result = source.cloneNode(true) as Element;
  for (const element of Array.from(result.getElementsByTagName('*'))) {
    if (omitted(element)) element.parentNode?.removeChild(element);
  }
  return result;
}

/** Rasterize a branch in its original root viewport, with its inherited
 * presentation, transforms and resource scope. Keep a transparent island
 * so the surrounding native paths retain their original paint order. */
export class VectorRaster {
  private mediaBytes = 0;
  private readonly unique = new Map<string, Buffer>();
  private readonly resourceGroups: Element[];

  constructor(private readonly root: Element, private readonly page: Box, private readonly scale: number,
    private readonly fonts: ReadonlyMap<string, EmbeddedFace>, private readonly deduplicate = false) {
    if (!Number.isFinite(scale) || scale <= 0 || scale > 8)
      throw new RangeError('Vector scene rasterScale must be greater than zero and at most eight.');
    this.resourceGroups = Array.from(root.getElementsByTagName('*')).filter(element =>
      isResourceGroup(element) && !isNestedResource(element));
  }

  image(element: Element, reason: string, extent?: Box, fullPage = false): VectorImage | undefined {
    const scoped = this.isolate(element);
    prepareSubdiagramImagePixels(scoped, this.scale);
    const source = materializeSvgDimensions(serializer.serializeToString(scoped));
    return withRegisteredFontFiles(this.fonts, files => {
      const raster = new Resvg(source, {
        font: { loadSystemFonts:false, fontFiles:[...fontFiles, ...cjkFontPaths(source), ...files], defaultFontFamily:'Kalam' },
        fitTo: { mode: 'zoom', value: this.scale },
      });
      const measured = raster.getBBox();
      if (!measured) return;
      const combined = unionBoxes(extent, { x: measured.x, y: measured.y, width: measured.width, height: measured.height })!;
      const bounds = fullPage ? this.page : intersectBoxes({
        x: combined.x - 2, y: combined.y - 2, width: combined.width + 4, height: combined.height + 4,
      }, this.page);
      if (!bounds.width || !bounds.height) return;
      const columns = Math.ceil(bounds.width * this.scale), rows = Math.ceil(bounds.height * this.scale);
      if (columns > 16_384 || rows > 16_384 || columns * rows > 16_000_000)
        throw new RangeError('Vector media island exceeds 16 million pixels or 16384 pixels per side. Reduce rasterScale or export pages.');
      Object.assign(measured, bounds);
      raster.cropByBBox(measured);
      const data = Buffer.from(raster.render().asPng());
      const sha256 = this.deduplicate ? createHash('sha256').update(data).digest('hex') : undefined;
      const shared = sha256 && this.unique.get(sha256);
      if (shared) return { kind: 'image', data: shared, bounds, reason, sha256 };
      if ((this.mediaBytes += data.length) > 64_000_000) throw new RangeError('Vector media exceeds 64 million bytes. Export pages.');
      if (sha256) this.unique.set(sha256, data);
      return { kind: 'image', data, bounds, reason, sha256 };
    });
  }

  private isolate(element: Element): Element {
    if (element === this.root) return cleanClone(element);
    const isolated = this.root.cloneNode(false) as Element;
    const present = new Set<Element>([element, ...Array.from(element.getElementsByTagName('*'))]);
    for (const resource of this.resourceGroups) {
      if (!present.has(resource) && !omitted(resource)) isolated.appendChild(cleanClone(resource));
    }
    let branch = cleanClone(element);
    for (let ancestor = element.parentNode; ancestor && ancestor !== this.root; ancestor = ancestor.parentNode) {
      if (ancestor.nodeType !== 1) continue;
      const wrapper = ancestor.cloneNode(false) as Element;
      wrapper.appendChild(branch);
      branch = wrapper;
    }
    isolated.appendChild(branch);
    return isolated;
  }
}
