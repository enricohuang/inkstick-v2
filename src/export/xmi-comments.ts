import type { DiagramNode, GraphDiagram } from '../model.js';
import { richDocumentPlainText } from '../rich-blocks.js';

export function graphCommentBody(model: GraphDiagram, comment: DiagramNode): string {
  const body = comment.label ?? comment.body.join('\n');
  return model.textFormat === 'creole' ? richDocumentPlainText(body) : body;
}

/** UML 2.5.1 §7.2.4 represents one annotatedElement per dashed tether.
 * Build the incidence table once. Drawing direction does not choose
 * the Comment end, and repeated tethers resolve to a single reference.
 * https://www.omg.org/spec/UML/2.5.1/PDF */
export function graphCommentTethers(model: GraphDiagram, comments: readonly DiagramNode[]): Map<string, Set<string>> {
  const targets = new Map(comments.map(({ id, attachment }) => [id,
    new Set(attachment && 'of' in attachment ? [attachment.of] : [])]));
  for (const edge of model.edges) {
    if (edge.kind !== 'annotation' && !(model.type === 'state' && edge.kind === 'view-connection')) continue;
    targets.get(edge.from)?.add(edge.to);
    targets.get(edge.to)?.add(edge.from);
  }
  return targets;
}
