import { deflateRawSync } from 'node:zlib';
import { emojiArtifactNotice, svgHasEmojiLicense } from '../emoji-license.js';
import { mathArtifactNotice, svgHasMathLicense } from '../math-license.js';
import { extractDiagramMetadata, maxImageBytes } from '../image-metadata.js';
import { render, type RenderResult } from '../render.js';
import type { RenderOptions } from './backend.js';
import { decimalNumber as number } from './decimal-number.js';
import { svgBundledFontNotices } from './svg-fonts.js';
import { cjkFontPaths, svgHasCjkFontNotice } from './cjk-fonts.js';
import { svgExportPixels } from './svg-print-viewport.js';
import type { Box, Point } from './svg-scene.js';
import { rectangle, type Segment } from './svg-path.js';
import { svgLinkAreas, type SvgLinkArea } from './svg-link-areas.js';
import { svgVectorScene, type SceneColor, type VectorPath } from './svg-vector-scene.js';
import { escapeXml } from './text.js';
import { dashVectorPath } from './vector-dashes.js';
import type { VectorImage } from './svg-vector-raster.js';

export const vdxNamespace = 'http://schemas.microsoft.com/visio/2003/core';
export const vdxMimeType = 'application/vnd.visio';
export const maxVdxPageInches = 200;
export interface VdxOptions {
  /** Density multiplier for embedded appearance islands. */
  rasterScale?: number;
}
export interface VdxViewport {
  width: number;
  height: number;
  dpi: number;
  svgWidth: number;
  svgHeight: number;
  units: 'Visio inches';
}
export interface VdxFallback { shapeId: number; reason: string; bounds: Box; bytes: number }
export interface VdxResult extends VdxViewport {
  xml: string;
  mimeType: typeof vdxMimeType;
  shapeCount: number;
  pathCount: number;
  glyphCount: number;
  linkCount: number;
  fallbacks: VdxFallback[];
}

export type VdxRenderResult = RenderResult & VdxResult;

export function svgVdxViewport(svg: string): VdxViewport {
  const { svgWidth, svgHeight, dpi } = svgExportPixels(svg);
  const width = svgWidth / dpi, height = svgHeight / dpi;
  if (![dpi, width, height].every(value => Number.isFinite(value) && value > 0) ||
    width > maxVdxPageInches || height > maxVdxPageInches)
    throw new RangeError('VDX pages need positive finite dimensions up to 200 inches per side. Export page tiles or reduce sizing.');
  return { width, height, dpi, svgWidth, svgHeight, units: 'Visio inches' };
}

const cell = (tag: string, value: string | number) => `<${tag}>${escapeXml(String(value))}</${tag}>`;
const distance = (tag: string, value: number) => cell(tag, number(value));

// Visio 2003 SDK, PageSheet and Geom elements. The page pin uses inches above
// the bottom edge. Geometry rows are in inches above each shape's bottom
// edge. Reflect SVG y at both origins to preserve the measured placement.
// https://learn.microsoft.com/en-us/previous-versions/office/developer/office-2003/bb421645(v=office.11)
function shapeTransform(b: Box, view: VdxViewport): string {
  return '<XForm>' + distance('PinX', b.x / view.dpi) + distance('PinY', (view.svgHeight - b.y - b.height) / view.dpi) +
    distance('Width', Math.max(b.width, 1e-7) / view.dpi) + distance('Height', Math.max(b.height, 1e-7) / view.dpi) +
    '<LocPinX>0</LocPinX><LocPinY>0</LocPinY><Angle>0</Angle></XForm>';
}

// Visio 2003 SDK, Geom, and ShapeSheet NURBSTo / NURBS(). A single clamped
// degree-three spline with unit weights represents the same cubic. Coordinate
// type 1 selects local distances for both intermediate control points.
// https://learn.microsoft.com/en-us/previous-versions/office/developer/office-2003/aa197729(v=office.11)
// https://learn.microsoft.com/en-us/office/client-developer/visio/nurbs-function
function geometry(path: readonly Segment[], box: Box, dpi: number, fill: boolean, stroke: boolean): string {
  if (path.length > 100_000) throw new RangeError('VDX geometry exceeds 100000 rows per shape. Split complex artwork.');
  const local = ([x, y]: Point) => [number((x - box.x) / dpi), number((box.y + box.height - y) / dpi)] as const;
  const pointCells = (point: Point) => {
    const [x, y] = local(point);
    return cell('X', x) + cell('Y', y);
  };
  let start: Point = [0, 0];
  const rows = path.map((segment, index) => {
    const row = index + 1;
    if (segment.kind === 'cubic') {
      const [x1, y1] = local(segment.first), [x2, y2] = local(segment.second);
      const formula = `NURBS(1,3,1,1,${x1},${y1},0,1,${x2},${y2},0,1)`;
      return `<NURBSTo IX="${row}">${pointCells(segment.end)}<A>0</A><B>1</B><C>0</C><D>1</D>` +
        `<E F="${formula}">${formula}</E></NURBSTo>`;
    }
    if (segment.kind === 'move') start = segment.end;
    const tag = segment.kind === 'move' ? 'MoveTo' : 'LineTo';
    return `<${tag} IX="${row}">${pointCells(segment.kind === 'close' ? start : segment.end)}</${tag}>`;
  });
  return '<Geom IX="0">' + cell('NoFill', fill ? 0 : 1) + cell('NoLine', stroke ? 0 : 1) +
    '<NoShow>0</NoShow>' + rows.join('') + '</Geom>';
}

function vectorShape(operation: VectorPath, view: VdxViewport, id: number, color: (paint: SceneColor | null) => number): string {
  const { paint, path, bounds, label } = operation;
  const visibleStroke = !!paint.stroke && paint.width > 0;
  // Visio 2003 SDK, Line element. Transparency cells store the inverse of SVG alpha.
  // https://learn.microsoft.com/en-us/previous-versions/office/developer/office-2003/bb436066(v=office.11)
  const line = '<Line>' + distance('LineWeight', paint.width / view.dpi) + cell('LineColor', color(paint.stroke)) +
    cell('LinePattern', visibleStroke ? 1 : 0) + cell('LineCap', paint.cap === 'round' ? 0 : paint.cap === 'square' ? 2 : 1) +
    distance('LineColorTrans', 1 - (paint.stroke?.alpha ?? 1)) + '</Line>';
  const gradient = paint.fill && 'direction' in paint.fill ? paint.fill : undefined;
  const solid = paint.fill && 'hex' in paint.fill ? paint.fill : null;
  const foreground = gradient?.to ?? solid, background = gradient?.from ?? solid;
  // Visio 2003 SDK, FillPattern. The application palette indexes
  // 27 and 30 are orthogonal fills with native foreground/background stops.
  // https://learn.microsoft.com/en-us/previous-versions/office/developer/office-2003/aa223209(v=office.11)
  const fillPattern = gradient ? gradient.direction === 'horizontal' ? 27 : 30 : solid ? 1 : 0;
  const fill = '<Fill>' + cell('FillForegnd', color(foreground)) + cell('FillBkgnd', color(background)) +
    cell('FillPattern', fillPattern) + distance('FillForegndTrans', 1 - (foreground?.alpha ?? 1)) +
    distance('FillBkgndTrans', 1 - (background?.alpha ?? 1)) + '</Fill>';
  return `<Shape ID="${id}" NameU="Inkstick.${id}" Type="Shape">` + shapeTransform(bounds, view) + line + fill +
    geometry(path, bounds, view.dpi, !!paint.fill, visibleStroke) + (label ? cell('Data1', label) : '') + '</Shape>';
}

// Visio 2003 SDK, ForeignData. PNG pixels are passive drawing data. Their
// placement uses the same physical scale and axis conversion as native paths.
// https://learn.microsoft.com/en-us/previous-versions/office/developer/office-2003/aa197724(v=office.11)
function imageShape(operation: VectorImage, view: VdxViewport, id: number): string {
  const { bounds, data } = operation;
  return `<Shape ID="${id}" NameU="Inkstick.Media.${id}" Type="Foreign">` + shapeTransform(bounds, view) +
    '<Foreign><ImgOffsetX>0</ImgOffsetX><ImgOffsetY>0</ImgOffsetY>' +
    distance('ImgWidth', bounds.width / view.dpi) + distance('ImgHeight', bounds.height / view.dpi) +
    '</Foreign><ForeignData ForeignType="Bitmap" CompressionType="PNG">' + data.toString('base64') + '</ForeignData></Shape>';
}

// Visio 2003 SDK, Hyperlink row. Keep the measured hit area on a
// transparent shape and the URL in a passive Address cell.
// https://learn.microsoft.com/en-us/previous-versions/office/developer/office-2003/aa195695(v=office.11)
function linkShape(area: SvgLinkArea & { href: string }, view: VdxViewport, id: number): string {
  const { box, href } = area;
  const path = rectangle(box.x, box.y, box.width, box.height);
  return `<Shape ID="${id}" NameU="Inkstick.Link.${id}" Type="Shape">` + shapeTransform(box, view) +
    '<Line><LinePattern>0</LinePattern></Line><Fill><FillPattern>0</FillPattern></Fill>' +
    geometry(path, box, view.dpi, false, false) + '<Hyperlink Name="Link" NameU="Link">' +
    cell('Description', area.title ?? area.label) + cell('Address', href) +
    '<NewWindow>0</NewWindow><Default>1</Default><Invisible>0</Invisible></Hyperlink></Shape>';
}

export function svgToVdx(svg: string, options: VdxOptions = {}): VdxResult {
  const view = svgVdxViewport(svg);
  const scene = svgVectorScene(svg, { width: view.svgWidth, height: view.svgHeight }, {
    rasterScale: options.rasterScale ?? 2,
    pathFallbackReason: (path, paint, glyph) => {
      // Legacy Geom fills with even-odd ownership. Intersecting nonzero
      // contours need one appearance island to preserve the authored winding.
      if (!glyph && paint.fill && paint.fillRule === 'nonzero' && path.filter(segment => segment.kind === 'move').length > 1)
        return 'compound nonzero fill';
      if (paint.stroke && path.length > 2 && paint.join !== (paint.cap === 'round' ? 'round' : 'miter'))
        return 'pen joins unavailable in legacy VDX';
    },
  });
  const colors = new Map<string, number>();
  const color = (paint: SceneColor | null) => {
    const hex = paint?.hex ?? '#000000';
    const index = colors.get(hex) ?? colors.size;
    colors.set(hex, index);
    return index;
  };
  let shapeBytes = 0;
  const shapes: string[] = [];
  const fallbacks: VdxFallback[] = [];
  const addShape = (shape: string) => {
    shapeBytes += Buffer.byteLength(shape);
    if (shapeBytes > maxImageBytes) throw new RangeError('VDX shape data exceeds 128 million bytes. Export pages.');
    shapes.push(shape);
  };
  const add = (operation: VectorPath) => addShape(vectorShape(operation, view, shapes.length + 1, color));
  for (const operation of scene.operations) {
    if (operation.kind === 'image') {
      const shapeId = shapes.length + 1;
      const { reason, bounds, data } = operation;
      fallbacks.push({ shapeId, reason, bounds, bytes: data.length });
      addShape(imageShape(operation, view, shapeId));
      continue;
    }
    const { paint, path } = operation;
    if (!paint.stroke || !paint.dash.length) {
      add(operation);
      continue;
    }
    if (paint.fill) add({ ...operation, paint: { ...paint, stroke: null } });
    add({ ...operation, path: dashVectorPath(path, paint.dash, paint.dashOffset), paint: { ...paint, fill: null } });
  }
  // SVG hit-testing takes the first match. In a Visio page later shapes
  // sit above earlier ones, so put the more specific linked areas last.
  const links = scene.root.getElementsByTagName('a').length ?
    svgLinkAreas(svg, { width: view.svgWidth, height: view.svgHeight })
      .filter((area): area is SvgLinkArea & { href: string } => Boolean(area.href)) : [];
  for (const area of links.reverse()) addShape(linkShape(area, view, shapes.length + 1));

  const metadata = extractDiagramMetadata(svg);
  const record = metadata
    ? `<!-- Inkstick-Metadata-deflate-base64: ${deflateRawSync(Buffer.from(JSON.stringify(metadata))).toString('base64')} -->\n`
    : '';
  const title = scene.root.getElementsByTagName('title')[0]?.textContent ?? 'Inkstick diagram';
  const desc = scene.root.getElementsByTagName('desc')[0]?.textContent ?? '';
  const notices = [svgBundledFontNotices(svgHasCjkFontNotice(svg) || cjkFontPaths(svg).length > 0), ...scene.fontNotices];
  if (svgHasEmojiLicense(svg)) notices.push(emojiArtifactNotice);
  if (svgHasMathLicense(svg)) notices.push(mathArtifactNotice);
  const palette = Array.from(colors, ([hex, index]) => `<ColorEntry IX="${index}" RGB="${hex}"/>`).join('');
  const xml = '<?xml version="1.0" encoding="UTF-8"?>\n' + record +
    `<VisioDocument xmlns="${vdxNamespace}" xml:space="preserve"><DocumentProperties>` +
    cell('Title', title) + '<Creator>Inkstick</Creator>' + cell('Desc', desc + '\n\n' + notices.join('\n\n')) +
    '</DocumentProperties><Colors>' + palette + '</Colors><Pages><Page ID="0" Name="Diagram" NameU="Diagram">' +
    '<PageSheet><PageProps>' + distance('PageWidth', view.width) + distance('PageHeight', view.height) +
    '<PageScale>1</PageScale><DrawingScale>1</DrawingScale><DrawingScaleType>0</DrawingScaleType></PageProps></PageSheet><Shapes>' +
    shapes.join('\n') + '</Shapes></Page></Pages></VisioDocument>\n';
  if (Buffer.byteLength(xml) > maxImageBytes) throw new RangeError('VDX output exceeds 128 million bytes. Export pages or omit metadata.');
  return { xml, ...view, mimeType: vdxMimeType, shapeCount: shapes.length, pathCount: scene.pathCount,
    glyphCount: scene.glyphCount, linkCount: links.length, fallbacks };
}

/** Render through the selected measured backend, then encode one whole drawing. */
export async function renderVdx(input: unknown, options: RenderOptions & VdxOptions = {}): Promise<VdxRenderResult> {
  const image = await render(input, options);
  return { ...image, ...svgToVdx(image.svg, options) };
}
