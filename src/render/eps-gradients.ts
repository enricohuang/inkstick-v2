import type { Element } from '@xmldom/xmldom';
import { colorHex } from '../colors.js';
import { postscriptOperands as operands } from './postscript.js';
import { pathBounds, type Segment } from './svg-path.js';
import { children, compose, svgLength, svgStyle, svgTransform, type Matrix, type SvgStyle } from './svg-scene.js';

export interface EpsGradient {
  solid?: number[];
  shading?: string;
  matrix?: Matrix;
}
interface GradientStop { offset: number; color: number[]; alpha: number }
interface GradientSource {
  type: 'linearGradient' | 'radialGradient';
  attributes: SvgStyle;
  stops: GradientStop[];
}

export function epsColor(value: string, current = 'black'): { rgb: number[]; alpha: number } {
  if (value === 'currentColor') value = current;
  if (value === 'none' || value === 'transparent') return { rgb: [0, 0, 0], alpha: 0 };
  const hex = colorHex(value);
  if (hex) {
    const channel = (index: number) => parseInt(hex.slice(index, index + 2), 16) / 255;
    return { rgb: [1, 3, 5].map(channel), alpha: hex.length === 9 ? channel(7) : 1 };
  }
  const color = /^(rgb|rgba)\(\s*([^()]+)\s*\)$/.exec(value);
  if (color) {
    const values = color[2]!.trim().split(/[\s,]+/);
    const rgb = values.slice(0, 3).map(value => svgLength(value, 0, 255) / 255);
    const alpha = color[1] === 'rgba' ? svgLength(values[3], 1) : 1;
    if (values.length === (color[1] === 'rgba' ? 4 : 3) && [...rgb, alpha].every(channel => channel >= 0 && channel <= 1))
      return { rgb, alpha };
  }
  throw new Error(`EPS paints need a static SVG color: ${value}`);
}

export function localPaintId(value: string | undefined): string | undefined {
  return value && /^url\(\s*["']?#([^\s)'" ]+)["']?\s*\)$/.exec(value)?.[1] || undefined;
}

function inheritedColor(element: Element): SvgStyle {
  const parents: Element[] = [];
  for (let current: Element | null = element; current; current = current.parentNode?.nodeType === 1 ? current.parentNode as Element : null) {
    if (parents.length === 128) throw new RangeError('EPS gradient styles exceed 128 resource levels.');
    parents.unshift(current);
  }
  return parents.reduce((style, node) => svgStyle(node, style), {});
}

// SVG 2 §§14.2.1 and 14.2.4. Stop values are monotone. Equal offsets
// create a step, which is encoded by joining two positive-width segments.
// https://www.w3.org/TR/SVG2/pservers.html#GradientStops
function gradientFunction(stops: GradientStop[]): string {
  const first = stops[0]!, last = stops.at(-1)!;
  const points = [...(first.offset > 0 ? [{ ...first, offset: 0 }] : []), ...stops,
    ...(last.offset < 1 ? [{ ...last, offset: 1 }] : [])];
  const segments = points.slice(1).flatMap((stop, index) => {
    const prior = points[index]!;
    if (stop.offset === prior.offset) return [];
    return [{ end: stop.offset, code: `<< /FunctionType 2 /Domain [0 1] /C0 [${operands(prior.color)}] /C1 [${operands(stop.color)}] /N 1 >>` }];
  });
  if (segments.length === 1) return segments[0]!.code;
  return `<< /FunctionType 3 /Domain [0 1] /Functions [${segments.map(segment => segment.code).join(' ')}] ` +
    `/Bounds [${operands(segments.slice(0, -1).map(segment => segment.end))}] /Encode [${segments.map(() => '0 1').join(' ')}] >>`;
}

/** Adobe PostScript Language Reference 3rd ed. §4.9.3. Restrict a
 * resolution-independent axial or radial shading to the measured outline.
 * https://www.adobe.com/jp/print/postscript/pdfs/PLRM.pdf */
export class EpsGradients {
  private readonly cache = new Map<Element, GradientSource>();
  private readonly active = new Set<Element>();

  constructor(private readonly ids: ReadonlyMap<string, Element>) {}

  read(value: string | undefined, path: readonly Segment[], scope: { width: number; height: number }): EpsGradient | undefined {
    const id = localPaintId(value);
    if (!id) return;
    const element = this.ids.get(id);
    if (!element) throw new Error('EPS paint resources must resolve inside the SVG.');
    if (element.localName !== 'linearGradient' && element.localName !== 'radialGradient') return;
    const source = this.source(element, element.localName);
    const { attributes, stops } = source;
    const spread = attributes.spreadMethod ?? 'pad';
    if (!['pad', 'repeat', 'reflect'].includes(spread)) throw new Error('EPS gradient spreadMethod must be pad, repeat or reflect.');
    if (attributes.gradientUnits && !['userSpaceOnUse', 'objectBoundingBox'].includes(attributes.gradientUnits))
      throw new Error('EPS gradientUnits must be userSpaceOnUse or objectBoundingBox.');
    if (!stops.length) return {};
    const upperStops = stops.filter(stop => stop.offset === 1);
    const hardEnd = upperStops.some(stop => stop.color.some((channel, index) => channel !== upperStops.at(-1)!.color[index]));
    if (spread !== 'pad' || hardEnd || stops.some(stop => stop.alpha !== 1) || attributes['color-interpolation'] === 'linearRGB') return;

    const last = stops.at(-1)!;
    if (stops.length === 1) return { solid: last.color };
    const objectUnits = attributes.gradientUnits !== 'userSpaceOnUse';
    const box = objectUnits ? pathBounds(path) : undefined;
    if (objectUnits && (!box || !box.width || !box.height)) return {};
    const reference = objectUnits ? { width: 1, height: 1 } : scope;
    const transform = svgTransform(attributes.gradientTransform ?? '');
    const matrix = box ? compose([box.width, 0, 0, box.height, box.x, box.y], transform) : transform;
    if (Math.abs(matrix[0] * matrix[3] - matrix[1] * matrix[2]) < 1e-14) return;
    const length = (key: string, fallback: string, limit: number) => svgLength(attributes[key] ?? fallback, 0, limit);
    let coords: number[];
    if (source.type === 'linearGradient') {
      const x1 = length('x1', '0%', reference.width), y1 = length('y1', '0%', reference.height);
      const x2 = length('x2', '100%', reference.width), y2 = length('y2', '0%', reference.height);
      if (x1 === x2 && y1 === y2) return { solid: last.color };
      coords = [x1, y1, x2, y2];
    } else {
      const diagonal = Math.hypot(reference.width, reference.height) / Math.SQRT2;
      const cx = length('cx', '50%', reference.width), cy = length('cy', '50%', reference.height);
      const fx = length('fx', String(cx), reference.width), fy = length('fy', String(cy), reference.height);
      const r = length('r', '50%', diagonal), fr = length('fr', '0', diagonal);
      if (r < 0 || fr < 0 || fr > r) throw new RangeError('EPS radial gradient radii need 0 <= fr <= r.');
      if (r === fr) return { solid: last.color };
      // Readers handle a focus touching the printed circle differently.
      // The localized SVG reader preserves that resource's visible behavior.
      if (fr > 0 || Math.hypot(fx - cx, fy - cy) >= r - fr) return;
      coords = [fx, fy, fr, cx, cy, r];
    }
    const type = source.type === 'linearGradient' ? 2 : 3;
    const shading = `<< /ShadingType ${type} /ColorSpace /DeviceRGB /Coords [${operands(coords)}] ` +
      `/Function ${gradientFunction(stops)} /Extend [true true] >> shfill`;
    return { matrix, shading };
  }

  private source(element: Element, type: GradientSource['type']): GradientSource {
    const cached = this.cache.get(element);
    if (cached) return cached;
    if (this.active.has(element)) throw new Error('EPS contains a cyclic gradient reference.');
    if (this.active.size === 128) throw new RangeError('EPS gradients exceed 128 resource levels.');
    this.active.add(element);
    try {
      const attributes = inheritedColor(element);
      const href = element.getAttribute('href') || element.getAttribute('xlink:href');
      const target = href?.startsWith('#') && this.ids.get(href.slice(1));
      if (href && (!target || (target.localName !== 'linearGradient' && target.localName !== 'radialGradient')))
        throw new Error('EPS gradient templates must reference a local gradient.');
      const inherited = target && this.source(target, target.localName as GradientSource['type']);
      const elements = children(element).filter(child => child.localName === 'stop');
      if (elements.length > 4096) throw new RangeError('EPS gradients support up to 4096 stops.');
      let offset = 0;
      const stops = elements.map(stop => {
        const style = inheritedColor(stop);
        offset = Math.max(offset, Math.min(1, svgLength(style.offset, 0)));
        const paint = epsColor(style['stop-color'] ?? 'black', style.color);
        return { offset, color: paint.rgb, alpha: paint.alpha * svgLength(style['stop-opacity'], 1) };
      });
      const source = { type, attributes: { ...(inherited && inherited.attributes), ...attributes },
        stops: stops.length ? stops : (inherited && inherited.stops) || [] };
      this.cache.set(element, source);
      return source;
    } finally {
      this.active.delete(element);
    }
  }
}
