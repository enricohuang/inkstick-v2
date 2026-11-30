import type { Diagnostic } from './diagnostics.js';
import type { DiagramNode, FlowAnchor, GraphDiagram } from './model.js';
import { isWorkflowFlow } from './registry.js';

export function flowAnchorDiagnostics(
  diagram: GraphDiagram, nodes: ReadonlyMap<string, DiagramNode>, canContain: (node: DiagramNode) => boolean,
): Diagnostic[] {
  const anchors = diagram.flowAnchors ?? [];
  if (!anchors.length && !diagram.flowJumps) return [];
  const diagnostics: Diagnostic[] = [];
  const add = (code: string, path: string, message: string, hint: string) =>
    diagnostics.push({ severity: 'error', code, path, message, hint });
  if (!['activity', 'flowchart', 'interaction-overview'].includes(diagram.type))
    add('flow-anchor-family', diagram.flowAnchors ? 'flowAnchors' : 'flowJumps', 'Empty flow positions belong to workflow views.',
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
  const workflowEdges = new Map(diagram.edges.flatMap(edge =>
    edge.id && isWorkflowFlow(edge.kind) ? [[edge.id, edge] as const] : []));
  const bound = new Set<string>();
  for (const [index, jump] of (diagram.flowJumps ?? []).entries()) {
    const path = `flowJumps.${index}`;
    const landing = indexed.get(jump.to)?.anchor;
    if (!landing) add('flow-jump-target', path + '.to', `Unknown jump anchor "${jump.to}".`,
      'Declare the destination flowAnchor, even for a dangling jump.');
    if (!indexed.has(jump.from) && !leaf(jump.from))
      add('flow-jump-source', path + '.from', `Unknown jump source "${jump.from}".`,
        'Use a workflow vertex or a declared flow anchor.');
    if (!jump.edge) continue;
    const edge = workflowEdges.get(jump.edge);
    // UML 2.5.1 §15.2.3.3 gives an ActivityEdge a real source and target.
    // A jump can share that edge when its source anchor traces back to the
    // real vertex and its destination precedes the same continuation.
    // https://www.omg.org/spec/UML/2.5.1/PDF
    const origins = flowAnchorOrigins(jump.from, id => indexed.get(id)?.anchor);
    if (!edge || edge.to !== landing?.before || !origins.has(edge.from) || !leaf(edge.from))
      add('flow-jump-edge', path + '.edge', 'A jump binding must agree with an existing control-flow or object-flow edge.',
        'Use the ID of the flow with the same real source and the anchor’s continuation.');
    if (bound.has(jump.edge)) add('flow-jump-edge', path + '.edge', 'A workflow edge cannot bind two view jumps.',
      'Give each separately routed workflow edge its own stable ID.');
    bound.add(jump.edge);
  }
  return diagnostics;
}

export function flowAnchorOrigins(id: string, anchorOf: (id: string) => FlowAnchor | undefined): Set<string> {
  const origins = new Set<string>();
  const seen = new Set<string>();
  const pending = [id];
  for (const current of pending) {
    if (seen.has(current)) continue;
    seen.add(current);
    const anchor = anchorOf(current);
    if (anchor) pending.push(...anchor.after ?? []);
    else origins.add(current);
  }
  return origins;
}
