import { beginLayoutPass } from './layout-trace.js';
import type { ElkNode } from 'elkjs/lib/elk-api.js';
import { measuredLayoutSettings, measuredFootprints } from './measured-layout-settings.js';
import { routeMeasuredEdges } from './measured-edge-routes.js';
import { queueLocalLayouts } from './local-layout-process.js';
import { readSmetanaPositions, runSmetana, SmetanaError, smetanaIdentity, type SmetanaOptions } from './smetana-runtime.js';

/** PlantUML Smetana supports TB and LR through the numeric Java bridge.
 * Reflect the other two arrangements after reading geometry so the
 * original connector endpoints and authored text order remain intact.
 * https://plantuml.com/smetana02
 * https://graphviz.org/docs/attrs/rankdir/ */
export function createSmetanaLayout(host?: SmetanaOptions) {
  let runtime: ReturnType<typeof smetanaIdentity> | undefined;
  async function place(input: ElkNode): Promise<ElkNode> {
    const { padding, direction, nodeSpacing, rankSpacing } = measuredLayoutSettings(input);
    const children = input.children ?? [], edges = input.edges ?? [];
    if (!children.length) return { ...input, width: padding.left + padding.right, height: padding.top + padding.bottom };
    if (!host) throw new SmetanaError('runtime', 'Smetana layout needs a host-supplied local runtime.');
    runtime ??= smetanaIdentity(host);
    const unitIds = new Map(children.map((node,index) => [node.id,index]));
    const boxes = measuredFootprints(children);
    const rank = direction === 'LEFT' || direction === 'RIGHT' ? 'LR' : 'TB';
    const request = ['inkstick-smetana 1', `graph ${rank} ${nodeSpacing} ${rankSpacing}`,
      ...boxes.map((box,index) => `node ${index} ${box.width} ${box.height}`),
      ...edges.map(edge => {
        const label = edge.labels?.[0];
        return `edge ${unitIds.get(edge.sources[0]!)} ${unitIds.get(edge.targets[0]!)}` +
          (label ? ` ${label.width ?? 0} ${label.height ?? 0}` : '');
      }), 'stop',''].join('\n');
    const reflection = direction === 'LEFT' ? 'x' : direction === 'UP' ? 'y' : undefined;
    const snapshot = beginLayoutPass('smetana',{ protocol:request,runtime,
      ...(reflection && {coordinateReflection:reflection}) });
    const { stdout,stderr } = await runSmetana(runtime, request);
    const result = readSmetanaPositions(stdout);
    if (result.points.size !== boxes.length) throw new SmetanaError('output', 'Smetana returned an unexpected measured-box count.');
    snapshot?.({...result,points:Object.fromEntries(result.points)},{plain:stdout,...(stderr && {stderr})});
    const placed = children.map((node,index) => {
      const point = result.points.get('unit'+index);
      if (!point) throw new SmetanaError('output', 'Smetana omitted a measured unit position.');
      const box = boxes[index]!;
      const x = (direction === 'LEFT' ? result.width - point.x : point.x) - box.width / 2 + box.left + padding.left;
      const y = (direction === 'UP' ? result.height - point.y : point.y) - box.height / 2 + box.top + padding.top;
      return { ...node, x, y };
    });
    return { ...input, width: result.width + padding.left + padding.right,
      height: result.height + padding.top + padding.bottom, children: placed, edges: routeMeasuredEdges(edges, placed) };
  }
  return queueLocalLayouts(place);
}
