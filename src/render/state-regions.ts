import { stateBoundaryDemand } from './state-boundaries.js';
import { groupGraphNoteUnits, packGraphNoteScope } from './graph-note-units.js';
import { layoutMeasuredScopes } from './measured-scopes.js';
import { graphMinimumSpacing } from './graph-spacing.js';
import type { ElkNode } from 'elkjs/lib/elk-api.js';
import type { Direction, GraphDiagram } from '../model.js';
import type { Point } from './canvas.js';
import type { RelationshipNameMetrics } from './relationship-labels.js';
import type { GraphLayout, PlacedEdge, PlacedEdgeLabel, PlacedNode } from './graph.js';
import { memberCompartmentHeight } from './members.js';
import { expanded, overlaps, routeOrthogonal, simplifyRoute, type Rectangle } from './orthogonal-routing.js';
import { fitWorkflowEnds } from './workflow.js';
import { moveOvalText, ovalPadding } from './oval-description-layout.js';

type Measure = Pick<PlacedNode, 'node' | 'width' | 'height' | 'headerHeight' | 'header' | 'compartments' |
  'descriptionTop' | 'descriptionInset' | 'descriptionProse'>;
type Scope = Rectangle & { measurement?: Measure; children: Scope[] };

function scopeHeaderHeight(node: Measure): number {
  return node.headerHeight + (node.descriptionProse?.height ?? 0) +
    node.compartments.reduce((total, rows) => total + memberCompartmentHeight(rows), 0);
}

export interface RegionSeparator {
  state: string;
  before: string;
  after: string;
  orientation: 'horizontal' | 'vertical';
  points: readonly [Point, Point];
}

export async function placeStateRegions(
  diagram: GraphDiagram, measurements: readonly Measure[], direction: Direction, captions: readonly (RelationshipNameMetrics | undefined)[],
  layout: (input: ElkNode) => Promise<ElkNode>,
): Promise<GraphLayout> {
  const byId = new Map(measurements.map(item => [item.node.id, item]));
  const boundaryColumns = stateBoundaryDemand(diagram, measurements);
  const childrenOf = new Map<string | undefined, Measure[]>();
  const positionedNotes = diagram.nodes.filter(node => node.attachment);
  const edgeCaptions = captions.map((caption, index) => caption ? {
      text: caption.lines.join('\n'), width: caption.width, height: caption.height,
      layoutOptions: { 'elk.edgeLabels.placement': 'CENTER',
        ...(diagram.edges[index]?.labelPlacement === 'node' && { 'elk.edgeLabels.inline': 'true' }) },
    } : undefined);
  for (const item of measurements) {
    const siblings = childrenOf.get(item.node.parent) ?? [];
    siblings.push(item);
    childrenOf.set(item.node.parent, siblings);
  }

  const measure = async (item?: Measure): Promise<Scope> => {
    const children = await Promise.all((childrenOf.get(item?.node.id) ?? []).map(child => measure(child)));
    const box = { x: 0, y: 0, width: item?.width ?? 0, height: item?.height ?? 0, measurement: item, children };
    const header = item ? scopeHeaderHeight(item) : 0;
    const columns = item && boundaryColumns.get(item.node.id);
    if (columns) box.height = Math.max(box.height, header + columns.height + 48);
    if (!children.length) return box;
    const arrangement = item?.node.regionLayout;
    const regions = arrangement === undefined ? [] : children.filter(child => child.measurement?.node.kind === 'region');
    if (arrangement !== undefined && regions.length > 0) {
      // UML 2.5.1 §14.2.4.3 shows Regions as adjoining compartments.
      // The render-only History symbols sit together above those bands.
      const history = children.filter(child => child.measurement?.node.kind !== 'region');
      const gutter = history.length ? Math.max(...history.map(child => child.height)) + 32 : 0;
      const gutterWidth = history.length ? history.reduce((sum, child) => sum + child.width + 24, 24) : 0;
      const bandTop = header + gutter;
      let historyX = 24;
      for (const child of history) {
        child.x = historyX;
        child.y = header + (gutter - child.height) / 2;
        historyX += child.width + 24;
      }
      const stacked = arrangement === 'stacked';
      const naturalWidth = stacked ? Math.max(...regions.map(child => child.width))
        : regions.reduce((sum, child) => sum + child.width, 0);
      box.width = Math.max(box.width, naturalWidth, gutterWidth);
      const extraWidth = (box.width - naturalWidth) / regions.length;
      box.height = Math.max(box.height, bandTop + (stacked
        ? regions.reduce((sum, child) => sum + child.height, 0) : Math.max(...regions.map(child => child.height))));
      let advance = 0;
      for (const child of regions) {
        child.x = stacked ? 0 : advance;
        child.y = bandTop + (stacked ? advance : 0);
        if (stacked) child.width = box.width;
        else {
          child.width += extraWidth;
          child.height = box.height - bandTop;
        }
        advance += stacked ? child.height : child.width;
      }
      return box;
    }
    const scoped = new Map(children.map((child, index) => [child.measurement!.node.id, 'child-' + index]));
    const lift = (id: string): string | undefined => {
      let current = byId.get(id);
      while (current) {
        const found = scoped.get(current.node.id);
        if (found !== undefined) return found;
        current = current.node.parent === undefined ? undefined : byId.get(current.node.parent);
      }
      return undefined;
    };
    const spacing = graphMinimumSpacing(diagram, diagram.spacing + 36);
    const request: ElkNode = {
      id: 'scope',
      children: children.map(child => ({
        id: scoped.get(child.measurement!.node.id)!,
        width: child.width, height: child.height,
      })),
      edges: diagram.edges.flatMap((edge, index) => {
        const source = lift(edge.from), target = lift(edge.to);
        const caption = edgeCaptions[index];
        return edge.rankConstraint !== false && source && target && source !== target ? [{
          id: 'transition-' + index, sources: [source], targets: [target],
          ...(caption && { labels: [caption] }),
        }] : [];
      }),
      layoutOptions: {
        'elk.algorithm': 'layered', 'elk.direction': direction.toUpperCase(),
        'elk.randomSeed': String(diagram.seed), 'elk.spacing.nodeNode': String(spacing.nodes),
        'elk.layered.spacing.nodeNodeBetweenLayers': String(spacing.ranks),
        'elk.layered.considerModelOrder.strategy': 'NODES_AND_EDGES',
        'elk.padding': `[top=${item ? header + 28 : 40},left=${40 + (columns?.west ?? 0)},bottom=32,right=${40 + (columns?.east ?? 0)}]`,
      },
    };
    // UML 2.5.1 §§7.2.3.2 and 14.2.4.3. Comments reserve room in
    // the Region where they are drawn. The measured group is transparent
    // to the surrounding Region and to Transition ownership.
    // https://www.omg.org/spec/UML/2.5.1/PDF
    const visibleIds = new Map<string, string>();
    for (const note of positionedNotes) {
      const attachment = note.attachment!;
      if (!('of' in attachment)) continue;
      const targetId = attachment.of.split('.', 1)[0]!;
      const owner = lift(targetId), follower = lift(note.id);
      if (follower && owner && follower !== owner) {
        visibleIds.set(note.id, follower);
        visibleIds.set(targetId, owner);
      }
    }
    const groups = visibleIds.size ? groupGraphNoteUnits(request, diagram, visibleIds) : new Map();
    const positioned = groups.size ? await layoutMeasuredScopes(request,
      scope => packGraphNoteScope(scope, groups, layout)) : await layout(request);
    const positions = new Map<string, Point>();
    const collect = (node: ElkNode, parent: Point) => {
      const position = { x: parent.x + (node.x ?? 0), y: parent.y + (node.y ?? 0) };
      positions.set(node.id, position);
      for (const child of node.children ?? []) collect(child, position);
    };
    for (const child of positioned.children ?? []) collect(child, { x: 0, y: 0 });
    for (const child of children) {
      const position = positions.get(scoped.get(child.measurement!.node.id)!)!;
      child.x = position.x ?? 0;
      child.y = position.y ?? 0;
    }
    box.width = Math.max(box.width, positioned.width ?? 0);
    box.height = Math.max(box.height, positioned.height ?? 0);
    if (item?.node.descriptionShape === 'storage') {
      const padding = ovalPadding(box.width, box.height);
      for (const child of children) {
        child.x += padding.x;
        child.y += padding.y;
      }
      box.width += 2 * padding.x;
      box.height += 2 * padding.y;
      box.measurement = { ...item };
      moveOvalText(box.measurement, padding);
    }
    return box;
  };

  const root = await measure();
  const placed = new Map<string, PlacedNode>();
  const separators: RegionSeparator[] = [];
  const visit = (box: Scope, origin: Point, depth: number, regionArea = false) => {
    const { measurement } = box;
    const x = origin.x + box.x, y = origin.y + box.y;
    if (measurement) placed.set(measurement.node.id, {
      ...measurement, x, y, width: box.width, height: box.height, depth, hasChildren: Boolean(box.children.length),
      ports: [], ...(regionArea && { regionArea }),
    });
    const arrangement = measurement?.node.regionLayout;
    if (arrangement) {
      const stacked = arrangement === 'stacked';
      const regions = box.children.filter(child => child.measurement?.node.kind === 'region');
      regions.slice(1).forEach((child, index) => separators.push({
        state: measurement!.node.id, before: regions[index]!.measurement!.node.id,
        after: child.measurement!.node.id, orientation: stacked ? 'horizontal' : 'vertical',
        points: stacked ? [{ x, y: y + child.y }, { x: x + box.width, y: y + child.y }]
          : [{ x: x + child.x, y: y + child.y }, { x: x + child.x, y: y + box.height }],
      }));
    }
    for (const child of box.children) visit(child, { x, y }, depth + 1, arrangement !== undefined && child.measurement?.node.kind === 'region');
  };
  visit(root, { x: 0, y: 0 }, -1);
  const nodes = measurements.map(item => placed.get(item.node.id)!);
  const edges = routeStateTransitions(diagram, nodes, placed, captions, root);
  fitWorkflowEnds(nodes, edges);
  return { nodes, edges, separators, width: Math.ceil(root.width), height: Math.ceil(root.height) };
}

function routeStateTransitions(
  diagram: GraphDiagram, nodes: readonly PlacedNode[], placed: ReadonlyMap<string, PlacedNode>,
  measuresByEdge: readonly (RelationshipNameMetrics | undefined)[], size: Rectangle,
): PlacedEdge[] {
  const captions: Rectangle[] = [];
  const clearance = 8;
  const center = (item: Rectangle) => ({ x: item.x + item.width / 2, y: item.y + item.height / 2 });
  const endpoint = (node: PlacedNode, axis: 'x' | 'y', sign: number) => {
    const tip = center(node);
    tip[axis] += sign * (axis === 'x' ? node.width / 2 : node.height / 2);
    const beyond = { ...tip, [axis]: tip[axis] + sign * (clearance + 4) };
    return { tip, beyond };
  };
  const lineage = (origin: PlacedNode) => {
    const seen = new Set<string>();
    let current = origin.node.parent;
    while (current !== undefined) {
      seen.add(current);
      current = placed.get(current)?.node.parent;
    }
    return seen;
  };
  return diagram.edges.map((edge, index) => {
    const source = placed.get(edge.from)!, target = placed.get(edge.to)!;
    const from = center(source), to = center(target);
    const same = edge.from === edge.to;
    const axis = Math.abs(to.x - from.x) >= Math.abs(to.y - from.y) ? 'x' : 'y';
    const sign = to[axis] >= from[axis] ? 1 : -1;
    const sourceScopes = lineage(source), targetScopes = lineage(target);
    const sharedScope = [...sourceScopes].find(id => targetScopes.has(id));
    const ancestors = new Set([...sourceScopes, ...targetScopes]);
    const obstacles = nodes.filter(item => !item.regionArea && !ancestors.has(item.node.id));
    const padded = obstacles.map(item => expanded(item, clearance));
    const choices = same ? [['x', 1, 'y', -1], ['x', -1, 'y', 1]] as const : [
      [axis, sign, axis, -sign],
      [axis === 'x' ? 'y' : 'x', 1, axis === 'x' ? 'y' : 'x', -1],
      [axis, -sign, axis, sign],
    ] as const;
    let points: Point[] | undefined;
    for (const [startAxis, startSign, endAxis, endSign] of choices) {
      const start = endpoint(source, startAxis, startSign), end = endpoint(target, endAxis, endSign);
      const route = routeOrthogonal(start.beyond, end.beyond, padded);
      if (route) {
        points = simplifyRoute([start.tip, ...route, end.tip]);
        break;
      }
    }
    if (!points) throw new Error(`Layout could not route State transition from "${edge.from}" to "${edge.to}".`);
    const measures = measuresByEdge[index];
    const labels: PlacedEdgeLabel[] = [];
    if (measures) {
      const { width, height } = measures;
      const segments = points.slice(1).map((point, index) => ({ a: points![index]!, b: point }));
      segments.sort((a, b) => length(b.a, b.b) - length(a.a, a.b));
      const placements = segments.flatMap(({ a, b }) => [0.5, 0.25, 0.75].flatMap(fraction => {
        const x = a.x + fraction * (b.x - a.x), y = a.y + fraction * (b.y - a.y);
        return a.y === b.y ? [{ x: x - width / 2, y: y - height - 6 }, { x: x - width / 2, y: y + 6 }]
          : [{ x: x + 6, y: y - height / 2 }, { x: x - width - 6, y: y - height / 2 }];
      }));
      const headers = nodes.filter(node => ancestors.has(node.node.id) || node.regionArea)
        .map(node => ({ ...node, height: scopeHeaderHeight(node) }));
      const occupied = [...padded, ...headers, ...captions];
      const available = (position: Point) => position.x >= 0 && position.y >= 0 &&
        !occupied.some(box => overlaps({ ...position, width, height }, box));
      const scope = sharedScope && placed.get(sharedScope);
      const scoped = scope ? placeCaptionInScope(placements, scope, { width, height }, occupied) : undefined;
      const chosen = scoped ?? placements.find(available) ?? { x: size.width + 15, y: 40 };
      const label: PlacedEdgeLabel = { ...chosen, ...measures, position: 'center' };
      captions.push(expanded(label, 6));
      labels.push(label);
      size.width = Math.max(size.width, label.x + width + 15);
      size.height = Math.max(size.height, label.y + height + 15);
    }
    return { edge, points, labels };
  });
}

/** Keep a shared-scope transition caption close to its route when the
 * initial offsets collide with a Region header or another caption. Shift
 * along either axis to a free boundary before using a page-wide fallback. */
function placeCaptionInScope(placements: readonly Point[], scope: Rectangle, { width, height }: Pick<Rectangle, 'width' | 'height'>,
  occupied: readonly Rectangle[]): Point | undefined {
  const inset = 2;
  const left = scope.x + inset, right = scope.x + scope.width - inset - width;
  const top = scope.y + inset, bottom = scope.y + scope.height - inset - height;
  if (right < left || bottom < top) return;
  const obstacles = occupied.filter(box => overlaps(box, scope));
  const fits = ({ x, y }: Point) => x >= left && x <= right && y >= top && y <= bottom &&
    !obstacles.some(box => overlaps({ x, y, width, height }, box));
  const direct = placements.find(fits);
  if (direct) return direct;
  let nearest: Point | undefined;
  let distance = Infinity;
  for (const origin of placements) {
    const x = Math.max(left, Math.min(right, origin.x)), y = Math.max(top, Math.min(bottom, origin.y));
    const candidates = [{ x, y }];
    for (const box of obstacles) {
      if (y < box.y + box.height && y + height > box.y)
        candidates.push({ x: box.x - width - inset, y }, { x: box.x + box.width + inset, y });
      if (x < box.x + box.width && x + width > box.x)
        candidates.push({ x, y: box.y - height - inset }, { x, y: box.y + box.height + inset });
    }
    for (const candidate of candidates) {
      const shift = length(origin, candidate);
      if (shift < distance && fits(candidate)) {
        distance = shift;
        nearest = candidate;
      }
    }
  }
  return nearest;
}

const length = (a: Point, b: Point) => Math.abs(b.x - a.x) + Math.abs(b.y - a.y);
