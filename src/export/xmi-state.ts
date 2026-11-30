import type { DiagramEdge, DiagramNode, GraphDiagram, NodeKind } from '../model.js';
import { isStateFrame } from '../registry.js';
import { getUmlBackend } from '../uml.js';
import { graphCommentBody, graphCommentTethers } from './xmi-comments.js';
import type { XmiContext } from './xmi-context.js';
import { planStateXmi } from './xmi-state-plan.js';
import {
  inkstickXmiNamespace, legacyXmiUmlNamespace, modernXmiUmlNamespace, modernXmiNamespace, xmiIdentity,
  type StateXmiResult,
} from './xmi-types.js';

const pseudostates: Partial<Record<NodeKind, string>> = {
  initial: 'initial', history: 'shallowHistory', 'deep-history': 'deepHistory',
  choice: 'choice', junction: 'junction', fork: 'fork', join: 'join',
  'entry-point': 'entryPoint', 'exit-point': 'exitPoint', terminate: 'terminate',
};

function nodeData(node: DiagramNode) {
  const { style, regionLayout, ...data } = node;
  return data;
}
function edgeData(edge: DiagramEdge) {
  const { style, layout, guardDisplay, ...data } = edge;
  return data;
}

type StateContext = XmiContext<GraphDiagram>;
type Transition = { edge: DiagramEdge; index: number };
type Plan = ReturnType<typeof planStateXmi>;
type Carrier = Omit<StateXmiResult, 'xml' | 'diagnostics' | 'format' | 'mimeType' | 'dialect'>;
const nodeId = (id: string) => xmiIdentity('node', id);

export function serializeStateXmi(context: StateContext): Carrier {
  const { model, dialect, diagnose, plain } = context;
  const legacy = dialect === 'argo';
  const plan = planStateXmi(model);
  const indices = new Map(model.nodes.map((node, index) => [node.id, index]));
  const path = (node: DiagramNode) => 'nodes.' + indices.get(node.id);
  const transitions = model.edges.map((edge, index) => ({ edge, index })).filter(row => row.edge.kind === 'transition');
  const comments = model.nodes.filter(node => node.kind === 'note' || isStateFrame(node));
  const tethers = graphCommentTethers(model, comments);
  const availableTargets = new Map([
    ...plan.vertices.map(node => [node.id, nodeId(node.id)] as const),
    ...comments.map(node => [node.id, nodeId(node.id)] as const),
    ...plan.regions.flatMap(region => region.node ? [[region.node.id, legacy ? nodeId(region.node.id) : region.id] as const] : []),
  ]);
  const transitionIds = new Map(transitions.flatMap(({ edge, index }) => edge.id ? [[edge.id, edgeId(edge, index)] as const] : []));
  const commentAttributes = (note: DiagramNode) => {
    const targets = [...(tethers.get(note.id) ?? [])].flatMap(target => {
      const identity = availableTargets.get(target);
      if (identity) return [identity];
      diagnose('xmi-state-comment-target', path(note), 'This displayed note target has no typed semantic identity in the State carrier.',
        'The drawing attachment remains in the authoring data. A visual group needs no State identity.');
      return [];
    });
    const attachment = note.attachment;
    if (attachment && 'edge' in attachment) {
      const reference = transitionIds.get(attachment.edge);
      if (reference) targets.push(reference);
      else diagnose('xmi-state-comment-target', path(note), 'This displayed relationship has no typed Transition identity.',
        'The exact edge attachment remains in tagged data.');
    }
    return { body: isStateFrame(note) ? plain(note.label ?? note.id) : graphCommentBody(model, note), annotatedElement: targets.join(' ') || undefined };
  };
  const nativeLegacy = getUmlBackend(model.umlVersion).rules.stateMachine.containment === 'composite-substates';
  const vertexIds = new Set(plan.vertices.map(node => node.id));
  if (legacy && nativeLegacy) for (const node of model.nodes) if (node.kind === 'region') vertexIds.add(node.id);

  if (!plan.vertices.length) diagnose('xmi-state-empty', 'nodes', 'State XMI requires at least one state vertex.',
    'Add a state; notes and visual groups alone do not define a state machine.', 'error');
  diagnose('xmi-state-projection', 'umlVersion',
    `The ${dialect} dialect projects state notation into ${legacy ? 'a UML 1.4 StateMachine (XMI 1.1)' : 'a UML 2.4.1 StateMachine (XMI 2.1)'} carrier; the source remains UML ${model.umlVersion}.`,
    'Carrier versions are independent of source validation. Opaque events/actions are not resolved or executed; this is selected interchange, not full state-machine conformance.');
  if (!legacy) for (const region of plan.regions) {
    if (region.node && plan.nearest(region.node, ['state', 'region'])?.kind === 'region') diagnose(
      'xmi-state-region-scope', path(region.node) + '.parent',
      'A Region cannot directly own another Region; this carrier attaches it to the nearest State or StateMachine.',
      'The original parent is annotated. Use a composite State for another level of semantic containment.',
    );
  }
  stateTopology(context, plan, path, transitions);
  for (const node of plan.vertices) {
    if (node.body.length || node.attributes.length || node.operations.length || node.constraints.length)
      diagnose('xmi-state-behavior', path(node), 'Displayed state behavior/constraints remain opaque authoring data.',
        'Entry/exit/do prose and internal-transition captions do not declare typed Actions, Behaviors or internal Transitions.');
  }
  // UML 2.5.1 §14.2.3.4.4 defines History for a Region. Keep the
  // composite selector in the authoring payload and retain the State
  // identity in the typed Transition.
  // https://www.omg.org/spec/UML/2.5.1/PDF
  for (const { edge, index } of transitions) {
    for (const field of ['sourceHistory', 'targetHistory'] as const) if (edge[field]) {
      diagnose('xmi-state-composite-history', `edges.${index}.${field}`,
        'A composite History selector stays passive; this carrier transition uses its State identity.',
        'Resolve a Region-owned history vertex for a typed UML History target. The selector is retained in Inkstick annotations.');
    }
    if (!vertexIds.has(edge.from) || !vertexIds.has(edge.to)) {
      const regionEnd = (['from', 'to'] as const).find(end => plan.nodes.get(edge[end])?.kind === 'region');
      if (nativeLegacy && !legacy && regionEnd)
        diagnose('xmi-state-region-carrier', `edges.${index}.${regionEnd}`,
          'A UML 2 Region carrier cannot directly represent this legacy CompositeState transition endpoint.',
          'Choose xmi dialect argo to retain the legacy region-as-State identity. The source version and endpoint are not converted silently.', 'error');
      else diagnose('xmi-state-endpoint', 'edges.' + index, 'A Transition endpoint has no semantic State/Vertex identity.',
        'Target a declared state or pseudostate; visual groups and annotations cannot become StateMachine vertices.', 'error');
    }
    if (edge.trigger !== undefined) diagnose('xmi-state-trigger', `edges.${index}.trigger`,
      'This trigger caption has no resolved Event identity and remains passive authoring data.',
      'A label cannot select CallEvent, SignalEvent, TimeEvent or ChangeEvent; export does not invent that distinction.');
  }

  const snapshot = {
    version: model.version, umlVersion: model.umlVersion, type: model.type,
    nodes: model.nodes.map(nodeData), edges: model.edges.map(edgeData),
  };
  const input = { context, plan, path, comments, commentAttributes, transitions, snapshot };
  const counts = legacy ? emitLegacyState(input) : emitModernState(input);
  const serialization = legacy
    ? { xmiVersion: '1.1' as const, umlVersion: '1.4' as const }
    : { xmiVersion: '2.1' as const, umlVersion: '2.4.1' as const };
  return {
    family: 'state', model, serialization, vertexCount: vertexIds.size,
    transitionCount: transitions.length, commentCount: comments.length, ...counts,
  };
}

function stateTopology(context: StateContext, plan: Plan, path: (node: DiagramNode) => string, transitions: Transition[]) {
  const topology = (at: string, message: string) => context.diagnose('xmi-state-topology', at, message,
    'The authoring graph is preserved. Resolve the state-machine topology before claiming UML execution or metamodel conformance.');
  const defaults = ['initial', 'history', 'deep-history'];
  for (const region of plan.regions) for (const kind of defaults) {
    if (region.vertices.filter(node => node.kind === kind).length > 1)
      topology(region.node ? path(region.node) : 'nodes', `This projected Region contains more than one ${kind} vertex.`);
  }
  for (const node of plan.vertices) {
    const incoming = transitions.filter(({ edge }) => edge.to === node.id);
    const outgoing = transitions.filter(({ edge }) => edge.from === node.id);
    if (['final', 'terminate'].includes(node.kind) && outgoing.length)
      topology(path(node), `A ${node.kind} vertex has outgoing transitions.`);
    if (defaults.includes(node.kind) && outgoing.length > 1)
      topology(path(node), `A ${node.kind} vertex has more than one outgoing transition.`);
    if (node.kind === 'initial' && incoming.length) topology(path(node), 'An initial vertex has incoming transitions.');
    if (node.kind === 'fork' || node.kind === 'join') {
      const fork = node.kind === 'fork';
      const ends = (fork ? outgoing : incoming).map(({ edge }) => plan.vertexRegions.get(fork ? edge.to : edge.from));
      const valid = ends.length >= 2 && ends.every(region => region?.owner !== undefined && region.owner === ends[0]!.owner)
        && new Set(ends).size === ends.length;
      if (!valid || (fork ? incoming.length : outgoing.length) !== 1)
        topology(path(node), `This ${node.kind} does not establish the complete incoming/outgoing pattern across distinct Regions of one orthogonal State.`);
    }
  }
}

interface StateCarrierInput {
  context: StateContext;
  plan: Plan;
  path(node: DiagramNode): string;
  comments: DiagramNode[];
  commentAttributes(node: DiagramNode): { body: string; annotatedElement?: string };
  transitions: Transition[];
  snapshot: unknown;
}
const edgeId = (edge: DiagramEdge, index: number) => xmiIdentity('edge', edge.id ?? '@' + index);

/** UML 2.4.1 Superstructure §§15.3.8, 15.3.10, 15.3.12 and 15.3.14.
 * Connection points belong to their State or StateMachine. Guards and
 * effects use distinct opaque elements; trigger text creates no Event. */
function emitModernState({ context, plan, path, comments, commentAttributes, transitions, snapshot }: StateCarrierInput) {
  const { model, options, source, writer, diagnose, plain, attrs, emit } = context;
  const typed = (tag: string, kind: string, fields: Record<string, string | undefined>, at: string, depth: number, open = false) =>
    emit(depth, '<' + tag + attrs({ 'xmi:type': 'uml:' + kind, ...fields }, at) + (open ? '>' : '/>'));
  let stateCount = 0, pseudostateCount = 0, regionCount = 0;
  const ownedTransitions = new Map<string, Transition[]>();
  for (const row of transitions) {
    let region = plan.transitionRegion(row.edge.from, row.edge.to);
    if (!region) {
      region = plan.regionsByOwner.get(undefined)![0]!;
      diagnose('xmi-state-transition-scope', 'edges.' + row.index,
        'These vertices have no common containing Region; the Transition uses the first StateMachine Region as an explicit carrier policy.',
        'The original containment is retained. This is not a cross-region execution or LCA-conformance claim.');
    }
    const owned = ownedTransitions.get(region.id) ?? [];
    owned.push(row);
    ownedTransitions.set(region.id, owned);
  }
  const transition = ({ edge, index }: Transition, depth: number) => {
    const at = 'edges.' + index, id = edgeId(edge, index);
    const caption = [edge.trigger, edge.label, edge.guard === undefined ? undefined : '[' + edge.guard + ']',
      edge.effect === undefined ? undefined : '/ ' + edge.effect].filter(Boolean).join(' ');
    typed('transition', 'Transition', {
      'xmi:id': id, name: plain(caption), source: nodeId(edge.from), target: nodeId(edge.to),
      kind: 'external', 'ink:data': JSON.stringify(edgeData(edge)),
    }, at, depth, true);
    if (edge.guard !== undefined) {
      const guard = at + '.guard';
      typed('guard', 'Constraint', { 'xmi:id': xmiIdentity('guard', id) }, guard, depth + 1, true);
      typed('specification', 'OpaqueExpression', { 'xmi:id': xmiIdentity('expression', id) }, guard, depth + 2, true);
      emit(depth + 3, '<body>' + writer.escape(edge.guard, guard) + '</body>');
      emit(depth + 2, '</specification>');
      emit(depth + 1, '</guard>');
    }
    if (edge.effect !== undefined) {
      const effect = at + '.effect';
      typed('effect', 'OpaqueBehavior', { 'xmi:id': xmiIdentity('behavior', id) }, effect, depth + 1, true);
      emit(depth + 2, '<body>' + writer.escape(edge.effect, effect) + '</body>');
      emit(depth + 1, '</effect>');
    }
    emit(depth, '</transition>');
  };
  const connections = (owner: string | undefined, depth: number) => {
    for (const [id, parent] of plan.connectionOwners) {
      if (parent !== owner) continue;
      const node = plan.nodes.get(id)!;
      typed('connectionPoint', 'Pseudostate', {
        'xmi:id': nodeId(id), name: plain(node.label ?? id), kind: pseudostates[node.kind],
        'ink:data': JSON.stringify(nodeData(node)),
      }, path(node), depth);
      pseudostateCount++;
    }
  };
  const regions = (owner: string | undefined, depth: number) => {
    for (const region of plan.regionsByOwner.get(owner) ?? []) {
      const node = region.node;
      typed('region', 'Region', {
        'xmi:id': region.id, name: node ? plain(node.label ?? node.id) : undefined,
        ...(node && { 'ink:data': JSON.stringify(nodeData(node)) }),
      }, node ? path(node) : '$', depth, true);
      regionCount++;
      for (const vertex of region.vertices) {
        const kind = vertex.kind === 'state' ? 'State' : vertex.kind === 'final' ? 'FinalState' : 'Pseudostate';
        if (kind === 'Pseudostate') pseudostateCount++;
        else stateCount++;
        typed('subvertex', kind, {
          'xmi:id': nodeId(vertex.id), name: plain(vertex.label ?? vertex.id),
          kind: kind === 'Pseudostate' ? pseudostates[vertex.kind] : undefined,
          'ink:data': JSON.stringify(nodeData(vertex)),
        }, path(vertex), depth + 1, true);
        regions(vertex.id, depth + 2);
        connections(vertex.id, depth + 2);
        emit(depth + 1, '</subvertex>');
      }
      for (const row of ownedTransitions.get(region.id) ?? []) transition(row, depth + 1);
      emit(depth, '</region>');
    }
  };

  const title = plain(model.title || 'Inkstick');
  emit(0, '<?xml version="1.0" encoding="UTF-8"?>');
  emit(0, '<uml:Model' + attrs({
    'xmlns:uml': modernXmiUmlNamespace, 'xmlns:xmi': modernXmiNamespace, 'xmlns:ink': inkstickXmiNamespace,
    'xmi:version': '2.1', 'xmi:id': 'inkstick_model', name: title,
  }, '$') + '>');
  typed('packagedElement', 'StateMachine', { 'xmi:id': 'inkstick_state_machine', name: title }, '$', 1, true);
  regions(undefined, 2);
  connections(undefined, 2);
  // UML 2.4.1 Superstructure §§7.3.9 and 7.3.14. The StateMachine
  // owns Comment objects. Its Region only admits actual vertices.
  // https://www.omg.org/spec/UML/2.4.1/Superstructure/PDF
  for (const note of comments) typed('ownedComment', 'Comment', {
    'xmi:id': nodeId(note.id), ...commentAttributes(note), 'ink:data': JSON.stringify(nodeData(note)),
  }, path(note), 2);
  emit(1, '</packagedElement>');
  emit(1, '<xmi:Extension extender="Inkstick">');
  emit(2, '<ink:annotations' + attrs({ model: JSON.stringify(snapshot) }, '$') + '/>');
  if (options.metadata) emit(2, '<ink:metadata' + attrs({ model: JSON.stringify(model), source }, '$') + '/>');
  emit(1, '</xmi:Extension>');
  emit(0, '</uml:Model>');
  return { stateCount, pseudostateCount, regionCount };
}

/** UML 1.4 §§2.12.2.3, 2.12.2.7, 2.12.2.11 and 2.12.2.17.
 * Legacy CompositeState ownership carries each Region's displayed
 * identity. UML 2 connection point kinds use passive legacy carriers. */
function emitLegacyState({ context, plan, path, comments, commentAttributes, transitions, snapshot }: StateCarrierInput) {
  const { model, options, source, diagnose, plain, attrs, emit } = context;
  let stateCount = 0, pseudostateCount = 0, regionCount = 0;
  const tag = (depth: number, data: unknown, at: string) => {
    emit(depth, '<UML:ModelElement.taggedValue>');
    emit(depth + 1, '<UML:TaggedValue' + attrs({ tag: 'inkstick', value: JSON.stringify(data) }, at) + '/>');
    emit(depth, '</UML:ModelElement.taggedValue>');
  };
  const children = new Map<string | undefined, DiagramNode[]>();
  for (const node of model.nodes.filter(node => node.kind !== 'group' && node.kind !== 'note')) {
    const parent = plan.nearest(node, ['state', 'region'])?.id;
    const siblings = children.get(parent) ?? [];
    siblings.push(node);
    children.set(parent, siblings);
  }
  const concurrent = (nodes: DiagramNode[]) => String(nodes.filter(node => node.kind === 'region').length > 1);
  const modernOnly = new Set(['entry-point', 'exit-point', 'terminate']);
  const visit = (node: DiagramNode, owner: string, depth: number) => {
    const at = path(node);
    const owned = children.get(node.id) ?? [];
    const composite = node.kind === 'region' || node.container === true || owned.length > 0;
    const kind = node.kind === 'final' ? 'FinalState' : pseudostates[node.kind] && !modernOnly.has(node.kind)
      ? 'Pseudostate' : composite ? 'CompositeState' : 'SimpleState';
    if (modernOnly.has(node.kind)) diagnose('xmi-state-legacy-kind', at + '.kind',
      `UML 1.4 has no ${node.kind} Pseudostate kind; its identity uses a passive SimpleState carrier.`,
      'Choose standard, star or script for typed UML 2 connection points/termination. The original kind remains annotated; this is not a behavioral migration.');
    if (node.kind === 'region') regionCount++;
    else if (kind === 'Pseudostate') pseudostateCount++;
    else stateCount++;
    emit(depth, '<UML:' + kind + attrs({
      'xmi.id': nodeId(node.id), name: plain(node.label ?? node.id), container: owner,
      kind: kind === 'Pseudostate' ? pseudostates[node.kind] : undefined,
      isConcurrent: composite ? concurrent(owned) : undefined,
    }, at) + '>');
    tag(depth + 1, nodeData(node), at);
    if (owned.length) {
      emit(depth + 1, '<UML:CompositeState.subvertex>');
      for (const child of owned) visit(child, nodeId(node.id), depth + 2);
      emit(depth + 1, '</UML:CompositeState.subvertex>');
    }
    emit(depth, '</UML:' + kind + '>');
  };

  const top = children.get(undefined) ?? [];
  emit(0, '<?xml version="1.0" encoding="UTF-8"?>');
  emit(0, '<XMI' + attrs({ 'xmlns:UML': legacyXmiUmlNamespace, 'xmlns:ink': inkstickXmiNamespace, 'xmi.version': '1.1' }, '$') + '>');
  emit(1, '<XMI.header>');
  emit(2, '<XMI.metamodel xmi.name="UML" xmi.version="1.4"/>');
  emit(1, '</XMI.header>');
  emit(1, '<XMI.content>');
  emit(2, '<UML:Model xmi.id="inkstick_model"' + attrs({ name: plain(model.title || 'Inkstick') }, '$') + '>');
  tag(3, snapshot, '$');
  emit(3, '<UML:Namespace.ownedElement>');
  emit(4, '<UML:StateMachine xmi.id="inkstick_state_machine">');
  emit(5, '<UML:StateMachine.top>');
  emit(6, '<UML:CompositeState xmi.id="inkstick_top"' + attrs({ isConcurrent: concurrent(top) }, '$') + '>');
  emit(7, '<UML:CompositeState.subvertex>');
  for (const node of top) visit(node, 'inkstick_top', 8);
  emit(7, '</UML:CompositeState.subvertex>');
  emit(6, '</UML:CompositeState>');
  emit(5, '</UML:StateMachine.top>');
  emit(5, '<UML:StateMachine.transitions>');
  for (const { edge, index } of transitions) {
    const at = 'edges.' + index, id = edgeId(edge, index);
    emit(6, '<UML:Transition' + attrs({
      'xmi.id': id, name: plain([edge.trigger, edge.label].filter(Boolean).join(' ')),
      source: nodeId(edge.from), target: nodeId(edge.to), stateMachine: 'inkstick_state_machine',
    }, at) + '>');
    tag(7, edgeData(edge), at);
    if (edge.guard !== undefined) {
      const guard = at + '.guard';
      emit(7, '<UML:Transition.guard>');
      emit(8, '<UML:Guard' + attrs({ 'xmi.id': xmiIdentity('guard', id) }, guard) + '>');
      emit(9, '<UML:Guard.expression>');
      emit(10, '<UML:BooleanExpression' + attrs({ 'xmi.id': xmiIdentity('expression', id), body: edge.guard }, guard) + '/>');
      emit(9, '</UML:Guard.expression>');
      emit(8, '</UML:Guard>');
      emit(7, '</UML:Transition.guard>');
    }
    if (edge.effect !== undefined) {
      const effect = at + '.effect';
      emit(7, '<UML:Transition.effect>');
      emit(8, '<UML:UninterpretedAction' + attrs({ 'xmi.id': xmiIdentity('behavior', id) }, effect) + '>');
      emit(9, '<UML:Action.script>');
      emit(10, '<UML:ActionExpression' + attrs({ 'xmi.id': xmiIdentity('expression', id + ':effect'), body: edge.effect }, effect) + '/>');
      emit(9, '</UML:Action.script>');
      emit(8, '</UML:UninterpretedAction>');
      emit(7, '</UML:Transition.effect>');
    }
    emit(6, '</UML:Transition>');
  }
  emit(5, '</UML:StateMachine.transitions>');
  emit(4, '</UML:StateMachine>');
  for (const note of comments) {
    emit(4, '<UML:Comment' + attrs({ 'xmi.id': nodeId(note.id), ...commentAttributes(note) }, path(note)) + '>');
    tag(5, nodeData(note), path(note));
    emit(4, '</UML:Comment>');
  }
  emit(3, '</UML:Namespace.ownedElement>');
  emit(2, '</UML:Model>');
  emit(1, '</XMI.content>');
  if (options.metadata) {
    emit(1, '<XMI.extensions xmi.extender="Inkstick">');
    emit(2, '<ink:metadata' + attrs({ model: JSON.stringify(model), source }, '$') + '/>');
    emit(1, '</XMI.extensions>');
  }
  emit(0, '</XMI>');
  return { stateCount, pseudostateCount, regionCount };
}
