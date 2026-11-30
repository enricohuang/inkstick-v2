import { measuredGraphvizDot } from './graphviz-dot.js';
import { beginLayoutPass } from './layout-trace.js';
import { measuredLayoutSettings, measuredFootprints } from './measured-layout-settings.js';
import type { Graph } from '@viz-js/viz';
import type { ElkNode, ElkPoint } from 'elkjs/lib/elk-api.js';
import { bundledGraphviz } from './bundled-graphviz.js';

const rankDirectory: Record<string, string> = { DOWN: 'TB', UP: 'BT', RIGHT: 'LR', LEFT: 'RL' };
const pointsPerInch = 72;
const roundedExtent = (value: number | undefined) => Math.max(1, Math.ceil(value ?? 0));

interface DotNode { name: string; pos: string }
interface DotEdge { id: string; pos: string; lp?: string }
interface DotLayout { bb: string; objects?: DotNode[]; edges?: DotEdge[] }

type Tuple = [number, number];
function point(source: string): Tuple {
  const values = source.split(',').map(Number);
  if (values.length !== 2 || values.some(value => !Number.isFinite(value)))
    throw new Error(`Invalid point in bundled Graphviz output: ${source}`);
  return [values[0]!, values[1]!];
}

function interpolate([a,b,c,d]: [Tuple, Tuple, Tuple, Tuple], fraction: number): Tuple {
  const rest = 1 - fraction;
  const along = (axis: 0 | 1) => rest ** 3 * a[axis] + 3 * rest ** 2 * fraction * b[axis] +
    3 * rest * fraction ** 2 * c[axis] + fraction ** 3 * d[axis];
  return [along(0), along(1)];
}

/** Graphviz's `pos` uses cubic Bézier control points even with polyline
 * splines. Retain endpoints and sampled bends for the shared line renderer.
 * https://graphviz.org/docs/attr-types/splineType/ */
function route(source: string): Tuple[] {
  const controls = source.trim().split(/\s+/).map(point);
  if (controls.length < 4 || (controls.length - 1) % 3 !== 0)
    throw new Error('Bundled Graphviz returned an incomplete edge spline.');
  const result = [controls[0]!];
  for (let index = 0; index + 3 < controls.length; index += 3) {
    const segment: [Tuple, Tuple, Tuple, Tuple] = [controls[index]!, controls[index + 1]!, controls[index + 2]!, controls[index + 3]!];
    const [start, a, b, end] = segment;
    const cross = ([x, y]: Tuple) => (end[0] - start[0]) * (y - start[1]) - (end[1] - start[1]) * (x - start[0]);
    if (Math.abs(cross(a)) > .01 || Math.abs(cross(b)) > .01) {
      for (const fraction of [.2,.4,.6,.8]) result.push(interpolate(segment, fraction));
    }
    result.push(end);
  }
  return result;
}

function captionBox(width: number | undefined, height: number | undefined) {
  return { html: `<TABLE BORDER="0" CELLBORDER="0" CELLSPACING="0" CELLPADDING="0" WIDTH="${roundedExtent(width)}" HEIGHT="${roundedExtent(height)}" FIXEDSIZE="TRUE"><TR><TD></TD></TR></TABLE>` };
}

/** Graphviz 16.1 uses inches for fixed box sizes and points for JSON positions.
 * Its y axis points upward. Only opaque IDs and numeric caption reservations
 * enter dot. The drawing backends measure and paint the actual captions.
 * https://graphviz.org/docs/outputs/json/
 * https://graphviz.org/doc/info/shapes.html#html */
export async function layoutMeasuredGraphviz(input: ElkNode): Promise<ElkNode> {
  const children = input.children ?? [];
  const edges = input.edges ?? [];
  const { padding, direction, nodeSpacing, rankSpacing } = measuredLayoutSettings(input);
  if (!children.length) return { ...input, width: padding.left + padding.right, height: padding.top + padding.bottom };
  const measured = measuredFootprints(children);
  const footprints = new Map(children.map((node,index) => [node.id, measured[index]!]));
  const graph: Graph = {
    directed: true,
    graphAttributes: {
      rankdir: rankDirectory[direction]!, splines: 'polyline', ordering: 'out', margin: 0, pad: 0,
      nodesep: nodeSpacing / pointsPerInch,
      ranksep: rankSpacing / pointsPerInch,
    },
    nodeAttributes: { shape: 'box', label: '', fixedsize: true, margin: 0 },
    edgeAttributes: { arrowhead: 'none' },
    nodes: children.map(node => {
      const { width, height } = footprints.get(node.id)!;
      return { name: node.id, attributes: { width: width / pointsPerInch, height: height / pointsPerInch } };
    }),
    edges: edges.map(edge => ({ tail: edge.sources[0]!, head: edge.targets[0]!, attributes: {
      id: edge.id, ...(edge.labels?.[0] && { label: captionBox(edge.labels[0].width, edge.labels[0].height) }),
    } })),
  };
  const graphviz = await bundledGraphviz();
  const snapshot = beginLayoutPass('graphviz',{ graph, runtime:{ kind:'wasm',version:graphviz.graphvizVersion } });
  const dot = measuredGraphvizDot(graph);
  let result: DotLayout;
  if (snapshot) {
    const observed = graphviz.renderFormats(dot,['json','svg'],{engine:'dot'});
    if (observed.status !== 'success' || !observed.output.json || !observed.output.svg)
      throw new Error('Bundled Graphviz omitted the traced layout output.');
    result = JSON.parse(observed.output.json) as DotLayout;
    snapshot(result,{dot,svg:observed.output.svg});
  } else result = graphviz.renderJSON(dot,{engine:'dot'}) as DotLayout;
  const bounds = result.bb?.split(',').map(Number) ?? [];
  if (bounds.length !== 4 || bounds.some(value => !Number.isFinite(value))) throw new Error('Bundled Graphviz returned invalid layout bounds.');
  const [left, bottom, right, top] = bounds as [number, number, number, number];
  const translate = ([x,y]: Tuple): ElkPoint => ({ x: x - left + padding.left, y: top - y + padding.top });
  const positions = new Map(result.objects?.map(node => [node.name, node.pos]));
  const routes = new Map(result.edges?.map(edge => [edge.id, edge]));
  return {
    ...input,
    width: right - left + padding.left + padding.right,
    height: top - bottom + padding.top + padding.bottom,
    children: children.map(node => {
      const position = positions.get(node.id);
      if (!position) throw new Error('Bundled Graphviz omitted a measured node.');
      const { x, y } = translate(point(position));
      const footprint = footprints.get(node.id)!;
      return { ...node, x: x - footprint.width / 2 + footprint.left, y: y - footprint.height / 2 + footprint.top };
    }),
    edges: edges.map(edge => {
      const placed = routes.get(edge.id);
      if (!placed?.pos) throw new Error('Bundled Graphviz omitted a measured relationship.');
      const points = route(placed.pos).map(translate);
      const [startPoint, ...rest] = points;
      const label = edge.labels?.[0];
      const center = placed.lp && translate(point(placed.lp));
      return { ...edge, sections: [{ id: edge.id + '-section', startPoint: startPoint!,
        endPoint: rest.at(-1)!, bendPoints: rest.slice(0, -1) }],
        ...(label && center && { labels: [{ ...label, x: center.x - (label.width ?? 0) / 2,
          y: center.y - (label.height ?? 0) / 2 }] }),
      };
    }),
  };
}
