import { createHash } from 'node:crypto';
import type { Element } from '@xmldom/xmldom';
import { supportedHyperlinkTarget } from '../hyperlinks.js';
import { extractDiagramMetadata } from '../image-metadata.js';
import {
  maxSceneBytes, maxSceneElements, maxScenePoints, type ExcalidrawElement, type ExcalidrawOptions,
  type ExcalidrawResult, type ExcalidrawScene, type ExcalidrawSidecar,
} from './excalidraw-file.js';
import { flattenScenePath, samePoint, sceneClipState, scenePointBounds } from './excalidraw-geometry.js';
import { readEmbeddedSvgs, svgLocalResources } from './svg-embedded.js';
import { svgBundledFont, svgFontFamily } from './svg-fonts.js';
import { cjkFontNotice, cjkFontPaths } from './cjk-fonts.js';
import { intersectBoxes, pathBounds, svgShape, transformPath, type Segment } from './svg-path.js';
import {
  apply, children, compose, finite, identity, readStaticSvg, svgColorHex, svgLength,
  svgNumbers, svgStyle, svgTransform, svgViewport, translate, type Box, type Matrix, type Point, type SvgStyle,
} from './svg-scene.js';
import { VectorRaster } from './svg-vector-raster.js';
import { svgPhysicalViewport } from './svg-viewport.js';
import { excalidrawTextMetrics } from './text.js';
import { dashVectorPath } from './vector-dashes.js';
import { collectRegisteredSvgFonts } from './font-resources.js';

interface Scope {
  matrix: Matrix;
  style: SvgStyle;
  alpha: number;
  width: number;
  height: number;
  clip: Box;
  groups: string[];
  owner: Record<string, string>;
  link: string | null;
}

const skipped = new Set(['defs', 'style', 'metadata', 'title', 'desc', 'script', 'clipPath', 'symbol']);
const containers = new Set(['svg', 'g', 'a']);
const ownerField = /^data-(?:node|edge|kind|participant|event|track|frame|document-block|source-marker|target-marker|semantic-edge|annotation-role)/;
const digest = (value: string) => createHash('sha256').update(value).digest('hex');
const alpha = (value?: string) => Math.max(0, Math.min(1, svgLength(value, 1)));
const axisAligned = (matrix: Matrix) => Math.abs(matrix[1]) + Math.abs(matrix[2]) < 1e-8;

interface Color { hex: string; alpha: number }
function sceneColor(value: string, current = '#000000'): Color | undefined {
  if (value === 'currentColor') value = current;
  if (value === 'none' || value === 'transparent') return { hex: 'transparent', alpha: 0 };
  const hex = svgColorHex(value);
  if (hex) return { hex: hex.slice(0, 7), alpha: hex.length === 9 ? Number.parseInt(hex.slice(7), 16) / 255 : 1 };
}

function rectangularClip(style: SvgStyle, scope: Scope, resources: ReadonlyMap<string, Element>): Box | undefined {
  const id = /^url\(\s*["']?#([^\s)'"]+)["']?\s*\)$/.exec(style['clip-path'] ?? '')?.[1];
  const clip = id && resources.get(id);
  if (!clip || clip.getAttribute('clipPathUnits') === 'objectBoundingBox') return;
  const [rect, extra] = children(clip);
  if (!rect || extra || rect.localName !== 'rect' || rect.hasAttribute('rx') || rect.hasAttribute('ry')) return;
  const matrix = compose(scope.matrix, compose(svgTransform(clip.getAttribute('transform') ?? ''),
    svgTransform(rect.getAttribute('transform') ?? '')));
  if (!axisAligned(matrix)) return;
  return pathBounds(svgShape(rect, scope) ?? [], matrix) ?? { x: 0, y: 0, width: 0, height: 0 };
}

function primitiveBox(name: string, scope: Scope): { box: Box; radius: number } {
  const { style, matrix, width, height } = scope;
  const lengths = (key: string, defaultValue = 0) => svgLength(style[key], defaultValue);
  let box: Box;
  if (name === 'rect') box = { x: svgLength(style.x, 0, width), y: svgLength(style.y, 0, height),
    width: svgLength(style.width, 0, width), height: svgLength(style.height, 0, height) };
  else {
    const rx = lengths('rx', lengths('r')), ry = lengths('ry', lengths('r'));
    box = { x: lengths('cx') - rx, y: lengths('cy') - ry, width: rx * 2, height: ry * 2 };
  }
  const [x, y] = apply([box.x, box.y], matrix);
  return { box: { x, y, width: box.width * matrix[0], height: box.height * matrix[3] },
    radius: Math.min(box.width / 2, box.height / 2, lengths('rx', lengths('ry'))) * matrix[0] };
}

/** Export the measured scene as native editor primitives. The locked source
 * carrier stores authoring data separately from all editable coordinates.
 * Excalidraw JSON Schema v2, https://plus.excalidraw.com/docs/sdk/codebase/json-schema */
export function svgToExcalidraw(svg: string, options: ExcalidrawOptions = {}): ExcalidrawResult {
  const root = readStaticSvg(svg);
  const { width, height } = svgPhysicalViewport(svg);
  if (!(width > 0 && height > 0 && width <= 1_000_000 && height <= 1_000_000))
    throw new RangeError('Excalidraw scene dimensions must be positive and at most 1000000 pixels. Use page tiles or reduce export sizing.');
  const resources = svgLocalResources(root);
  const embedded = readEmbeddedSvgs(root, 'Excalidraw scene');
  for (const nested of embedded.values()) svgLocalResources(nested);
  const { fonts, notices: fontNotices } = collectRegisteredSvgFonts([root, ...embedded.values()]);
  const page = { x: 0, y: 0, width, height };
  const raster = new VectorRaster(root, page, options.rasterScale ?? 2, fonts, true);
  const metadata = extractDiagramMetadata(svg);
  const notices = Array.from(root.getElementsByTagName('metadata')).filter(node => node.getAttribute('id') !== 'inkstick-source')
    .map(node => ({ attributes: Object.fromEntries(Array.from(node.attributes, attr => [attr.name, attr.value])),
      text: node.textContent ?? '' }));
  if (cjkFontPaths(svg).length && !notices.some(row => row.attributes['data-inkstick-cjk-license'] === 'true'))
    notices.push({attributes:{'data-inkstick-cjk-license':'true'},text:cjkFontNotice()});
  for (const text of fontNotices) if (!notices.some(row => row.text.includes(text)))
    notices.push({ attributes: { 'data-inkstick-font-license': 'true' }, text });
  const sidecar: ExcalidrawSidecar = { version: 1, kind: 'document', viewport: page, ...(metadata && { metadata }), fallbacks: [], notices };
  const scene: ExcalidrawScene = {
    type: 'excalidraw', version: 2, source: 'urn:inkstick:export', elements: [], files: {},
    appState: { viewBackgroundColor: '#ffffff', gridSize: null, exportBackground: true, exportWithDarkMode: false },
  };
  const neutral: Scope = { matrix: identity, style: {}, alpha: 1, clip: page, width, height, groups: [], owner: {}, link: null };
  let points = 0, visits = 0;
  const countPoints = (amount: number) => {
    points += amount;
    if (points > maxScenePoints) throw new RangeError('Scene exceeds the 2000000-point geometry budget. Export pages or reduce diagram size.');
  };
  const add = (type: ExcalidrawElement['type'], box: Box, scope: Scope, path: string, parts: Partial<ExcalidrawElement> = {}) => {
    if (scene.elements.length >= maxSceneElements)
      throw new RangeError('Scene exceeds the 100000-element budget. Export pages or reduce diagram size.');
    Object.values(box).forEach(finite);
    const hash = digest(path), id = 'inkstick-' + hash.slice(0, 24), seed = Number.parseInt(hash.slice(24, 31), 16) + 1;
    const element: ExcalidrawElement = {
      id, type, ...box, angle: 0, strokeColor: '#000000', backgroundColor: 'transparent', fillStyle: 'solid',
      strokeWidth: 1, strokeStyle: 'solid', roughness: 0, opacity: scope.alpha * 100, roundness: null, seed,
      version: 1, versionNonce: seed, index: null, isDeleted: false, groupIds: [...scope.groups].reverse(),
      frameId: null, boundElements: null, updated: 0, created: null, link: scope.link, locked: false,
      customData: { inkstick: { version: 1, kind: 'primitive', owner: scope.owner, svgPath: path } }, ...parts,
    };
    scene.elements.push(element);
    return element;
  };
  add('rectangle', page, neutral, '@document', { strokeColor: 'transparent', strokeWidth: 0, opacity: 0, locked: true,
    customData: { inkstick: { ...sidecar } } });

  function fallback(node: Element, scope: Scope, path: string, reason: string): void {
    const image = raster.image(node, reason);
    if (!image) return;
    const fileId = image.sha256!;
    scene.files[fileId] ??= { id: fileId, mimeType: 'image/png', dataURL: 'data:image/png;base64,' + image.data.toString('base64'),
      created: 0, lastRetrieved: 0 };
    const text = node.localName === 'text' ? node.textContent ?? '' : undefined;
    const element = add('image', image.bounds, scope, path, { fileId, status: 'saved', scale: [1, 1], crop: null, opacity: 100 });
    const appearance = text === undefined ? {} : { text };
    Object.assign(element.customData.inkstick, { appearance: reason, ...appearance });
    sidecar.fallbacks.push({ elementId: element.id, reason, owner: scope.owner, ...appearance });
  }

  function line(vertices: Point[], closed: boolean, scope: Scope, path: string, stroke: string, fill: string, pen: number, opacity: number): void {
    const first = vertices[0]!;
    if (vertices.every(point => samePoint(point, first))) {
      if (pen > 0 && stroke !== 'transparent') {
        const [x, y] = first;
        add('ellipse', { x: x - pen / 2, y: y - pen / 2, width: pen, height: pen }, scope, path,
          { strokeColor: 'transparent', backgroundColor: stroke, strokeWidth: 0, opacity });
      }
      return;
    }
    // The editor stores linear points relative to the first vertex. The
    // duplicated closing point also preserves filled heads in older readers.
    // See Excalidraw packages/element/src/types.ts at ed10ac7.
    if (closed && !samePoint(first, vertices.at(-1)!)) vertices = [...vertices, first];
    countPoints(vertices.length);
    add('line', { ...scenePointBounds(vertices), x: first[0], y: first[1] }, scope, path,
      { points: vertices.map(([x, y]) => [x - first[0], y - first[1]]), polygon: closed, strokeColor: stroke,
        backgroundColor: fill, strokeWidth: pen, opacity, startBinding: null, endBinding: null, startArrowhead: null, endArrowhead: null });
  }

  function writeText(node: Element, scope: Scope, path: string, fill: Color, stroke: Color, uniform: boolean): void {
    const { style, matrix } = scope;
    const metrics = excalidrawTextMetrics();
    const text = node.textContent ?? '';
    if (!text || !fill.alpha) return;
    // Excalidraw scene schema v2 ties editable text to an editor font ID.
    // Use an embedded file for a captured face's appearance. The source
    // sidecar still preserves its authored characters and font snapshot.
    // https://plus.excalidraw.com/docs/sdk/codebase/json-schema#excalidraw-files
    if (svgFontFamily(style['font-family']) !== metrics.family || !uniform || stroke.alpha || children(node).length ||
      (style['font-style'] && style['font-style'] !== 'normal') ||
      (style['font-weight'] && !['400', 'normal'].includes(style['font-weight'])) ||
      (style['text-decoration'] && style['text-decoration'] !== 'none')) {
      fallback(node, scope, path, 'font, typography or transformed text');
      return;
    }
    const size = svgLength(style['font-size'], 16) * matrix[0];
    if (size <= 0) return;
    const font = svgBundledFont(metrics.family)!;
    if ([...text].some(char => !font.hasGlyphForCodePoint(char.codePointAt(0)!))) {
      fallback(node, scope, path, 'glyph outside the shared editor font');
      return;
    }
    const [x, baseline] = apply([svgLength(style.x, 0, scope.width), svgLength(style.y, 0, scope.height)], matrix);
    const advance = metrics.measure(text, size);
    const alignment = style['text-anchor'] === 'middle' ? 0.5 : style['text-anchor'] === 'end' ? 1 : 0;
    const box = { x: x - advance * alignment, y: baseline - metrics.baseline(size), width: advance, height: size * 1.25 };
    const state = sceneClipState(box, scope.clip);
    if (state === 'partial') fallback(node, scope, path, 'partial page or viewport clipping');
    // The pinned editor constants assign ID 5 to Excalifont.
    else if (state === 'inside') add('text', box, scope, path, { strokeColor: fill.hex, opacity: fill.alpha * 100,
      fontSize: size, fontFamily: 5, baseFontSize: null, text, originalText: text, textAlign: 'left', verticalAlign: 'top',
      containerId: null, autoResize: true, lineHeight: 1.25 });
  }

  function draw(node: Element, scope: Scope, path: string): void {
    const name = node.localName ?? '', { style, matrix } = scope;
    const fill = sceneColor(style.fill ?? '#000000', style.color), stroke = sceneColor(style.stroke ?? 'none', style.color);
    if (!fill || !stroke) return fallback(node, scope, path, 'gradient or patterned paint');
    fill.alpha *= scope.alpha * alpha(style['fill-opacity']);
    stroke.alpha *= scope.alpha * alpha(style['stroke-opacity']);
    if (!fill.alpha) fill.hex = 'transparent';
    if (!stroke.alpha) stroke.hex = 'transparent';
    if (!fill.alpha && !stroke.alpha) return;
    const [a, b, c, d] = matrix, scale = Math.hypot(a, b);
    const uniform = axisAligned(matrix) && a > 0 && Math.abs(a - d) < 1e-8;
    if (name === 'text') return writeText(node, scope, path, fill, stroke, uniform);
    if (alpha(style.opacity) !== 1 && fill.alpha && stroke.alpha)
      return fallback(node, scope, path, 'atomic fill and stroke opacity');
    if (stroke.alpha && (Math.abs(scale - Math.hypot(c, d)) > 1e-8 || Math.abs(a * c + b * d) > 1e-8))
      return fallback(node, scope, path, 'nonuniform stroke transform');
    const pen = svgLength(style['stroke-width'], 1) * scale;
    if (pen < 0) throw new RangeError('Scene stroke width must be nonnegative.');
    const dash = svgNumbers(style['stroke-dasharray'] === 'none' ? '' : style['stroke-dasharray'] ?? '')
      .map(value => value * scale);
    if (dash.some(length => length < 0)) throw new RangeError('Scene stroke dashes must be nonnegative.');
    const gapPattern = dash.length % 2 ? [...dash, ...dash] : dash;
    const hasGaps = gapPattern.some((length, index) => index % 2 === 1 && length > 0);
    if (['rect', 'ellipse', 'circle'].includes(name) && uniform && !hasGaps && (fill.alpha === stroke.alpha || !fill.alpha || !stroke.alpha)) {
      const { box, radius } = primitiveBox(name, scope);
      if (box.width <= 0 || box.height <= 0) return;
      const state = sceneClipState(box, scope.clip, stroke.alpha ? pen / 2 : 0);
      if (state === 'partial') return fallback(node, scope, path, 'partial page or viewport clipping');
      if (state === 'outside') return;
      const background = name === 'rect' && node.parentNode === root && style.width === '100%' && style.height === '100%';
      const bothRadii = svgLength(style.rx, svgLength(style.ry, 0)) === svgLength(style.ry, svgLength(style.rx, 0));
      if (name === 'rect' && !bothRadii) return fallback(node, scope, path, 'unequal rectangle corner radii');
      add(name === 'rect' ? 'rectangle' : 'ellipse', box, scope, path, { backgroundColor: fill.hex, strokeColor: stroke.hex,
        strokeWidth: pen, opacity: (fill.alpha || stroke.alpha) * 100, locked: background,
        ...(name === 'rect' && radius > 0 && { roundness: { type: 3, value: radius } }) });
      if (background && fill.alpha === 1) scene.appState.viewBackgroundColor = fill.hex;
      return;
    }
    if (name === 'image' || name === 'use') return fallback(node, scope, path, 'embedded artwork');
    const geometry = svgShape(node, scope);
    if (!geometry) return fallback(node, scope, path, 'SVG primitive ' + name);
    writePath(node, scope, path, transformPath(geometry, matrix), fill, stroke, pen, hasGaps ? dash : [], scale);
  }

  function writePath(node: Element, scope: Scope, path: string, geometry: Segment[], fill: Color, stroke: Color,
    pen: number, dash: number[], scale: number): void {
    const bounds = pathBounds(geometry);
    if (!bounds) return;
    const state = sceneClipState(bounds, scope.clip, stroke.alpha ? pen / 2 + 0.1 : 0);
    if (state === 'outside') return;
    if (state === 'partial') return fallback(node, scope, path, 'partial page or viewport clipping');
    const subpaths = flattenScenePath(geometry, countPoints);
    if (fill.alpha && subpaths.length > 1) return fallback(node, scope, path, 'compound filled path');
    let index = 0;
    const fillRuns = () => {
      if (fill.alpha) for (const { points } of subpaths)
        line(points, true, scope, path + '/fill/' + index++, 'transparent', fill.hex, 0, fill.alpha * 100);
    };
    const strokeRuns = () => {
      if (!stroke.alpha || !pen) return;
      const runs = dash.length ? flattenScenePath(dashVectorPath(geometry, dash,
        svgLength(scope.style['stroke-dashoffset'], 0) * scale), countPoints) : subpaths;
      for (const run of runs) line(run.points, run.closed, scope, path + '/stroke/' + index++,
        stroke.hex, 'transparent', pen, stroke.alpha * 100);
    };
    const strokeFirst = scope.style['paint-order']?.startsWith('stroke');
    if (strokeFirst) { strokeRuns(); fillRuns(); } else { fillRuns(); strokeRuns(); }
  }

  function visit(node: Element, parent: Scope, path: string, depth: number): void {
    if (++visits > 800_000 || depth > 128) throw new RangeError('Scene exceeds 800000 nodes or 128 SVG levels.');
    const name = node.localName ?? '';
    if (skipped.has(name) || node.getAttribute('data-link-hit-area') === 'true' ||
      node.hasAttribute('data-svg-floating-header') || node.hasAttribute('data-svg-pin')) return;
    const style = svgStyle(node, parent.style);
    if (style.display === 'none' || style.visibility === 'hidden') return;
    const ownAlpha = alpha(style.opacity);
    if (!ownAlpha) return;
    const scope: Scope = { ...parent, style, alpha: parent.alpha * ownAlpha,
      matrix: compose(parent.matrix, svgTransform(node.getAttribute('transform') ?? '')) };
    const owner = Array.from(node.attributes).filter(attr => ownerField.test(attr.name));
    if (owner.length) {
      scope.owner = { ...parent.owner, ...Object.fromEntries(owner.map(attr => [attr.name.slice(5), attr.value])) };
      scope.groups = [...parent.groups, 'inkstick-group-' + digest(path).slice(0, 24)];
    }
    const href = name === 'a' ? node.getAttribute('href') ?? node.getAttribute('xlink:href') : null;
    if (href !== null && supportedHyperlinkTarget(href)) scope.link = href;
    if (name === 'svg') {
      const x = svgLength(style.x, 0, parent.width), y = svgLength(style.y, 0, parent.height);
      const w = node === root ? width : svgLength(style.width, parent.width, parent.width);
      const h = node === root ? height : svgLength(style.height, parent.height, parent.height);
      if (w <= 0 || h <= 0) return;
      if (node !== root && style.overflow !== 'visible') {
        if (!axisAligned(scope.matrix)) return fallback(node, scope, path, 'clipping, mask or filter');
        const bounds = scenePointBounds([apply([x, y], scope.matrix), apply([x + w, y + h], scope.matrix)]);
        scope.clip = intersectBoxes(scope.clip, bounds);
      }
      const view = svgViewport(node, w, h);
      scope.matrix = compose(scope.matrix, compose(translate(x, y), view.matrix));
      scope.width = view.width;
      scope.height = view.height;
    }
    if (style['clip-path'] && style['clip-path'] !== 'none') {
      const clip = rectangularClip(style, scope, resources);
      if (!clip) return fallback(node, scope, path, 'clipping, mask or filter');
      scope.clip = intersectBoxes(scope.clip, clip);
    }
    if (!scope.clip.width || !scope.clip.height) return;
    if (['filter', 'mask', 'mix-blend-mode'].some(key => style[key] && !['none', 'normal'].includes(style[key])))
      return fallback(node, scope, path, 'clipping, mask or filter');
    if (containers.has(name)) {
      const members = children(node);
      if (ownAlpha !== 1 && members.length > 1) return fallback(node, scope, path, 'group opacity');
      members.forEach((child, index) => visit(child, scope, path + '/' + index, depth + 1));
    } else draw(node, scope, path);
  }

  visit(root, neutral, '0', 0);
  const json = JSON.stringify(scene, null, 2) + '\n';
  if (Buffer.byteLength(json) > maxSceneBytes)
    throw new RangeError('Excalidraw output exceeds 128 million bytes. Export pages or omit source metadata.');
  return { scene, json, sidecar, width, height };
}
