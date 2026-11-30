import { nodeNotation } from '../classifier-symbols.js';
import type { DiagramNode } from '../model.js';
import type { PlacedNode } from './graph.js';
import { templateOverhang } from './templates.js';

export function takesUniformWidth(node: DiagramNode): boolean {
  return node.kind !== 'object' && nodeNotation(node) === 'classifier-box';
}

type Width = Pick<PlacedNode,'node'|'width'|'template'>;
const overhang = (box: Width) => box.template ? templateOverhang : 0;
const body = (box: Width) => box.width - overhang(box);

/** PlantUML “Layout Engines and Options”, sameClassWidth. Normalize
 * type-classifier bodies before routing. Template signatures are a separate
 * overhang, and the authored view can remove the widest candidate's ink.
 * https://plantuml.com/layout-engines */
export function reserveUniformWidths(visible: Width[], authored: readonly DiagramNode[], measure: (node: DiagramNode) => Width) {
  const boxes = visible.filter(row=>takesUniformWidth(row.node));
  const byId = new Map(boxes.map(row=>[row.node.id,row]));
  const candidates = authored.filter(takesUniformWidth).map(node=>byId.get(node.id) ?? measure(node));
  const width = Math.max(0,...candidates.map(body),...boxes.map(body));
  for (const box of boxes) box.width = Math.max(box.width,width + overhang(box));
}
