import type { GraphDiagram } from '../model.js';
import type { Point } from './canvas.js';
import type { GraphLayout, PlacedEdge, PlacedNode } from './graph.js';
import { workflowLaneCells } from '../workflow-swimlanes.js';
import type { MeasuredSwimlaneScope } from './swimlane-scopes.js';
import { partitionCaptionRules } from './graph-text-rules.js';

export interface SharedSwimlaneBand {
  slices: PlacedNode[];
  crossing: { index: number; route: PlacedEdge }[];
}

/** UML 2.5.1 §15.6.4.1 describes partition lanes and nested partitions.
 * Measure a shared band with its slices arranged like the actual lanes.
 * The resulting common flow span includes all of its internal ranks.
 * https://www.omg.org/spec/UML/2.5.1/PDF */
export async function measureSwimlaneBands(
  diagram: GraphDiagram, cellOwners: ReadonlyMap<string, string>,
  metrics: ReadonlyMap<string, Pick<PlacedNode, 'containerTab'>>, place: (diagram: GraphDiagram) => Promise<GraphLayout>,
): Promise<{ scopes: Map<string, MeasuredSwimlaneScope>; bands: SharedSwimlaneBand[] }> {
  const scopes = new Map<string, MeasuredSwimlaneScope>();
  const bands: SharedSwimlaneBand[] = [];
  const groups = diagram.partitionGroups;
  if (!groups?.length) return { scopes, bands };
  const byId = new Map(diagram.nodes.map(node => [node.id, node]));
  const parents = new Map(groups.map(group => [group.id, group.parent]));
  const topGroup = (id: string) => {
    for (let parent = parents.get(id); parent; parent = parents.get(id)) id = parent;
    return id;
  };
  for (const group of groups) {
    if (group.parent) continue;
    const slices = diagram.swimlanes!.flatMap(lane => diagram.nodes.filter(node => node.parent === lane && node.partitionGroup === group.id));
    if (!slices.length) continue;
    const sliceIds = slices.map(node => node.id);
    const selected = new Set(sliceIds);
    const inBand = (id: string) => selected.has(cellOwners.get(id) ?? id);
    const nodes = diagram.nodes.filter(node => inBand(node.id)).map(node => selected.has(node.id)
      ? { ...node, kind: 'swimlane' as const, parent: undefined, partitionGroup: undefined, containerShape: undefined } : node);
    const sourceIndexes = diagram.edges.flatMap((edge, index) => inBand(edge.from) && inBand(edge.to) ? [index] : []);
    const children = groups.filter(candidate => candidate.parent && topGroup(candidate.id) === group.id)
      .map(candidate => candidate.parent === group.id ? { ...candidate, parent: undefined } : candidate);
    const layout = await place({ ...diagram, nodes, edges: sourceIndexes.map(index => diagram.edges[index]!), swimlanes: sliceIds,
      partitionGroups: children.length ? children : undefined,
      styleRules: diagram.styleRules && partitionCaptionRules(diagram.styleRules),
      conditionalChains: diagram.conditionalChains?.filter(chain => chain.decisions.every(inBand)),
      layoutOptions: { ...diagram.layoutOptions, swimlaneFrames: 'always', swimlaneWidth: undefined },
    });
    const ownership = workflowLaneCells(nodes, selected);
    const laneOf = (id: string) => {
      const cell = byId.get(ownership.get(id) ?? id);
      return cell && (selected.has(cell.id) ? cell.id : cell.parent);
    };
    const crossing = layout.edges.flatMap((route, index) =>
      laneOf(route.edge.from) !== laneOf(route.edge.to) ? [{ index: sourceIndexes[index]!, route }] : []);
    const frames: PlacedNode[] = [];
    for (const slice of slices) {
      const lane = layout.nodes.find(node => node.node.id === slice.id)!;
      frames.push(lane);
      const frame: PlacedNode = { ...lane, node: slice, lane: undefined, hasChildren: true,
        containerTab: metrics.get(slice.id)?.containerTab };
      const members = layout.nodes.filter(node => laneOf(node.node.id) === slice.id)
        .map(node => node.node.id === slice.id ? frame : node);
      const localIndexes = layout.edges.flatMap(({ edge }, i) => laneOf(edge.from) === slice.id && laneOf(edge.to) === slice.id ? [i] : []);
      const localNumber = new Map(localIndexes.map((value, index) => [value, index]));
      const noteLinks = layout.noteLinks?.flatMap(link => localNumber.has(link.edgeIndex)
        ? [{ ...link, edgeIndex: localNumber.get(link.edgeIndex)! }] : []);
      const noteAnchors = layout.noteAnchors?.flatMap(anchor => localNumber.has(anchor.edgeIndex)
        ? [{ ...anchor, edgeIndex: localNumber.get(anchor.edgeIndex)! }] : []);
      scopes.set(slice.id, { width: lane.width, height: lane.height, origin: lane, edgeIndexes: localIndexes.map(i => sourceIndexes[i]!),
        layout: { ...layout, nodes: members, edges: localIndexes.map(i => layout.edges[i]!),
          annotations: layout.annotations?.filter(note => laneOf(note.node) === slice.id), noteLinks, noteAnchors } });
    }
    bands.push({ slices: frames, crossing });
  }
  return { scopes, bands };
}

/** Move each orthogonal crossing through the same depths inside its
 * authored lanes after the outer arrangement inserts its clearances. */
export function placeBandRoutes(band: SharedSwimlaneBand, offsets: ReadonlyMap<string, Point>, columns: boolean) {
  const axis = columns ? 'x' : 'y', crossSize = columns ? 'width' : 'height';
  const move = <T extends Point>(point: T): T => {
    const lane = band.slices.find(slice => point[axis] <= slice[axis] + slice[crossSize]) ?? band.slices.at(-1)!;
    const offset = offsets.get(lane.node.id)!;
    return { ...point, x: point.x + offset.x, y: point.y + offset.y };
  };
  return band.crossing.map(({ index, route }) => ({ index,
    route: { ...route, points: route.points.map(move), labels: route.labels.map(move) } }));
}
