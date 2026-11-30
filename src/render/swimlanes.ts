import { routeIndependentEdge, routeMeasuredEdges } from './measured-edge-routes.js';
import { segmentCrossesBox, type Rectangle } from './orthogonal-routing.js';
import type { ConditionalLaneTracks } from './graph-conditional-chains.js';
import { measureSwimlaneNoteUnits } from './swimlane-note-units.js';
import type { MeasuredSwimlaneScope } from './swimlane-scopes.js';
import { placeBandRoutes, type SharedSwimlaneBand } from './swimlane-partition-bands.js';
import type { Direction, GraphDiagram } from '../model.js';
import type { DrawingSurface, Point } from './canvas.js';
import type { RelationshipNameMetrics } from './relationship-labels.js';
import type { GraphLayout, PlacedEdge, PlacedNode } from './graph.js';
import { captionRowsHeight, escapeXml, LINE_HEIGHT } from './text.js';
import { drawStyledCaption } from './styled-caption.js';
import { fitWorkflowEnds } from './workflow.js';
import { placeWorkflowCaptions } from './outgoing-labels.js';

export type SwimlaneMeasurement = Pick<PlacedNode, 'node' | 'width' | 'height' | 'header' | 'headerHeight' | 'compartments' | 'workflowCaptionFootprint'>;
type Route = {
  index: number;
  edge: GraphDiagram['edges'][number];
  from: number;
  to: number;
  sign: number;
  exit: number;
  entry: number;
  outer?: number;
  lines: string[];
  styledRows?: RelationshipNameMetrics['styledRows'];
  readingColor?: RelationshipNameMetrics['readingColor'];
  labelWidth: number;
  labelHeight: number;
};
type Channel = { route: Route; end: 'exit' | 'entry' };
const padding = 32;

function orderedLaneCells(cells: SwimlaneMeasurement[], order: ConditionalLaneTracks['order']): SwimlaneMeasurement[] {
  if (!order.size) return cells;
  const packets = new Map<number, { index: number; position: number; cell: SwimlaneMeasurement }[]>();
  for (const [index, cell] of cells.entries()) {
    const entry = order.get(cell.node.id);
    if (!entry) continue;
    const packet = packets.get(entry.chain) ?? [];
    packet.push({ index, position: entry.position, cell });
    packets.set(entry.chain, packet);
  }
  const ordered = [...cells];
  for (const packet of packets.values()) {
    const members = packet.map(row => row.index);
    packet.sort((a, b) => a.position - b.position).forEach(({ cell }, index) => { ordered[members[index]!] = cell; });
  }
  return ordered;
}


/**
 * UML 2.5.1 §15.6.4.1 depicts lanes along the flow axis. Rank the workflow
 * globally, then arrange the measured nodes in the authored lane order.
 * Each inter-rank gap has its own channels, including one for a long flow
 * leaving the body, so routes can cross lane rules without crossing cells.
 */
export function placeSwimlanes(
  diagram: GraphDiagram, measurements: readonly SwimlaneMeasurement[],
  coordinates: ReadonlyMap<string, number>, direction: Direction, captions: readonly (RelationshipNameMetrics | undefined)[],
  conditional: ConditionalLaneTracks, cellOwners: ReadonlyMap<string, string>,
  scopes: ReadonlyMap<string, MeasuredSwimlaneScope>, bands: readonly SharedSwimlaneBand[],
): GraphLayout {
  const laneIds = new Set(diagram.swimlanes);
  const columns = direction === 'down' || direction === 'up';
  const byId = new Map(measurements.map(node => [node.node.id, node]));
  const rootOf = (id: string) => cellOwners.get(id) ?? id;
  const laneOf = (id: string) => byId.get(rootOf(id))!.node.parent!;
  const outerMeasurements = measurements.filter(({ node }) => rootOf(node.id) === node.id).map(measurement => {
    const scope = scopes.get(measurement.node.id);
    return scope ? { ...measurement, width: scope.width, height: scope.height } : measurement;
  });
  const { roots, content, owningCell } = measureSwimlaneNoteUnits(diagram, outerMeasurements);
  const cellId = (id: string) => owningCell.get(rootOf(id)) ?? rootOf(id);
  const active = outerMeasurements.filter(({ node }) => cellId(node.id) === node.id)
    .map(measurement => roots.get(measurement.node.id) ?? measurement);
  const innerEdges = new Set([...scopes.values()].flatMap(scope => scope.edgeIndexes));
  for (const band of bands) for (const { index } of band.crossing) innerEdges.add(index);
  const rankCoordinates = [...new Set(active.flatMap(({ node }) => {
    const rank = coordinates.get(node.id);
    return rank === undefined ? [] : [rank];
  }))].sort((a, b) => a - b);
  const rankIndex = new Map(rankCoordinates.map((coordinate, index) => [coordinate, index]));
  const lanes = diagram.swimlanes!.map(id => byId.get(id)!);
  const area = new Map(lanes.map(lane => [lane.node.id, new Map<number, SwimlaneMeasurement[]>()]));
  const alongSize = (node: SwimlaneMeasurement) => columns ? node.height : node.width;
  const crossSize = (node: SwimlaneMeasurement) => columns ? node.width : node.height;
  const span = (cells: readonly SwimlaneMeasurement[]) =>
    cells.reduce((total, cell) => total + crossSize(cell), 0) + Math.max(0, cells.length - 1) * diagram.spacing;
  const headerSize = Math.max(...lanes.map(lane => columns ? lane.headerHeight : lane.width));
  const sizes = rankCoordinates.map(() => 0);
  for (const cell of active) {
    if (laneIds.has(cell.node.id)) continue;
    const rank = rankIndex.get(coordinates.get(cell.node.id)!)!;
    sizes[rank] = Math.max(sizes[rank]!, alongSize(cell));
    const cells = area.get(cell.node.parent!)!;
    const row = cells.get(rank) ?? [];
    row.push(cell);
    cells.set(rank, row);
  }
  const channels: Channel[][] = Array.from({ length: sizes.length + 1 }, () => []);
  const ranksOf = (id: string) => rankIndex.get(coordinates.get(cellId(id))!)!;
  const captionExtents = new Map<string, number>();
  let outer = 0;
  const localAnnotations = new Map<number, GraphDiagram['edges'][number]>();
  const routes = diagram.edges.flatMap((edge, index): Route[] => {
    if (innerEdges.has(index)) return [];
    if (edge.kind === 'annotation' && !captions[index] &&
        owningCell.has(edge.from) && cellId(edge.from) === cellId(edge.to)) {
      localAnnotations.set(index, edge);
      return [];
    }
    const from = ranksOf(edge.from), to = ranksOf(edge.to);
    const sign = Math.sign(to - from) || (direction === 'up' || direction === 'left' ? -1 : 1);
    const caption = captions[index];
    const lines = caption?.lines ?? [], labelWidth = caption?.width ?? 8, labelHeight = caption?.height ?? 0;
    if (lines.length) {
      const lane = laneOf(edge.from);
      const required = (columns ? labelWidth : labelHeight) + 16;
      captionExtents.set(lane, Math.max(captionExtents.get(lane) ?? 0, required));
    }
    const route: Route = { index, edge, from, to, sign, exit: 0, entry: 0, lines, labelWidth, labelHeight,
      styledRows: caption?.styledRows, readingColor: caption?.readingColor };
    channels[from + Number(sign > 0)]!.push({ route, end: 'exit' });
    if (Math.abs(to - from) > 1) {
      route.outer = outer++;
      channels[to + Number(sign < 0)]!.push({ route, end: 'entry' });
    }
    return [route];
  });
  const rankStarts: number[] = [];
  const origin = columns ? 40 : 48;
  let cursor = origin + headerSize + padding;
  for (const [index, channel] of channels.entries()) {
    for (const { route, end } of channel) {
      const label = end === 'exit' && route.lines.length ? (columns ? route.labelHeight : route.labelWidth) + 6 : 0;
      cursor += label + 12;
      route[end] = cursor;
    }
    cursor += diagram.spacing / 2;
    if (index < sizes.length) {
      rankStarts.push(cursor);
      cursor += sizes[index]! + diagram.spacing / 2;
    }
  }
  const flowSpan = cursor + padding - origin;
  const xy = (along: number, cross: number): Point =>
    columns ? { x: cross, y: along } : { x: along, y: cross };
  const placed = new Map<string, PlacedNode>();
  const edges: PlacedEdge[] = new Array(diagram.edges.length);
  const scopeCaptions: NonNullable<GraphLayout['annotations']> = [];
  const scopeNoteLinks: NonNullable<GraphLayout['noteLinks']> = [];
  const scopeNoteAnchors: NonNullable<GraphLayout['noteAnchors']> = [];
  const installedOffsets = new Map<string, Point>();
  const placeCell = (cell: SwimlaneMeasurement, origin: Point) => {
    const scope = scopes.get(cell.node.id);
    if (!scope) {
      placed.set(cell.node.id, { ...cell, ...origin, depth: 1, hasChildren: false, ports: [] });
      return;
    }
    const { layout, edgeIndexes } = scope;
    installedOffsets.set(cell.node.id, { x: origin.x - scope.origin.x, y: origin.y - scope.origin.y });
    const shift = <T extends Point>(row: T): T => ({ ...row,
      x: row.x + origin.x - scope.origin.x, y: row.y + origin.y - scope.origin.y });
    for (const node of layout.nodes) {
      const vertex = node.node.id === cell.node.id ? { ...node.node, parent: cell.node.parent } : node.node;
      placed.set(vertex.id, { ...shift(node), node: vertex, depth: node.depth + 1, ports: node.ports.map(shift) });
    }
    for (const [index, route] of layout.edges.entries()) {
      const outer = edgeIndexes[index]!;
      edges[outer] = { ...route, edge: diagram.edges[outer]!, points: route.points.map(shift), labels: route.labels.map(shift) };
    }
    scopeCaptions.push(...(layout.annotations ?? []).map(shift));
    for (const link of layout.noteLinks ?? []) scopeNoteLinks.push({ ...link, edgeIndex: edgeIndexes[link.edgeIndex]!, points: link.points.map(shift) });
    for (const anchor of layout.noteAnchors ?? []) scopeNoteAnchors.push({ edgeIndex: edgeIndexes[anchor.edgeIndex]!, point: shift(anchor.point) });
  };
  const lanePlans = lanes.map(lane => {
    const rows = area.get(lane.node.id)!;
    const rowTracks = new Map<number, { cells: SwimlaneMeasurement[]; leading: number; trailing: number }>();
    let trackLeading = 0, trackTrailing = 0;
    if (conditional.predicates.size) for (const [rank, cells] of rows) {
      const candidates = cells.filter(cell => conditional.predicates.has(cell.node.id));
      if (candidates.length !== 1) continue;
      // The cell may include a measured Comment bundle. Align the
      // predicate inside its footprint, and reserve both sides of it.
      const [predicate] = candidates;
      const part = content.get(predicate!.node.id)?.find(({ measurement }) => measurement.node.id === predicate!.node.id);
      const leading = part ? (columns ? part.offset.x : part.offset.y) + crossSize(part.measurement) / 2 : crossSize(predicate!) / 2;
      const trailing = span(cells) - leading;
      rowTracks.set(rank, { cells: [predicate!, ...cells.filter(cell => cell !== predicate)], leading, trailing });
      trackLeading = Math.max(trackLeading, leading);
      trackTrailing = Math.max(trackTrailing, trailing);
    }
    const measured = Math.max(crossSize(lane), trackLeading + trackTrailing, 0, ...[...rows.values()].map(span)) + 2 * padding;
    const extent = Math.max(measured, captionExtents.get(lane.node.id) ?? 0);
    return { lane, rows, rowTracks, trackLeading, trackTrailing, extent };
  });
  // PlantUML's public lane-width setting describes equal lanes or a
  // minimum cross-extent. Apply the floor after intrinsic measurement
  // and keep the rank track centered within the added space.
  // https://forum.plantuml.net/5201/please-provide-a-skinparam-to-set-the-swimlanes-width
  const width = diagram.layoutOptions?.swimlaneWidth;
  const minimum = width === 'same' ? Math.max(...lanePlans.map(plan => plan.extent)) : width ?? 0;
  let crossCursor = columns ? 48 : 40;
  for (const { lane, rows, rowTracks, trackLeading, trackTrailing, extent: naturalExtent } of lanePlans) {
    const extent = Math.max(minimum, naturalExtent);
    const trackAxis = crossCursor + (extent - trackLeading - trackTrailing) / 2 + trackLeading;
    placed.set(lane.node.id, {
      ...lane, ...xy(origin, crossCursor), width: columns ? extent : flowSpan, height: columns ? flowSpan : extent,
      depth: 0, hasChildren: rows.size > 0, ports: [],
      lane: { columns, headerSize },
    });
    for (const [rank, cells] of rows) {
      const track = rowTracks.get(rank);
      let offset = track ? trackAxis - track.leading : crossCursor + (extent - span(cells)) / 2;
      for (const cell of track?.cells ?? orderedLaneCells(cells, conditional.order)) {
        const along = rankStarts[rank]! + (sizes[rank]! - alongSize(cell)) / 2;
        const origin = xy(along, offset);
        const members = content.get(cell.node.id);
        if (members) for (const { measurement, offset } of members) {
          placeCell(measurement, { x: origin.x + offset.x, y: origin.y + offset.y });
        } else placeCell(cell, origin);
        offset += crossSize(cell) + diagram.spacing;
      }
    }
    crossCursor += extent;
  }

  const obstructions = new Map<string, { id: string; box: Rectangle }[]>();
  for (const node of placed.values()) {
    const root = rootOf(node.node.id);
    if (!scopes.has(root)) continue;
    const obstacles = obstructions.get(root) ?? [];
    obstacles.push({ id: node.node.id, box: node.hasChildren ? { ...node, height: node.headerHeight } : node });
    obstructions.set(root, obstacles);
  }
  const laneLead = (node: PlacedNode, contact: Point, channel: Point): Point[] => {
    const obstacles = obstructions.get(rootOf(node.node.id));
    if (obstacles) {
      // A child may exit ahead of another action occupying its lane cell.
      // Keep the reserved channel and lead around siblings and frame titles.
      const boxes = obstacles.filter(row => row.id !== node.node.id).map(row => row.box);
      if (boxes.some(box => segmentCrossesBox(contact, channel, box)))
        return routeIndependentEdge(node, { ...channel, width: 0, height: 0 }, boxes);
    }
    return [contact, channel];
  };

  const center = (node: PlacedNode) => columns ? node.x + node.width / 2 : node.y + node.height / 2;
  const boundary = (node: PlacedNode, sign: number) =>
    (columns ? node.y : node.x) + (sign > 0 ? alongSize(node) : 0);
  for (const route of routes) {
    const { index, edge, from, to, sign, exit, entry, lines, styledRows, readingColor, labelWidth, labelHeight } = route;
    const source = placed.get(edge.from)!, target = placed.get(edge.to)!;
    const sameNode = edge.from === edge.to, sameRank = from === to;
    const start = center(source) - (sameNode ? Math.min(crossSize(source) / 4, 16) : 0);
    const end = center(target) + (sameNode ? Math.min(crossSize(target) / 4, 16) : 0);
    const outside = route.outer === undefined ? end : crossCursor + (route.outer + 1) * 20;
    const sourceLead = laneLead(source, xy(boundary(source, sign), start), xy(exit, start));
    const targetLead = laneLead(target, xy(boundary(target, sameRank ? sign : -sign), end),
      xy(route.outer === undefined ? exit : entry, end));
    const steps = [...sourceLead, xy(exit, outside), ...(route.outer === undefined ? [] : [xy(entry, outside)]),
      ...targetLead.reverse()];
    const points = steps.filter((point, index) => index === 0 || point.x !== steps[index - 1]!.x || point.y !== steps[index - 1]!.y);
    const frame = placed.get(laneOf(source.node.id))!;
    const crossStart = columns ? frame.x : frame.y;
    const halfLabel = (columns ? labelWidth : labelHeight) / 2;
    // Keep the label inside its source lane's clear channel. The cross-lane
    // segment can meet a divider without that divider crossing the text.
    const crossCaption = Math.max(crossStart + halfLabel + 8, Math.min(
      crossStart + crossSize(frame) - halfLabel - 8,
      start + (Math.sign(outside - start) || 1) * (halfLabel + 10),
    ));
    const caption = xy(exit - 5, crossCaption);
    const labels: PlacedEdge['labels'] = lines.length ? [{
      lines, ...(styledRows && { styledRows }), ...(readingColor !== undefined && { readingColor }), x: Math.max(4, caption.x - (columns ? labelWidth / 2 : labelWidth)),
      y: Math.max(4, caption.y - (columns ? labelHeight : labelHeight / 2)),
      width: labelWidth, height: labelHeight, position: 'center',
    }] : [];
    edges[index] = { edge, points, labels };
  }
  if (localAnnotations.size) {
    const bodies = [...placed.values()].filter(node => !node.lane).map(({ node, x, y, width, height }) =>
      ({ id: node.id, x, y, width, height }));
    const requests = [...localAnnotations].map(([index, edge]) =>
      ({ id: String(index), sources: [edge.from], targets: [edge.to] }));
    for (const request of routeMeasuredEdges(requests, bodies)) {
      const index = Number(request.id), [section] = request.sections!;
      edges[index] = { edge: localAnnotations.get(index)!, labels: [],
        points: [section!.startPoint, ...(section!.bendPoints ?? []), section!.endPoint] };
    }
  }
  for (const band of bands) for (const { index, route } of placeBandRoutes(band, installedOffsets, columns))
    edges[index] = { ...route, edge: diagram.edges[index]! };
  const nodes = measurements.map(cell => placed.get(cell.node.id)!);
  const outerEdges = scopes.size ? edges.filter((_, index) => !innerEdges.has(index)) : edges;
  const annotations = [...scopeCaptions, ...placeWorkflowCaptions(nodes, outerEdges)];
  fitWorkflowEnds(nodes, outerEdges);
  const end = xy(origin + flowSpan + padding, crossCursor + outer * 20 + padding);
  for (const edge of edges) for (const label of edge.labels) {
    end.x = Math.max(end.x, label.x + label.width + 8);
    end.y = Math.max(end.y, label.y + label.height + 8);
  }
  return { nodes, edges, width: Math.ceil(end.x), height: Math.ceil(end.y), ...(annotations.length && { annotations }),
    ...(scopeNoteLinks.length && { noteLinks: scopeNoteLinks }), ...(scopeNoteAnchors.length && { noteAnchors: scopeNoteAnchors }) };
}

export function drawSwimlane(canvas: DrawingSurface, node: PlacedNode): void {
  if (node.laneFrame === false) return;
  const { x, y, width, height, lane } = node;
  const id = node.node.id;
  const { columns, headerSize } = lane!;
  // PlantUML “Swimlanes” applies color to the lane surface. Both
  // renderers use the shared frame paint and seed for gradients and
  // hatch ink. The lane's measured layout is independent of paint.
  // https://plantuml.com/activity-diagram-beta#dadd115c61036c7a
  const paint = node.node.style;
  canvas.group(`data-node="${escapeXml(id)}" data-kind="swimlane" data-lane-axis="${columns ? 'column' : 'row'}"`, () => {
    canvas.rectangle(x, y, width, height, id, false, paint);
    const rule = columns
      ? [{ x, y: y + headerSize }, { x: x + width, y: y + headerSize }]
      : [{ x: x + headerSize, y }, { x: x + headerSize, y: y + height }];
    canvas.line(rule, `${id}:lane-header`, false, paint);
    const center = x + (columns ? width : headerSize) / 2;
    let top = y + ((columns ? headerSize : height) - captionRowsHeight(node.header)) / 2;
    for (const row of node.header) {
      if (row.appearance) drawStyledCaption(canvas, row, x, x + (columns ? width : headerSize), top, 'center', paint?.background);
      else canvas.text(row.text, center, top);
      top += row.height ?? LINE_HEIGHT;
    }
  }, node.node.link, node);
}
