import type {Diagnostic} from './diagnostics.js';
import type {GraphDiagram, NodeKind} from './model.js';

/** Language meaning is selected separately from the source dialect and drawing. */
export interface ActivityPolicy {
  readonly semantics: 'state-machine' | 'token-flow';
  readonly action: 'ActionState' | 'Action';
  readonly data: 'ObjectFlowState' | 'ObjectNode';
  readonly connection: 'Transition' | 'ActivityEdge';
  readonly structuredConcurrency: boolean;
}
export const legacyActivityPolicy: ActivityPolicy = {
  semantics: 'state-machine', action: 'ActionState', data: 'ObjectFlowState', connection: 'Transition', structuredConcurrency: true,
};
export const modernActivityPolicy: ActivityPolicy = {
  semantics: 'token-flow', action: 'Action', data: 'ObjectNode', connection: 'ActivityEdge', structuredConcurrency: false,
};

const pseudostates = new Set<NodeKind>(['decision','merge','initial','fork','join']);

/**
 * UML 1.4 and 1.5 §§2.12–2.13 use an ActivityGraph specialization
 * of a state machine. Validate the selected ActionState and
 * synchronization roles while leaving captions passive.
 */
export function activityDiagnostics(d: GraphDiagram, policy: ActivityPolicy): Diagnostic[] {
  if (d.type !== 'activity' || policy.semantics !== 'state-machine') return [];
  const diagnostics: Diagnostic[] = [];
  const add = (code: string, path: string, message: string, hint: string) => diagnostics.push({severity: 'error', code, path, message, hint});
  const nodes = new Map(d.nodes.map(n => [n.id,n]));
  const transitions = d.edges.map((edge,index) => ({edge,index})).filter(({edge}) => ['control-flow','object-flow'].includes(edge.kind));
  const incoming = new Map<string,typeof transitions>(), outgoing = new Map<string,typeof transitions>();
  for (const record of transitions) {
    const {edge} = record, ins = incoming.get(edge.to) ?? [], outs = outgoing.get(edge.from) ?? [];
    ins.push(record); outs.push(record); incoming.set(edge.to,ins); outgoing.set(edge.from,outs);
  }
  // A source bar is a notation shortcut, not the UML SynchState metaclass.
  const roles = new Map<string, 'fork' | 'join'>();
  let initial: string | undefined;
  d.nodes.forEach((n,i) => {
    const path = `nodes.${i}`, ins = incoming.get(n.id) ?? [], outs = outgoing.get(n.id) ?? [];
    if (n.kind === 'action') {
      if (n.actionType) add('uml-version-feature', `${path}.actionType`, `UML ${d.umlVersion} does not use UML 2 Action specializations.`,
        'Supply an opaque legacy entry-action caption.');
      if (!n.label?.trim()) add('activity-entry-action',`${path}.label`,'A legacy ActionState needs a nonempty entry-action caption.','Describe the atomic action in label; blank view positions require a modern profile or a flowchart.');
      if (n.body.length || n.attributes.length || n.operations.length) add('activity-action-compartment',path,'A legacy ActionState cannot carry state behaviors or classifier members.','Put its entry action in label and explanatory prose in a note; exit/do/internal behaviors are not ActionState actions.');
    }
    if (n.kind === 'initial') {
      if (initial) add('activity-initial-scope',`${path}.kind`,'The legacy activity graph has one implicit top CompositeState with at most one initial vertex.','Reuse the graph initial; partitions allocate responsibility and do not introduce CompositeState scopes.');
      initial = n.id;
      for (const {index} of ins) add('activity-initial-incoming',`edges.${index}.to`,'An initial vertex cannot receive a transition.','Target an action state or decision instead.');
      if (outs.length > 1) add('activity-initial-outgoing',`${path}.kind`,'An initial vertex has at most one outgoing transition.','Branch through a decision or fork after the initial transition.');
    }
    if (n.kind === 'final') for (const {index} of outs) add('activity-final-outgoing',`edges.${index}.from`,'A legacy final state cannot originate a transition.','Use an action state for a process that continues.');
    if (n.kind === 'decision' || n.kind === 'merge') {
      if (!ins.length || !outs.length) add('activity-junction-degree',`${path}.kind`,'A legacy decision/merge junction needs incoming and outgoing transitions.','Connect both sides; a junction is not an isolated action placeholder.');
    }
    if (n.kind === 'fork' || n.kind === 'join') {
      roles.set(n.id,n.kind);
      if (n.kind === 'fork' ? ins.length !== 1 || outs.length < 2 : ins.length < 2 || outs.length !== 1)
        add('activity-synchronization-degree',`${path}.kind`,n.kind === 'fork' ? 'A legacy fork needs one input and at least two outputs.' : 'A legacy join needs at least two inputs and one output.','Connect a complete fork/join pair; partitions do not replace branches.');
    }

  });
  for (const {edge,index} of transitions) {
    const source = nodes.get(edge.from), target = nodes.get(edge.to), path = `edges.${index}`;
    // Unsupported semantic kinds receive the selected registry's notation error.
    // This separate rule diagnoses supported visual owners used as vertices.
    for (const [field,node] of [['from',source],['to',target]] as const) if (node && ['group','swimlane','note'].includes(node.kind))
      add('activity-transition-endpoint',`${path}.${field}`,'A legacy activity transition connects state vertices, not visual containers or notes.','Connect an action, object-flow state or pseudostate; use annotation edges for notes.');
    if (source && (source.kind === 'action' || pseudostates.has(source.kind)) && edge.trigger !== undefined)
      add('activity-transition-trigger',`${path}.trigger`,'Legacy ActionState completion and pseudostate outputs do not carry opaque event triggers.','Keep a displayed caption in label; typed events on ordinary waiting states and the top-level create-event exception are outside this subset.');
    if (target && roles.get(target.id) === 'join') for (const field of ['guard','trigger'] as const) if (edge[field] !== undefined)
      add('activity-join-condition',`${path}.${field}`,'A transition into a legacy join cannot have a guard or trigger.','Put the condition before the synchronized segment. Activity fork outputs may carry guards; state-machine fork restrictions are separate.');
  }
  if (!policy.structuredConcurrency) return diagnostics;
  // Iterative reachability terminates even for malformed references and loops.
  // A guarded loop with a path to its join is accepted; runtime termination is
  // deliberately not inferred from opaque guards.
  const reach = (starts: readonly string[], stop?: string, reverse = false): Set<string> => {
    const seen = new Set<string>(), pending = [...starts];
    while (pending.length) {
      const id = pending.pop()!;
      if (id === stop || seen.has(id)) continue;
      seen.add(id);
      for (const {edge} of (reverse ? incoming : outgoing).get(id) ?? []) pending.push(reverse ? edge.from : edge.to);
    }
    return seen;
  };
  const joins = [...roles].filter(([,role]) => role === 'join').map(([id]) => id);
  const predecessors = new Map(joins.map(id => [id,reach([id],undefined,true)]));
  const paired = new Map<string,string>();
  for (const [fork,role] of roles) if (role === 'fork') {
    const path = `nodes.${d.nodes.findIndex(n => n.id === fork)}.kind`, branches = outgoing.get(fork) ?? [];
    const candidates = joins.map(join => ({join,region:reach(branches.map(({edge}) => edge.to),join)})).filter(({join,region}) =>
      !region.has(fork) && branches.length >= 2 && [...region].every(id => predecessors.get(join)!.has(id)));
    // Select the first common join, rather than a later sequential join.
    const first = candidates.filter(candidate => !candidates.some(other => other !== candidate && candidate.region.has(other.join)));
    if (first.length !== 1) {
      add('activity-fork-convergence',path,'Every legacy fork branch must reconverge at one subsequent, well-nested join.','Add a common join reached by all branches; closed parallel cycles, escaping final states and ambiguous crossing joins are outside the supported structured graph.');
      continue;
    }
    const {join,region} = first[0]!;
    const owner = paired.get(join);
    if (owner) add('activity-join-pair',path,'A join cannot close two independent legacy forks.','Give nested forks their own joins and retain the outer join.');
    else paired.set(join,fork);
    const branchRegions = branches.map(({edge}) => reach([edge.to],join));
    if (branchRegions.some((left,i) => branchRegions.slice(i+1).some(right => [...left].some(id => right.has(id)))))
      add('activity-parallel-crossing',path,'Parallel legacy branches meet or cross before their matching join.','Keep branches disjoint until the join; use decisions and merges inside an individual branch. SynchState crossings are not represented.');
    for (const id of [...region,join]) for (const {edge,index} of incoming.get(id) ?? []) if (!region.has(edge.from) && edge.from !== fork)
      add('activity-parallel-entry',`edges.${index}.to`,'A transition enters a parallel branch or its join from outside the matching fork.','Enter through the fork; every join input must belong to its paired fork. Partitions and visual groups do not create an exception.');
  }
  for (const join of joins) if (!paired.has(join)) add('activity-join-pair',`nodes.${d.nodes.findIndex(n => n.id === join)}.kind`,'This legacy join has no matching structured fork.','Provide the preceding fork and its complete paths; partial concurrency and SynchState exceptions are outside this subset.');
  return diagnostics;
}
