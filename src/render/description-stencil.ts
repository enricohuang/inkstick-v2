import type { DescriptionShape, DiagramNode, FrameStyle, GraphDiagram, TextStyle } from '../model.js';
import { descriptionShapeDefinitions } from '../description-shapes.js';
import type { DrawingSurface, Point } from './canvas.js';
import { drawCollectionsStencil } from './collections-stencil.js';
import { componentGutter, componentView, drawArtifact, drawComponent, stencilBodyPaint } from './component.js';
import { boxCorners } from './corners.js';
import { descriptionInset, drawDescriptionProse, measureDescriptionProse } from './description-prose.js';
import type { PlacedEdge, PlacedNode } from './graph.js';
import { descriptionCircleCenter, descriptionCircleRadius } from './interface-symbol.js';
import { polygonReception, type Rectangle } from './orthogonal-routing.js';
import { ovalPadding } from './oval-description-layout.js';
import { drawPeopleStencil, peopleStencil } from './people-stencil.js';
import { nodeStereotypeLabels } from '../stereotypes.js';
import { drawStyledCaption, measureStyledCaption } from './styled-caption.js';
import { escapeXml, LINE_HEIGHT, measureCaptionRows, type TextMetrics } from './text.js';

const isOval = (shape: DescriptionShape) => shape === 'storage' || shape === 'usecase' || shape === 'usecase-business';
export const cardCornerRadius = 12;
const proseInset = (shape: DescriptionShape) => isOval(shape) || ['action', 'cloud', 'hexagon', 'process'].includes(shape)
  ? 36 : descriptionInset;

export function measureDescriptionStencil(node: DiagramNode, shape: DescriptionShape, text: TextMetrics,
  delimiters: GraphDiagram['stereotypeDelimiters'],
  typography?: Record<'node-header' | 'node-stereotype', TextStyle | undefined>, showStereotypes = true) {
  const style = componentView(node);
  const external = descriptionShapeDefinitions[shape].externalLabel;
  const tallHeader = ['artifact', 'database', 'folder', 'node', 'package'].includes(shape)
    || shape === 'component' && (style === undefined || style === 'uml2');
  const top = external ? peopleStencil(shape)?.captionTop ?? 48 : tallHeader ? 42 : 20;
  // PlantUML Deployment, “Declaring element”. The header and stereotype
  // can sit inside or outside the stencil. Measure the selected typography
  // with the same face used by drawing so either placement retains its fit.
  // https://plantuml.com/deployment-diagram
  const rows = (value: string, appearance?: TextStyle, italic?: boolean) => appearance
    ? measureStyledCaption(value, 280, text, appearance, { underline: false, italic })
    : measureCaptionRows(value, 280, text).map(row => ({ ...row, underline: false }));
  const stereotypeText = typography?.['node-stereotype'];
  const header = [
    ...(showStereotypes ? nodeStereotypeLabels(node, delimiters) : []).flatMap(label => rows(label, stereotypeText, stereotypeText?.italic ?? true)),
    ...rows(node.label ?? node.id, typography?.['node-header']),
    ...node.constraints.flatMap(value => rows(`{${value}}`)),
  ];
  const headerWidth = Math.max(0, ...header.map(row => row.width ?? text.measure(row.text)));
  const headerHeight = header.reduce((height, row) => height + (row.height ?? LINE_HEIGHT), top + 12);
  const prose = node.descriptionSections && measureDescriptionProse(node.descriptionSections, text);
  const width = Math.max(external ? 88 : 144, Math.max(headerWidth, prose?.width ?? 0) + 2 * proseInset(shape)) +
    (style === 'uml1' ? componentGutter : 0);
  // An explicitly empty scope has the same header and interior
  // clearance as a scope whose children are placed by graph layout.
  const clearance = node.container && shape !== 'storage' ? 50 : isOval(shape) || shape === 'cloud' || shape === 'database' ? 18 : 8;
  const height = Math.max(72, headerHeight + (prose?.height ?? 0) + clearance);
  if (isOval(shape)) {
    const padding = ovalPadding(width, height);
    return {
      node, header, compartments: [], ...(prose && { descriptionProse: prose }),
      width: width + 2 * padding.x,
      height: Math.max(height + 2 * padding.y, node.container ? headerHeight + padding.y + (prose?.height ?? 0) + 50 : 0),
      headerHeight: headerHeight + padding.y, descriptionTop: top + padding.y,
      descriptionInset: proseInset(shape) + padding.x,
    };
  }
  return { node, header, width, height, headerHeight, compartments: [], descriptionTop: top,
    ...(shape === 'frame' && { descriptionTab: Math.max(70, headerWidth + 28) }),
    ...(prose && { descriptionProse: prose }) };
}

export function drawDescriptionStencil(canvas: DrawingSurface, placed: PlacedNode, shape: DescriptionShape): void {
  const { node, x, y, width, height, header, headerHeight } = placed;
  const style = componentView(node);
  const paint = stencilBodyPaint(node);
  const tab = placed.descriptionTab === undefined ? undefined : Math.min(width - 12, placed.descriptionTab);
  canvas.group(`data-description-shape="${shape}"`, () => {
    switch (shape) {
      case 'component': return drawComponent(canvas, placed, style ?? 'uml2');
      case 'artifact': return drawArtifact(canvas, placed);
      case 'label':
        if (paint) canvas.frameFill(x, y, width, height, node.id, paint);
        return;
      case 'agent':
      case 'card': return canvas.roundedRectangle(x, y, width, height, shape === 'card' ? cardCornerRadius : 4, node.id, paint);
      case 'actor':
      case 'actor-business':
      case 'person':
        return drawPeopleStencil(canvas, placed, shape, paint);
      case 'file':
      case 'folder':
      case 'package': {
        const { outline, fold } = foldedOutline(shape, placed);
        canvas.outline(outline, node.id, false, paint, placed);
        canvas.group(`data-description-fold="${shape}"`, () => canvas.line(fold, node.id + ':fold'));
        return;
      }
      case 'action':
      case 'hexagon':
      case 'node':
      case 'process':
        canvas.outline(angledOutline(shape, placed), node.id, false, paint, placed);
        if (shape === 'node') {
          canvas.group('data-description-node-faces="true"', () => {
            const right = x + width;
            const shoulder = { x: right - nodeBevel, y: y + nodeBevel };
            canvas.line([{ x, y: shoulder.y }, shoulder, { x: right, y }], node.id + ':roof');
            canvas.line([shoulder, { x: shoulder.x, y: y + height }], node.id + ':side');
          });
        }
        return;
      case 'cloud':
        canvas.outline(cloudOutline(placed), node.id, false, paint, placed);
        return;
      case 'boundary':
      case 'circle':
      case 'control':
      case 'entity':
      case 'interface':
        return drawCircularStencil(canvas, placed, shape, paint);
      case 'collections':
        return drawCollectionsStencil(canvas, placed, paint);
      case 'database':
        return drawDatabase(canvas, placed, paint);
      case 'queue':
        canvas.outline(queueOutline(placed), node.id, false, paint, placed);
        canvas.group('data-description-queue-cap="true"', () => canvas.ellipse({
          x: x + width - queueCap, y: y + height / 2,
        }, 2 * queueCap, height, node.id + ':cap', false, { fill: 'none' }));
        return;
      case 'stack': {
        const [topLeft, topRight, bottomRight, bottomLeft] = stackFace(placed);
        canvas.group('data-description-stack="true"', () => {
          if (paint) canvas.frameFill(topLeft.x, y, topRight.x - topLeft.x, height, node.id, paint);
          canvas.line([{ x, y }, topLeft, bottomLeft, bottomRight, topRight, { x: x + width, y }], node.id + ':rim');
        });
        return;
      }
      case 'storage':
      case 'usecase':
      case 'usecase-business':
        // UML 2.5.1 §§18.1.4 and 18.2.5 use the ellipse for a UseCase
        // and permit its description. PlantUML “Business Usecase”
        // puts a diagonal across the lower-right of the outline.
        // https://www.omg.org/spec/UML/2.5.1/PDF
        // https://plantuml.com/use-case-diagram#business-use-case
        canvas.group(`data-description-${shape}="true"`, () => canvas.ellipse({ x: x + width / 2, y: y + height / 2 },
          width, height, node.id, false, { fill: paint?.background, fillStyle: paint?.fill }, placed));
        if (shape === 'usecase-business') canvas.group('data-business-usecase-slash="true"', () =>
          canvas.line([{ x: x + width * 0.84, y: y + height * 0.83 }, { x: x + width * 0.91, y: y + height * 0.21 }], node.id + ':business'));
        return;
      case 'frame':
      case 'rectangle': canvas.rectangle(x, y, width, height, node.id, false, paint, undefined, boxCorners(placed, node.style));
    }
    if (tab !== undefined) {
      // UML 2.5.1 Annex A, fig. A.1, uses a rectangular frame and a
      // cut-corner name tag. The tab sizes to the measured heading.
      // https://www.omg.org/spec/UML/2.5.1/PDF
      const bottom = y + headerHeight - 5;
      canvas.group('data-description-frame-tab="true"', () => canvas.line([
        { x, y: bottom }, { x: x + tab - 12, y: bottom }, { x: x + tab, y: bottom - 12 }, { x: x + tab, y },
      ], node.id + ':frame-tab'));
    }
  });
  let top = y + placed.descriptionTop!;
  const left = x + (style === 'uml1' ? componentGutter : 0);
  const headingRight = tab === undefined ? x + width : x + tab - 12;
  for (const row of header) {
    drawStyledCaption(canvas, row, left, headingRight, top, 'center', node.style?.background);
    top += row.height ?? LINE_HEIGHT;
  }
  const inset = placed.descriptionInset ?? proseInset(shape);
  if (placed.descriptionProse) drawDescriptionProse(canvas, placed.descriptionProse, node.id,
    left + inset, x + width - inset, y + headerHeight, {
      align: descriptionShapeDefinitions[shape].externalLabel ? 'center' : 'left',
      titledSeparator: shape === 'usecase' || shape === 'usecase-business' || shape === 'actor' || shape === 'actor-business',
    });
  if (node.regionLayout) {
    // UML 2.5.1 §14.2.4.4.1 separates the State header and its Regions.
    // A visual frame can present those same Regions below its heading.
    // https://www.omg.org/spec/UML/2.5.1/PDF
    const dividerY = y + headerHeight + (placed.descriptionProse?.height ?? 0);
    canvas.group(`data-state-region-header="${escapeXml(node.id)}"`, () =>
      canvas.line([{ x, y: dividerY }, { x: x + width, y: dividerY }], node.id + ':region-header'));
  }
}

/** PlantUML Deployment “Declaring element” shows a shared ball with an
 * exterior caption and a distinct mark for Boundary, Control and Entity.
 * UML 2.5.1 §10.4.4 recognizes the ball as a Provided Interface when the
 * canonical node carries that identity.
 * https://plantuml.com/deployment-diagram
 * https://www.omg.org/spec/UML/2.5.1/PDF */
function drawCircularStencil(canvas: DrawingSurface, placed: PlacedNode,
  shape: 'boundary' | 'circle' | 'control' | 'entity' | 'interface', paint?: FrameStyle): void {
  const center = descriptionCircleCenter(placed);
  const { x, y } = center;
  const key = placed.node.id, diameter = 2 * descriptionCircleRadius;
  canvas.ellipse(center, diameter, diameter, key, false, { fill: paint?.background, fillStyle: paint?.fill });
  if (shape === 'boundary') {
    canvas.line([{ x: x - 40, y: y - 14 }, { x: x - 40, y: y + 14 }], key + ':boundary');
    canvas.line([{ x: x - 40, y }, { x: x - descriptionCircleRadius, y }], key + ':stem');
  } else if (shape === 'control') {
    canvas.line([{ x: x - 9, y: y - 10 }, { x: x + 2, y: y - 16 }, { x, y: y - 5 }], key + ':control');
  } else if (shape === 'entity') {
    canvas.line([{ x: x - descriptionCircleRadius, y: y + 20 }, { x: x + descriptionCircleRadius, y: y + 20 }], key + ':entity');
  }
}

type FoldedShape = Extract<DescriptionShape, 'file' | 'folder' | 'package'>;

/** PlantUML Deployment “Declaring element” shows the file and folder
 * silhouettes. UML 2.5.1 §12.2.4 supplies the tabbed Package notation.
 * Use one outline for the visible face and the connector reception.
 * https://plantuml.com/deployment-diagram
 * https://www.omg.org/spec/UML/2.5.1/PDF */
function foldedOutline(shape: FoldedShape, { x, y, width, height }: Rectangle): { outline: Point[]; fold: Point[] } {
  const right = x + width, bottom = y + height;
  if (shape === 'file') {
    const flap = Math.min(18, width / 5);
    const paper = { x: right - flap, y };
    const tip = { x: right, y: y + Math.min(18, height / 4) };
    return {
      outline: [{ x, y }, paper, tip, { x: right, y: bottom }, { x, y: bottom }],
      fold: [paper, { x: paper.x, y: tip.y }, tip],
    };
  }
  const tab = Math.min(width * 0.45, 82), step = y + 20;
  const tip = { x: x + tab, y: step };
  return {
    outline: [{ x, y }, { x: x + Math.max(0, tab - width * 0.08), y }, tip,
      { x: right, y: step }, { x: right, y: bottom }, { x, y: bottom }],
    fold: [{ x, y: step }, tip],
  };
}

type AngledShape = Extract<DescriptionShape, 'action' | 'hexagon' | 'node' | 'process'>;
const nodeBevel = 16;

/** PlantUML Deployment “Declaring element” shows Action, Process and
 * Hexagon as shape choices in a structural view. Process has a notch
 * even on its receiving side. Node faces follow UML 2.5.1 §19.4.4.
 * https://plantuml.com/deployment-diagram
 * https://www.omg.org/spec/UML/2.5.1/PDF */
function angledOutline(shape: AngledShape, { x, y, width, height }: Rectangle): Point[] {
  const right = x + width, bottom = y + height, middle = y + height / 2;
  if (shape === 'node') return [
    { x, y: y + nodeBevel }, { x: x + nodeBevel, y }, { x: right, y },
    { x: right, y: bottom - nodeBevel }, { x: right - nodeBevel, y: bottom }, { x, y: bottom },
  ];
  const cut = Math.min(20, width / 5);
  const left = shape === 'hexagon' ? x + cut : x;
  const outline = [
    { x: left, y }, { x: right - cut, y }, { x: right, y: middle },
    { x: right - cut, y: bottom }, { x: left, y: bottom },
  ];
  if (shape === 'hexagon' || shape === 'process') outline.push({ x: shape === 'hexagon' ? x : x + cut, y: middle });
  return outline;
}

/** PlantUML Deployment “Declaring element” treats Cloud and Queue as
 * nestable stencils. The sampled contour also drives route reception,
 * which keeps links on the rounded hull at a noncentral offset.
 * https://plantuml.com/deployment-diagram */
function cloudOutline({ x, y, width, height }: Rectangle): Point[] {
  const outline: Point[] = [];
  const corner = 20, lobe = 5;
  const right = x + width, bottom = y + height;
  const span = (from: Point, to: Point, outward: Point) => {
    const count = Math.max(2, Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) / 24));
    const samples = count * 8;
    for (let sample = 0; sample < samples; sample++) {
      const fraction = sample / samples;
      const offset = lobe * Math.sin(Math.PI * (sample % 8) / 8);
      outline.push({
        x: from.x + fraction * (to.x - from.x) + outward.x * offset,
        y: from.y + fraction * (to.y - from.y) + outward.y * offset,
      });
    }
  };
  const turning = (cx: number, cy: number, start: number) => {
    for (let sample = 0; sample < 8; sample++) {
      const angle = start + sample * Math.PI / 16;
      outline.push({ x: cx + corner * Math.cos(angle), y: cy + corner * Math.sin(angle) });
    }
  };
  span({ x: x + corner, y: y + lobe }, { x: right - corner, y: y + lobe }, { x: 0, y: -1 });
  turning(right - corner, y + corner, 3 * Math.PI / 2);
  span({ x: right - lobe, y: y + corner }, { x: right - lobe, y: bottom - corner }, { x: 1, y: 0 });
  turning(right - corner, bottom - corner, 0);
  span({ x: right - corner, y: bottom - lobe }, { x: x + corner, y: bottom - lobe }, { x: 0, y: 1 });
  turning(x + corner, bottom - corner, Math.PI / 2);
  span({ x: x + lobe, y: bottom - corner }, { x: x + lobe, y: y + corner }, { x: -1, y: 0 });
  turning(x + corner, y + corner, Math.PI);
  return outline;
}

const queueCap = 12;

function queueOutline({ x, y, width, height }: Rectangle): Point[] {
  const outline: Point[] = [];
  const steps = 64, right = x + width;
  const cap = (xCenter: number, sign: number, top: number) => {
    for (let sample = 0; sample <= steps; sample++) {
      const fraction = sample / steps;
      const progression = fraction * fraction * (3 - 2 * fraction);
      const bulge = 4 * queueCap * fraction * (1 - fraction);
      outline.push({ x: xCenter + sign * bulge, y: top + sign * height * progression });
    }
  };
  cap(right - queueCap, 1, y);
  cap(x + queueCap, -1, y + height);
  return outline;
}

function databaseOutline({ x, y, width, height }: Rectangle, radius: number): Point[] {
  const steps = 64;
  const outline: Point[] = [];
  for (let sample = 0; sample <= steps; sample++) {
    const angle = Math.PI + sample * Math.PI / steps;
    outline.push({ x: x + width * (1 + Math.cos(angle)) / 2, y: y + radius * (1 + Math.sin(angle)) });
  }
  for (let sample = 0; sample <= steps; sample++) {
    const fraction = sample / steps;
    const progression = fraction * fraction * (3 - 2 * fraction);
    outline.push({ x: x + width * (1 - progression), y: y + height - radius + 4 * radius * fraction * (1 - fraction) });
  }
  return outline;
}

/** PlantUML Deployment “Declaring element” shows the Stack's open rim.
 * Reserve its interior face for the fill and connectors. The projecting
 * shoulders widen the drawing without moving a side reception point.
 * https://plantuml.com/deployment-diagram */
function stackFace({ x, y, width, height }: Rectangle): [Point, Point, Point, Point] {
  const left = x + 14, right = x + width - 14, bottom = y + height;
  return [{ x: left, y }, { x: right, y }, { x: right, y: bottom }, { x: left, y: bottom }];
}

function ellipseOutline({ x, y, width, height }: Rectangle): Point[] {
  return Array.from({ length: 96 }, (_, index) => {
    const angle = index * Math.PI / 48;
    return { x: x + width * (1 + Math.cos(angle)) / 2, y: y + height * (1 + Math.sin(angle)) / 2 };
  });
}

/** Share the drawn contour with the endpoint pass. An undefined outline
 * means that this stencil uses its full rectangular footprint. */
export function descriptionOutline(node: PlacedNode): Point[] | undefined {
  const shape = node.node.descriptionShape;
  if (shape === 'file' || shape === 'folder' || shape === 'package') return foldedOutline(shape, node).outline;
  if (shape === 'action' || shape === 'hexagon' || shape === 'node' || shape === 'process') return angledOutline(shape, node);
  if (shape === 'cloud') return cloudOutline(node);
  if (shape === 'queue') return queueOutline(node);
  if (shape === 'database') return databaseOutline(node, 15);
  if (shape === 'stack') return stackFace(node);
  if (shape && isOval(shape)) return ellipseOutline(node);
}

/** PlantUML Deployment “Declaring element” gives the database a cylinder
 * and cap. The compact Database kind shares the drawable with the
 * description stencil and uses its smaller heading and cap.
 * https://plantuml.com/deployment-diagram */
export function drawDatabase(canvas: DrawingSurface, placed: PlacedNode, paint?: FrameStyle): void {
  const { node, x, y, width } = placed;
  const radius = node.descriptionShape === 'database' ? 15 : 14;
  canvas.outline(databaseOutline(placed, radius), node.id, false, paint, placed);
  canvas.group('data-database-cap="true"', () => canvas.ellipse({ x: x + width / 2, y: y + radius },
    width, 2 * radius, node.id + ':cap', false,
    { fill: paint?.background, stroke: paint?.color, fillStyle: paint?.fill }, placed));
}

export function fitDescriptionEnds(nodes: readonly PlacedNode[], edges: readonly PlacedEdge[]): void {
  const outlines = new Map<string, Point[]>();
  for (const node of nodes) {
    const outline = descriptionOutline(node);
    if (outline) outlines.set(node.node.id, outline);
  }
  if (!outlines.size) return;
  for (const { edge, points } of edges) for (const end of ['from', 'to'] as const) {
    const outline = outlines.get(edge[end]);
    if (!outline || points.length < 2) continue;
    const index = end === 'from' ? 0 : points.length - 1;
    const point = points[index]!, next = points[index + (end === 'from' ? 1 : -1)]!;
    const horizontal = Math.abs(next.x - point.x) >= Math.abs(next.y - point.y);
    points[index] = polygonReception(outline, point, next, horizontal);
  }
}
