import type { Diagnostic } from './diagnostics.js';
import type { DiagramNode, FlowAnchor, GraphDiagram } from './model.js';

export function flowAnchorDiagnostics(
  diagram: GraphDiagram, nodes: ReadonlyMap<string, DiagramNode>, canContain: (node: DiagramNode) => boolean,
): Diagnostic[] {
  const anchors = diagram.flowAnchors;
  if (!anchors) return [];
  const diagnostics: Diagnostic[] = [];
  const add = (code: string, path: string, message: string, hint: string) =>
    diagnostics.push({ severity: 'error', code, path, message, hint });
  if (!['activity', 'flowchart', 'interaction-overview'].includes(diagram.type))
    add('flow-anchor-family', 'flowAnchors', 'Empty flow positions belong to workflow views.',
      'Use activity, interaction-overview or flowchart with real nodes for UML vertices.');

  const indexed = new Map<string, { anchor: FlowAnchor; index: number }>();
  const lanes = diagram.swimlanes && new Set(diagram.swimlanes);
  for (const [index, anchor] of anchors.entries()) {
    const path = `flowAnchors.${index}`;
    if (nodes.has(anchor.id) || indexed.has(anchor.id))
      add('flow-anchor-duplicate', path + '.id', `Flow position "${anchor.id}" repeats an identity.`,
        'Use an anchor ID distinct from every node and other anchor.');
    if (!indexed.has(anchor.id)) indexed.set(anchor.id, { anchor, index });
    const owner = anchor.parent && nodes.get(anchor.parent);
    if (anchor.parent && (!owner || !canContain(owner)))
      add('flow-anchor-parent', path + '.parent', 'An anchor parent must be an existing container.',
        'Use the same partition or swimlane ownership as the surrounding path.');
    if (lanes) {
      let root = owner || undefined;
      const seen = new Set<string>();
      while (root?.parent && !seen.has(root.id)) {
        seen.add(root.id);
        root = nodes.get(root.parent);
      }
      if (!root || !lanes.has(root.id))
        add('flow-anchor-lane', path + '.parent', 'Every position in a swimlane view needs lane ownership.',
          'Set parent to a declared swimlane or its nested partition.');
    }
  }

  const leaf = (id: string) => {
    const node = nodes.get(id);
    return node !== undefined && !canContain(node) && node.kind !== 'note';
  };
  for (const [index, anchor] of anchors.entries()) {
    const path = `flowAnchors.${index}`;
    if (anchor.before && !leaf(anchor.before))
      add('flow-anchor-reference', path + '.before', `Unknown workflow continuation "${anchor.before}".`,
        'Use a real workflow vertex as the continuation.');
    const seen = new Set<string>();
    for (const [position, id] of (anchor.after ?? []).entries()) {
      if (!indexed.has(id) && !leaf(id))
        add('flow-anchor-reference', `${path}.after.${position}`, `Unknown workflow position "${id}".`,
          'Use a workflow vertex or another flow anchor.');
      if (seen.has(id)) add('flow-anchor-duplicate', `${path}.after.${position}`,
        'A position cannot repeat a predecessor.', 'List each predecessor once.');
      seen.add(id);
    }
  }

  // A workflow may have return edges. Only the presentation order between
  // anchors is acyclic, so the traversal follows anchor references alone.
  const visits = new Map<string, 'active' | 'done'>();
  for (const root of indexed.keys()) {
    if (visits.has(root)) continue;
    const stack = [{ id: root, closing: false }];
    while (stack.length) {
      const { id, closing } = stack.pop()!;
      if (closing) { visits.set(id, 'done'); continue; }
      const state = visits.get(id);
      if (state === 'done') continue;
      const entry = indexed.get(id)!;
      if (state === 'active') {
        add('flow-anchor-cycle', `flowAnchors.${entry.index}.after`, 'Anchor ordering contains a cycle.',
          'Keep the ordering of empty positions acyclic.');
        continue;
      }
      visits.set(id, 'active');
      stack.push({ id, closing: true });
      for (const predecessor of entry.anchor.after ?? []) {
        if (indexed.has(predecessor)) stack.push({ id: predecessor, closing: false });
      }
    }
  }
  return diagnostics;
}
