import type { GraphView } from '../graph-view.js';
import { associationBox } from '../association-box.js';
import type { DiagramNode } from '../model.js';
import { nodeQualifiedName } from '../names.js';
import { nodeStereotypes } from '../stereotypes.js';

/** PlantUML Class, “Packages and Namespaces Enhancement”, displays
 * unary package chains as one box. UML 2.5.1 §§7.4.3.1 and 12.2.4
 * retain each namespace and its owned members. The drawing therefore
 * keeps the deepest package's ID and leaves the canonical model intact.
 * https://plantuml.com/class-diagram
 * https://www.omg.org/spec/UML/2.5.1/PDF */
export function compactNamespaceView(view: GraphView): GraphView {
  const { diagram, hidden, maskedFrames } = view;
  if (diagram.namespaceLayout !== 'compact') return view;

  const referenced = new Set<string>(diagram.layoutGroups?.flatMap(group => group.members));
  for (const edge of diagram.edges) {
    referenced.add(edge.from.split('.', 1)[0]!);
    referenced.add(edge.to.split('.', 1)[0]!);
    const box = associationBox(edge);
    if (box) referenced.add(box);
  }

  for (const { attachment } of diagram.nodes) if (attachment && 'of' in attachment)
    referenced.add(attachment.of.split('.', 1)[0]!);

  const children = new Map<string, DiagramNode[]>();
  for (const node of diagram.nodes) {
    if (!node.parent) continue;
    const group = children.get(node.parent);
    if (group) group.push(node);
    else children.set(node.parent, [node]);
  }

  const eligible = (node: DiagramNode) => node.kind === 'package' &&
    !referenced.has(node.id) && !hidden.has(node.id) && !maskedFrames.has(node.id) &&
    !node.attributes.length && !node.operations.length && !node.body.length &&
    !node.constraints.length && !node.ports.length && !nodeStereotypes(node).length;

  const collapsed = new Set<string>();
  const replacements = new Map<string, DiagramNode>();
  for (const first of diagram.nodes) {
    if (collapsed.has(first.id) || replacements.has(first.id) || !eligible(first)) continue;

    let last = first;
    const chain = [first];
    for (;;) {
      const group = children.get(last.id);
      if (group?.length !== 1 || !eligible(group[0]!)) break;
      const child = group[0]!;
      const parentPath = nodeQualifiedName(last);
      const childPath = nodeQualifiedName(child);
      // Containment can be purely visual. Compaction follows only an
      // authored namespace step, with segment boundaries intact.
      if (childPath.length !== parentPath.length + 1 || !parentPath.every((part, i) => childPath[i] === part)) break;
      chain.push(child);
      last = child;
    }
    if (chain.length < 2) continue;

    for (const node of chain.slice(0, -1)) collapsed.add(node.id);
    const label = chain.map(node => node.label ?? nodeQualifiedName(node).at(-1))
      .join(diagram.namespaceDisplaySeparator ?? '.');
    const style = Object.assign({}, ...chain.map(node => node.style));
    replacements.set(last.id, {
      ...last, parent: first.parent, label,
      ...(Object.keys(style).length && { style }),
    });
  }

  if (!collapsed.size) return view;
  const nodes = diagram.nodes.filter(node => !collapsed.has(node.id)).map(node => replacements.get(node.id) ?? node);
  return { ...view, diagram: { ...diagram, nodes } };
}
