import { activityViewShape } from '../activity-shapes.js';
import { drawActivityGlyph, fitActivityGlyph } from './activity-glyphs.js';
import { compactSymbolShadow } from './compact-shadow.js';
import type { DiagramNode, Direction, FrameStyle, GraphDiagram, Style } from '../model.js';
import { resolveStyle } from '../styles.js';
import { withTextAppearance } from '../text-appearance.js';
import { drawStyledCaption, measureStyledCaption, styledCaptionExtent } from './styled-caption.js';
import type { DrawingSurface, Point } from './canvas.js';
import { drawSmallStateSymbol, fitSmallStateSymbol, isStateHistory, measureHistoryMark, smallStateSymbols, stateConnectionPoint } from './state-pseudostates.js';
import type { PlacedEdge, PlacedNode } from './graph.js';
import { ellipseReception, polygonReception } from './orthogonal-routing.js';
import { captionRowsHeight, escapeXml, LINE_HEIGHT, type TextMetrics } from './text.js';
import { documentOutlineSamples, documentWaveBand } from './flowchart-document.js';

const boundaries = new Set<DiagramNode['kind']>(['initial', 'final', 'flow-final']);
const syncBars = new Set<DiagramNode['kind']>(['fork', 'join', 'synchronization']);
export const paintedCompactSymbols = new Set<DiagramNode['kind']>([...boundaries, ...syncBars, 'flow-connector', 'history', 'deep-history']);

function hasCompactPaint(style: Style | undefined): style is Style {
  return Boolean(style && (style.background !== undefined || style.fill !== undefined || style.color !== undefined ||
    style.strokeGradient !== undefined || style.line !== undefined || style.width !== undefined || style.dash !== undefined ||
    style.roughness !== undefined));
}
export function isSplitJunction(kind: DiagramNode['kind']): kind is 'split' | 'split-merge' {
  return kind === 'split' || kind === 'split-merge';
}
export const workflowShapes = new Set<DiagramNode['kind']>([
  'process', 'terminator', 'decision', 'merge', 'input-output', 'document', 'action', 'object-node', 'choice', 'split', 'split-merge', 'flow-connector', ...boundaries, ...syncBars, ...smallStateSymbols,
]);
export const workflowCaptionKinds = new Set<DiagramNode['kind']>([
  'process', 'terminator', 'decision', 'merge', 'input-output', 'document', 'action', 'object-node',
]);
const slope = 18;
const predicate = (node: DiagramNode) => node.kind === 'decision' || node.kind === 'merge' || node.kind === 'choice';
function conditionView(node: DiagramNode) {
  if (node.kind !== 'decision' && node.kind !== 'merge') return;
  if (node.style?.mergeStyle === 'diamond') return 'inside-diamond';
  return node.style?.mergeStyle ?? node.style?.conditionStyle;
}

const inside = (node: DiagramNode) => conditionView(node) === 'inside';
export const externalConditionCaption = (node: DiagramNode): boolean => conditionView(node) === 'diamond';

export function workflowMergeLine(node: DiagramNode): 'hline' | 'wire' | undefined {
  const view = conditionView(node);
  return view === 'hline' || view === 'wire' ? view : undefined;
}

type WirePaint = Pick<FrameStyle, 'color' | 'width' | 'line' | 'dash' | 'roughness' | 'strokeGradient'>;
/** PlantUML Activity “Condition End Style” draws a convergence line.
 * An elseif wire uses the applicable flow pen. This preserves the
 * layout junction and lets an inline stroke override the shared rule.
 * https://plantuml.com/activity-diagram-beta#27fee13230d4c6de */
export function workflowWirePaint(diagram: GraphDiagram, node: DiagramNode): WirePaint {
  const kind = diagram.edges.find(edge => edge.to === node.id &&
    (edge.kind === 'control-flow' || edge.kind === 'object-flow'))?.kind ?? 'control-flow';
  const style = resolveStyle(diagram, { target: 'edge', kind }, node.style);
  const { color, width, line, dash, roughness, strokeGradient } = style ?? {};
  return { color, width, line, dash, roughness, strokeGradient };
}

const rounded = (node: DiagramNode) => node.kind === 'state' || node.kind === 'action' || node.kind === 'terminator' || boundaries.has(node.kind);

export function measureWorkflow(
  node: DiagramNode, header: PlacedNode['header'], text: TextMetrics, direction: Direction,
): Pick<PlacedNode, 'node' | 'header' | 'width' | 'height' | 'headerHeight' | 'compartments' | 'historyMark'> {
  if (stateConnectionPoint(node)) {
    // The circle occupies the top of the layout box. A measured caption
    // below it leaves the complete circle available to transition endpoints.
    const width = Math.max(42, ...header.map(row => text.measure(row.text) + 27));
    const height = 38 + header.length * LINE_HEIGHT;
    return { node, header, width, height, headerHeight: height, compartments: [] };
  }
  if (isStateHistory(node)) {
    const historyMark = measureHistoryMark(node, text);
    const width = Math.max(34, historyMark.extent.width + 6);
    const height = Math.max(34, historyMark.extent.height + 6);
    return { node, header: [], width, height, headerHeight: height, compartments: [], historyMark };
  }
  if (smallStateSymbols.has(node.kind)) {
    return { node, header: [], width: 34, height: 34, headerHeight: 34, compartments: [] };
  }
  if (syncBars.has(node.kind) || isSplitJunction(node.kind)) {
    // UML 2.5.1 §15.3.4.2 permits either orientation for Fork and Join
    // bars. PlantUML Activity “Split processing” draws a thin line.
    // https://www.omg.org/spec/UML/2.5.1/PDF
    // https://plantuml.com/activity-diagram-beta#39d488a91ed5c8d2
    const vertical = direction === 'left' || direction === 'right';
    const thickness = isSplitJunction(node.kind) ? 2 : 12;
    const [width, height] = vertical ? [thickness, 110] : [110, thickness];
    return { node, header: [], width, height, headerHeight: height, compartments: [] };
  }
  if (node.kind === 'flow-connector') {
    // UML 2.5.1 §15.2.4, Figure 15.6, depicts a caption inside a
    // circle. Inkstick keeps a PlantUML connector as a view vertex,
    // so authored incident flows can address its measured outline.
    // https://www.omg.org/spec/UML/2.5.1/PDF
    // https://plantuml.com/activity-diagram-beta#f058a88644c5632e
    const size = Math.max(36, captionRowsHeight(header) + 12,
      ...header.map(row => (row.width ?? text.measure(row.text)) + 22));
    return { node, header, width: size, height: size, headerHeight: size, compartments: [] };
  }
  if (boundaries.has(node.kind)) {
    const size = node.kind === 'initial' ? 24 : 32;
    return { node, header: [], width: size, height: size, headerHeight: size, compartments: [] };
  }
  // PlantUML Activity “Change shape” keeps the action caption on the
  // chosen contour. Use the measured rows for the header band and its
  // reception size, including captions above a time-event icon.
  // https://plantuml.com/activity-diagram-beta
  const measuredCaption = workflowCaptionKinds.has(node.kind);
  const defaultSize = inside(node) ? 15 : undefined;
  const labelWidth = Math.max(0, ...header.map(row => (measuredCaption ? row.width : undefined) ?? text.measure(row.text, defaultSize)));
  const labelHeight = measuredCaption ? captionRowsHeight(header) : header.length * LINE_HEIGHT;
  const shape = activityViewShape(node);
  if (shape === 'time-event') {
    const headerHeight = labelHeight + 10;
    return { node, header, width: Math.max(50, labelWidth + 24),
      height: headerHeight + 38, headerHeight, compartments: [] };
  }
  if (shape === 'icon') {
    const height = Math.max(28, labelHeight + 8);
    return { node, header, width: Math.max(35, labelWidth + 16),
      height, headerHeight: height, compartments: [] };
  }
  if (workflowMergeLine(node)) {
    const caption = node.label ?? node.id;
    const appearance = text.terminal ? {} : withTextAppearance(node.style?.text, node.headerTextStyle ?? {});
    const labelWidth = caption ? styledCaptionExtent(measureStyledCaption(caption, 330, text, { size: 15, ...appearance }, {})).width : 0;
    const vertical = direction === 'left' || direction === 'right';
    const width = vertical ? 2 : Math.max(110, labelWidth + 24);
    const height = vertical ? 110 : 2;
    return { node, header, width, height, headerHeight: height, compartments: [] };
  }
  if (externalConditionCaption(node)) return { node, header, width: 46, height: 46, headerHeight: 46, compartments: [] };
  let width = Math.max(144, labelWidth + 40);
  let height = labelHeight + 24;
  if (inside(node)) {
    width = Math.max(46, labelWidth + 40);
    height = Math.max(46, labelHeight + 18);
  } else if (predicate(node)) {
    width = labelWidth ? Math.max(144, labelWidth * 1.4 + 40) : 46;
    height = labelWidth ? Math.max(94, labelHeight * 1.5 + 32) : 46;
  }
  if (node.kind === 'input-output') width += slope * 2;
  if (node.kind === 'document') height += documentWaveBand;
  return { node, header, width, height, headerHeight: height, compartments: [] };
}

function corners({ node, x, y, width, height }: PlacedNode): Point[] {
  const right = x + width;
  const bottom = y + height;
  if (inside(node)) {
    // PlantUML's default modern condition view uses clipped corners and a
    // parallel caption band. Canonical decisions still default to UML diamonds.
    const bevel = Math.min(20, width / 4);
    return [{ x: x + bevel, y }, { x: right - bevel, y }, { x: right, y: y + height / 2 },
      { x: right - bevel, y: bottom }, { x: x + bevel, y: bottom }, { x, y: y + height / 2 }];
  }
  if (predicate(node)) {
    return [{ x: x + width / 2, y }, { x: right, y: y + height / 2 },
      { x: x + width / 2, y: bottom }, { x, y: y + height / 2 }];
  }
  return [{ x: x + slope, y }, { x: right, y }, { x: right - slope, y: bottom }, { x, y: bottom }];
}

function cornerRadius(node: PlacedNode): number {
  return Math.min(node.node.kind === 'action' || node.node.kind === 'state' ? 14 : 30, node.width / 2, node.height / 2);
}

export function drawWorkflow(canvas: DrawingSurface, node: PlacedNode, visibleJunction = true): void {
  const { id, kind } = node.node;
  const { x, y, width, height } = node;
  const condition = conditionView(node.node);
  const view = condition ? ` data-condition-view="${condition}"` : '';
  canvas.group(`data-node="${escapeXml(id)}" data-kind="${kind}" data-workflow-shape="${kind}"${view}`, () => {
    const shadow = compactSymbolShadow(node);
    if (shadow) canvas.symbolShadow(shadow);
    if (smallStateSymbols.has(kind)) {
      drawSmallStateSymbol(canvas, node);
      return;
    }
    if (syncBars.has(kind)) {
      const style = node.node.style;
      canvas.inkRectangle(x, y, width, height, 3, hasCompactPaint(style) ? { key: id, style } : undefined);
      return;
    }
    if (isSplitJunction(kind)) {
      if (visibleJunction) {
        const points = width > height ? [{ x, y: y + height / 2 }, { x: x + width, y: y + height / 2 }]
          : [{ x: x + width / 2, y }, { x: x + width / 2, y: y + height }];
        canvas.line(points, id + ':junction', false, node.node.style);
      }
      return;
    }
    if (condition === 'hline' || condition === 'wire') {
      const points = width > height
        ? [{ x, y: y + height / 2 }, { x: x + width, y: y + height / 2 }]
        : [{ x: x + width / 2, y }, { x: x + width / 2, y: y + height }];
      const paint = condition === 'wire' ? node.wirePaint : node.node.style;
      canvas.line(points, id + ':merge', false, { ...paint, width: paint?.width ?? 2 });
      return;
    }
    if (boundaries.has(kind)) {
      drawActivityBoundary(canvas, node);
      return;
    }
    const shape = activityViewShape(node.node);
    if (kind === 'flow-connector') {
      const style = node.node.style;
      canvas.ellipse({ x: x + width / 2, y: y + height / 2 }, width, height, id, false,
        { fill: style?.background, fillStyle: style?.fill, outline: style }, node);
    } else if (shape && (shape !== 'object' || node.node.activityShape)) drawActivityGlyph(canvas, node, shape);
    else if (kind === 'document') canvas.flowchartDocument(node, id, node.node.style);
    else if (kind === 'process' || kind === 'object-node') canvas.rectangle(x, y, width, height, id, false, node.node.style);
    else if (kind === 'terminator' || kind === 'action')
      canvas.roundedRectangle(x, y, width, height, cornerRadius(node), id, node.node.style, true);
    else canvas.outline(corners(node), id, false, node.node.style);
    if (externalConditionCaption(node.node)) return;
    const captionHeight = kind === 'document' ? height - documentWaveBand : height;
    let top = shape === 'time-event' ? y + 5 : y + (captionHeight - captionRowsHeight(node.header)) / 2;
    const measuredCaption = workflowCaptionKinds.has(kind);
    for (const row of node.header) {
      if (measuredCaption && row.appearance)
        drawStyledCaption(canvas, row, x + 18, x + width - 18, top, 'center', node.node.style?.background);
      else canvas.text(row.text, x + width / 2, top, inside(node.node) ? 15 : undefined);
      top += measuredCaption ? row.height ?? LINE_HEIGHT : LINE_HEIGHT;
    }
  }, node.node.link, node);
}

function drawActivityBoundary(canvas: DrawingSurface, { node, x, y, width, height }: PlacedNode): void {
  const center = { x: x + width / 2, y: y + height / 2 };
  // OMG UML 2.5.1 §15.3.4 distinguishes terminating the Activity from
  // terminating one flow. Paint the final ring and flow-final cross separately.
  const style = node.style;
  const hasPaint = hasCompactPaint(style);
  if (hasPaint && node.kind === 'initial') {
    canvas.ellipse(center, width, height, node.id, true,
      { fill: style.background, fillStyle: style.fill, outline: style }, { x, y, width, height });
    return;
  }
  if (hasPaint && node.kind === 'final') {
    // The ring uses the outline channel. Keep the center's fill
    // independent so an authored contour preserves the final symbol.
    const bounds = { x, y, width, height };
    canvas.ellipse(center, width, height, node.id, false, { fillStyle: 'none', outline: style }, bounds);
    canvas.ellipse(center, width - 11, height - 11, `${node.id}:inner`, true,
      { fill: style.background, fillStyle: style.fill, outline: { ...style, width: 1, line: 'solid', dash: [] } }, bounds);
    return;
  }
  const flowRing = hasPaint && node.kind === 'flow-final' ? { fillStyle: 'none' as const, outline: style } : undefined;
  canvas.ellipse(center, width, height, node.id, node.kind === 'initial', flowRing, { x, y, width, height });
  if (node.kind === 'final') canvas.ellipse(center, width - 11, height - 11, `${node.id}:inner`, true);
  if (node.kind === 'flow-final') {
    for (const side of [-1, 1]) canvas.line([
      { x: center.x - 8, y: center.y + side * 8 }, { x: center.x + 8, y: center.y - side * 8 },
    ], `${node.id}:cross:${side}`, false, hasPaint ?
      { color: style.color, strokeGradient: style.strokeGradient, width: 2.5, line: 'solid' } : undefined);
  }
}

export function fitWorkflowEnds(nodes: readonly PlacedNode[], edges: readonly PlacedEdge[]): void {
  const shapes = new Map(nodes.filter(({ node }) => activityViewShape(node) || rounded(node) || predicate(node) || node.kind === 'input-output' || node.kind === 'document' || node.kind === 'flow-connector' || smallStateSymbols.has(node.kind) || isSplitJunction(node.kind))
    .map(node => [node.node.id, node]));
  if (!shapes.size) return;
  for (const { edge, points } of edges) for (const end of ['from', 'to'] as const) {
    const node = shapes.get(edge[end]);
    if (!node || points.length < 2) continue;
    const shape = activityViewShape(node.node);
    if (shape && (shape !== 'object' || node.node.activityShape)) {
      fitActivityGlyph(node, points, end === 'from', shape);
      continue;
    }
    if (shape === 'object') continue;
    if (smallStateSymbols.has(node.node.kind)) {
      fitSmallStateSymbol(node, points, end);
      continue;
    }
    const index = end === 'from' ? 0 : points.length - 1;
    const point = points[index]!;
    if (isSplitJunction(node.node.kind) || workflowMergeLine(node.node)) {
      // The provider routes to a two-unit footprint. The visible line
      // lies through its center, including when a branch touches an end.
      points[index] = node.width > node.height
        ? { x: Math.min(node.x + node.width, Math.max(node.x, point.x)), y: node.y + node.height / 2 }
        : { x: node.x + node.width / 2, y: Math.min(node.y + node.height, Math.max(node.y, point.y)) };
      continue;
    }
    const next = points[index + (end === 'from' ? 1 : -1)]!;
    const horizontal = Math.abs(next.x - point.x) >= Math.abs(next.y - point.y);
    // Preserve the perpendicular coordinate on both sides of the edge.
    // In particular, an offset branch into a diamond meets its sloping face.
    if (node.node.kind === 'flow-connector') points[index] = ellipseReception(node, point, horizontal);
    else if (rounded(node.node)) points[index] = roundedReception(node, point, horizontal);
    else {
      const outline = node.node.kind === 'document' ? documentOutlineSamples(node) : corners(node);
      points[index] = polygonReception(outline, point, next, horizontal);
    }
  }
}

function roundedReception(node: PlacedNode, point: Point, horizontal: boolean): Point {
  const radius = cornerRadius(node);
  const axis = horizontal ? 'x' : 'y';
  const cross = horizontal ? 'y' : 'x';
  const length = horizontal ? node.width : node.height;
  const breadth = horizontal ? node.height : node.width;
  const innerStart = node[cross] + radius;
  const innerEnd = node[cross] + breadth - radius;
  const offset = point[cross] - Math.min(innerEnd, Math.max(innerStart, point[cross]));
  if (!offset) return point;
  const bringIn = radius - Math.sqrt(Math.max(0, radius ** 2 - offset ** 2));
  return { ...point, [axis]: point[axis] + (point[axis] < node[axis] + length / 2 ? bringIn : -bringIn) };
}
