import type { Diagnostic } from './diagnostics.js';
import type { ConditionalChain, DiagramEdge, DiagramNode, GraphDiagram } from './model.js';

export function conditionalLayout(diagram: GraphDiagram, chain: ConditionalChain): 'horizontal' | 'vertical' {
  return chain.layout ?? diagram.layoutOptions?.conditionalLayout ?? 'horizontal';
}

export function conditionalChainDiagnostics(diagram: GraphDiagram, nodes: ReadonlyMap<string, DiagramNode>): Diagnostic[] {
  const diagnostics: Diagnostic[] = [];
  if (diagram.conditionalChains === undefined && diagram.layoutOptions?.conditionalLayout === undefined) return diagnostics;
  const add = (code: string, path: string, message: string, hint: string, severity: Diagnostic['severity'] = 'error') =>
    diagnostics.push({ code, path, message, hint, severity });
  if (!['activity', 'flowchart', 'interaction-overview'].includes(diagram.type))
    add('conditional-layout-family', diagram.conditionalChains ? 'conditionalChains' : 'layoutOptions.conditionalLayout',
      'Conditional layout belongs to an Activity, flowchart or interaction overview.',
      'Use workflow decision nodes and authored ControlFlows.');
  if (!diagram.conditionalChains) return diagnostics;

  const from = new Map<string, DiagramEdge[]>();
  for (const edge of diagram.edges) {
    const outgoing = from.get(edge.from) ?? [];
    outgoing.push(edge);
    from.set(edge.from, outgoing);
  }

  const seen = new Set<string>();
  for (const [index, chain] of diagram.conditionalChains.entries()) {
    const path = `conditionalChains.${index}`;
    if (new Set(chain.decisions.map(id => nodes.get(id)?.parent)).size > 1)
      add('conditional-layout-fixed', path, 'Predicate containment can take precedence over chain alignment.',
        'Place the decisions in a shared visual scope to align them.', 'warning');
    const direction = conditionalLayout(diagram, chain) === 'vertical' ? 'down' : 'right';
    for (const [position, id] of chain.decisions.entries()) {
      const at = `${path}.decisions.${position}`;
      if (nodes.get(id)?.kind !== 'decision')
        add('conditional-chain-decision', at, `Conditional predicate "${id}" must identify an existing decision node.`,
          'List existing decision IDs in fallback order.');
      if (seen.has(id))
        add('conditional-chain-duplicate', at, 'A decision cannot appear twice in conditional chains.',
          'Use distinct decision IDs for each predicate in each chain.');
      seen.add(id);
      if (position === 0) continue;
      // UML 2.5.1 §15.3.3.6 assigns fallback to an outgoing
      // ActivityEdge. The view groups the predicates by an existing flow.
      // https://www.omg.org/spec/UML/2.5.1/PDF
      const links = (from.get(chain.decisions[position - 1]!) ?? []).filter(edge => edge.to === id);
      if (!links.some(edge => edge.kind === 'control-flow'))
        add('conditional-chain-flow', at, 'Adjacent conditional predicates require an existing control-flow edge.',
          'Declare the fallback relation between the adjacent predicates.');
      if (links.some(edge => edge.rankConstraint !== false && edge.layout && edge.layout.direction !== direction))
        add('conditional-layout-conflict', at, 'An explicit edge direction overrides this conditional arrangement.',
          'Keep that edge direction or remove it to use the chain preference.', 'warning');
    }
  }
  return diagnostics;
}
