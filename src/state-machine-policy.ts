import type {Diagnostic} from './diagnostics.js';
import type {DiagramNode, GraphDiagram, NodeKind} from './model.js';

/** Native language policies; independent of parser dialect and drawing style. */
export interface StateMachinePolicy {
  readonly containment: 'composite-substates' | 'regions';
  readonly vertexTopology: boolean;
  readonly pseudostateTriggers: 'untriggered' | 'synchronization-only';
}

export const legacyStateMachinePolicy: StateMachinePolicy = {
  containment: 'composite-substates', vertexTopology: true, pseudostateTriggers: 'untriggered',
};
export const modernStateMachinePolicy: StateMachinePolicy = {
  containment: 'regions', vertexTopology: false, pseudostateTriggers: 'synchronization-only',
};

const pseudostates = new Set<NodeKind>(['initial', 'history', 'deep-history', 'choice', 'junction', 'fork', 'join']);
const states = new Set<NodeKind>(['state', 'final', 'region']);

/**
 * UML 1.4 and 1.5 §2.12.3 define CompositeState ownership and
 * pseudostate topology. The shape of a drawn Region has no effect
 * on which branches share a concurrent owner.
 */
export function stateMachineDiagnostics(d: GraphDiagram, policy: StateMachinePolicy): Diagnostic[] {
  if (d.type !== 'state' || !policy.vertexTopology) return [];
  const diagnostics: Diagnostic[] = [];
  const add = (code: string, path: string, message: string, hint: string) => diagnostics.push({severity: 'error', code, path, message, hint});
  const nodes = new Map(d.nodes.map(node => [node.id, node]));
  const transitions = d.edges.map((edge, index) => ({edge, index})).filter(({edge}) => edge.kind === 'transition');
  const incoming = new Map<string, typeof transitions>(), outgoing = new Map<string, typeof transitions>();
  for (const record of transitions) {
    const {edge} = record;
    const ins = incoming.get(edge.to) ?? [], outs = outgoing.get(edge.from) ?? [];
    ins.push(record); outs.push(record); incoming.set(edge.to, ins); outgoing.set(edge.from, outs);
  }
  // Visual groups and notes do not create a semantic CompositeState owner.
  const owner = (node: DiagramNode): DiagramNode | undefined => {
    const seen = new Set([node.id]);
    let parent = node.parent;
    while (parent && !seen.has(parent)) {
      seen.add(parent);
      const candidate = nodes.get(parent);
      if (!candidate) return;
      if (candidate.kind === 'state' || candidate.kind === 'region') return candidate;
      parent = candidate.parent;
    }
  };
  // Owned region carriers establish concurrency. Arrangement is presentation.
  const regionCounts = new Map<string, number>();
  for (const node of d.nodes) if (node.kind === 'region') {
    const parent = owner(node);
    if (parent?.kind === 'state') regionCounts.set(parent.id, (regionCounts.get(parent.id) ?? 0) + 1);
  }
  const concurrent = new Set([...regionCounts].filter(([, count]) => count >= 2).map(([id]) => id));
  const chain = (id: string): DiagramNode[] => {
    const result: DiagramNode[] = [], seen = new Set<string>();
    let node = nodes.get(id);
    while (node && !seen.has(node.id)) { seen.add(node.id); result.push(node); node = owner(node); }
    return result;
  };
  const differentRegions = (a: string, b: string): boolean => {
    const left = chain(a), right = chain(b);
    const common = left.find(node => right.includes(node));
    if (!common || !concurrent.has(common.id)) return false;
    const x = left[left.indexOf(common) - 1], y = right[right.indexOf(common) - 1];
    return !!x && !!y && x.kind === 'region' && y.kind === 'region' && x.id !== y.id;
  };
  const unique = new Map<string | undefined, Map<NodeKind, string>>();
  d.nodes.forEach((node, i) => {
    const path = `nodes.${i}`, parent = owner(node);
    if (['initial', 'history', 'deep-history'].includes(node.kind)) {
      const siblings = unique.get(parent?.id) ?? new Map<NodeKind, string>();
      if (siblings.has(node.kind)) add('state-composite-vertex', `${path}.kind`, `Native UML ${d.umlVersion} permits at most one ${node.kind} vertex in this composite scope.`, `Reuse "${siblings.get(node.kind)}", or place this vertex in a distinct composite substate.`);
      siblings.set(node.kind, node.id); unique.set(parent?.id, siblings);
    }
    if (policy.containment === 'composite-substates') {
      if (node.kind === 'region' && (!parent || !concurrent.has(parent.id))) add('state-legacy-region', `${path}.parent`, 'A legacy region represents a CompositeState substate of a concurrent CompositeState.', 'Use a containing state with at least two owned region nodes; ordinary nested sequential states use kind state. regionLayout selects their presentation only.');
      if (parent && concurrent.has(parent.id) && node.kind !== 'region' && !['note', 'group'].includes(node.kind)) add('state-legacy-concurrent-child', `${path}.parent`, 'A native legacy concurrent state owns only composite region substates.', 'Place this vertex inside one of the concurrent state\'s region nodes.');
    }
    const ins = incoming.get(node.id) ?? [], outs = outgoing.get(node.id) ?? [];
    if (node.kind === 'initial') {
      for (const {index} of ins) add('state-initial-incoming', `edges.${index}.to`, 'An initial vertex cannot receive a transition.', 'Target an ordinary state, choice or junction instead.');
      if (outs.length > 1) add('state-initial-outgoing', `${path}.kind`, 'An initial vertex has at most one outgoing transition.', 'Use one default transition; branch through a choice or junction.');
    }
    if (node.kind === 'final') for (const {index} of outs) add('state-final-outgoing', `edges.${index}.from`, 'A final state cannot originate a transition.', 'Use an ordinary state for a lifecycle that continues.');
    if ((node.kind === 'history' || node.kind === 'deep-history') && outs.length > 1) add('state-history-outgoing', `${path}.kind`, 'A history vertex has at most one outgoing default transition.', 'Keep one history default; restored configurations are not additional authored outgoing edges.');
    if (node.kind === 'choice' || node.kind === 'junction') {
      if (!ins.length || !outs.length) add('state-pseudostate-degree', `${path}.kind`, `A ${node.kind} vertex needs at least one incoming and one outgoing transition.`, 'Connect both sides of the pseudostate; use an ordinary state for an isolated placeholder.');
    }
    if (node.kind === 'fork' || node.kind === 'join') {
      const fork = node.kind === 'fork', branches = fork ? outs : ins;
      if (fork ? ins.length !== 1 || outs.length < 2 : ins.length < 2 || outs.length !== 1) add('state-synchronization-degree', `${path}.kind`, fork ? 'A state fork needs exactly one incoming and at least two outgoing transitions.' : 'A state join needs at least two incoming and exactly one outgoing transition.', 'Connect distinct concurrent regions through the bar; use a choice/junction for sequential branching.');
      for (let a = 0; a < branches.length; a++) for (let b = a + 1; b < branches.length; b++) {
        const endpoint = fork ? 'to' : 'from', first = branches[a]!.edge[endpoint], second = branches[b]!.edge[endpoint];
        if (nodes.has(first) && nodes.has(second) && !differentRegions(first, second)) add('state-synchronization-region', `edges.${branches[b]!.index}.${endpoint}`, 'State synchronization branches must use different regions of a common concurrent state.', 'Put each branch endpoint in a distinct owned region of one concurrent composite state. Layout arrangement does not change region ownership.');
      }
    }
  });
  for (const {edge, index} of transitions) {
    const source = nodes.get(edge.from), target = nodes.get(edge.to), path = `edges.${index}`;
    if (source && !states.has(source.kind) && !pseudostates.has(source.kind)) add('state-transition-endpoint', `${path}.from`, 'A transition originates at a state vertex, not a visual group or annotation.', 'Connect a state or supported pseudostate; use an annotation edge for a note.');
    if (target && !states.has(target.kind) && !pseudostates.has(target.kind)) add('state-transition-endpoint', `${path}.to`, 'A transition targets a state vertex, not a visual group or annotation.', 'Connect a state or supported pseudostate; use an annotation edge for a note.');
    if (source?.kind === 'fork' && target && !states.has(target.kind)) add('state-synchronization-endpoint', `${path}.to`, 'A fork segment must target a State, including a composite or final state.', 'Connect each fork branch to a state in a distinct concurrent region.');
    if (target?.kind === 'join' && source && !states.has(source.kind)) add('state-synchronization-endpoint', `${path}.from`, 'A join segment must originate at a State.', 'Connect each join branch from a state in a distinct concurrent region.');
    if (policy.pseudostateTriggers === 'untriggered' && source && pseudostates.has(source.kind) && edge.trigger !== undefined && source.kind !== 'fork' && target?.kind !== 'join') add('state-pseudostate-trigger', `${path}.trigger`, 'A native legacy pseudostate transition cannot carry an opaque event trigger.', 'Put the event on an ordinary state transition. The top-level typed create-event exception is not represented by this opaque trigger field.');
  }
  return diagnostics;
}
