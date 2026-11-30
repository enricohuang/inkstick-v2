import { beginLayoutPass } from './layout-trace.js';
import type { ElkNode } from 'elkjs/lib/elk-api.js';
import type { Diagnostic } from '../diagnostics.js';
import { layoutMeasuredGraphviz } from './graphviz-measured-layout.js';
import { readGraphvizPlain } from './graphviz-plain.js';
import { graphvizProcessIdentity, invalidGraphvizOutput, runGraphvizProcess, type GraphvizProcessOptions } from './graphviz-process.js';
import { measuredLayoutSettings, measuredFootprints } from './measured-layout-settings.js';
import { routeMeasuredEdges } from './measured-edge-routes.js';
import { queueLocalLayouts } from './local-layout-process.js';

const ranks: Record<string,string> = { DOWN:'TB', UP:'BT', LEFT:'RL', RIGHT:'LR' };
const extent = (size: number | undefined) => Math.max(1, Math.ceil(size ?? 0));

/** Graphviz DOT and HTML-like labels. Only generated IDs and numeric
 * measurements cross the native process boundary. A blank table reserves
 * a relationship caption without passing its content or font to Graphviz.
 * https://graphviz.org/doc/info/lang.html
 * https://graphviz.org/doc/info/shapes.html#html */
function dotRequest(input: ElkNode, boxes: ReturnType<typeof measuredFootprints>): string {
  const ids = new Map((input.children ?? []).map((node,index) => [node.id,`unit${index}`]));
  const { direction,nodeSpacing,rankSpacing } = measuredLayoutSettings(input);
  return ['digraph {',
    `graph [rankdir=${ranks[direction]}, nodesep=${nodeSpacing / 72}, ranksep=${rankSpacing / 72}, margin=0, pad=0, ordering=out];`,
    'node [shape=box, label="", fixedsize=true, margin=0];', 'edge [arrowhead=none];',
    ...boxes.map((box,index) => `unit${index} [width=${box.width / 72}, height=${box.height / 72}];`),
    ...(input.edges ?? []).map(edge => {
      const label = edge.labels?.[0];
      const from = ids.get(edge.sources[0]!), to = ids.get(edge.targets[0]!);
      const caption = label ? ` [label=<<TABLE BORDER="0" CELLBORDER="0" CELLSPACING="0" CELLPADDING="0" WIDTH="${extent(label.width)}" HEIGHT="${extent(label.height)}" FIXEDSIZE="TRUE"><TR><TD></TD></TR></TABLE>>]` : '';
      return `${from} -> ${to}${caption};`;
    }), '}', ''].join('\n');
}

export function createNativeGraphvizLayout(host: GraphvizProcessOptions, diagnostics: Diagnostic[]) {
  let identity: ReturnType<typeof graphvizProcessIdentity> | undefined;
  return queueLocalLayouts(async (input: ElkNode): Promise<ElkNode> => {
    const { padding } = measuredLayoutSettings(input);
    const children = input.children ?? [];
    if (!children.length) return { ...input, width: padding.left + padding.right, height: padding.top + padding.bottom };
    if (identity === undefined) {
      identity = graphvizProcessIdentity(host);
      if (identity.fallback) diagnostics.push({ severity: 'warning', code: 'graphviz-fallback', path: 'layoutOptions.engine',
        message: `Graphviz program ${host.executable} is unavailable; using ${identity.kind === 'process' ? identity.executable : 'bundled Graphviz'}.`,
        hint: 'Run check-graphviz to inspect the installation or require the requested executable with fallback: error.' });
    }
    if (identity.kind === 'wasm') return layoutMeasuredGraphviz(input);
    const boxes = measuredFootprints(children);
    const dot = dotRequest(input,boxes);
    const snapshot = beginLayoutPass('graphviz',{ request:dot,runtime:identity });
    const { stdout,stderr } = await runGraphvizProcess(identity,['-Kdot','-Tplain'],dot);
    const output = readGraphvizPlain(stdout,invalidGraphvizOutput);
    if (output.positions.size !== boxes.length) return invalidGraphvizOutput('Graphviz returned an unexpected measured-box count.');
    if (snapshot) {
      const observed = await runGraphvizProcess(identity,['-Kdot','-Tsvg'],dot);
      if (!/<svg\b/.test(observed.stdout)) return invalidGraphvizOutput('Graphviz omitted the requested provider SVG.');
      const errors = stderr || observed.stderr ? JSON.stringify({plain:stderr,svg:observed.stderr},null,2)+'\n' : undefined;
      snapshot({...output,positions:Object.fromEntries(output.positions)},{dot,plain:stdout,svg:observed.stdout,stderr:errors});
    }
    const placed = children.map((node,index) => {
      const center = output.positions.get(`unit${index}`);
      if (!center) return invalidGraphvizOutput('Graphviz omitted a measured node.');
      const box = boxes[index]!;
      return { ...node, x: center.x + padding.left - box.width / 2 + box.left,
        y: center.y + padding.top - box.height / 2 + box.top };
    });
    return { ...input, width: output.width + padding.left + padding.right,
      height: output.height + padding.top + padding.bottom, children: placed,
      edges: routeMeasuredEdges(input.edges ?? [],placed) };
  });
}
