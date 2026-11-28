import type { UmlModelIdentity } from './ownership.js';
import { NativeStateViewContext, stateIdentityKey as key } from './state-view-context.js';

export const nativeStatePseudostateGlyphs = {
  initial: 'initial',
  choice: 'choice',
  junction: 'junction',
  fork: 'fork',
  join: 'join',
  shallowHistory: 'history',
  deepHistory: 'deep-history',
} as const;
export interface NativeStateRegionInfo {
  readonly identity: UmlModelIdentity;
  readonly owner: UmlModelIdentity;
  readonly vertices: readonly UmlModelIdentity[];
  readonly transitions: readonly UmlModelIdentity[];
}
export interface NativeStateVertexInfo {
  readonly identity: UmlModelIdentity;
  readonly region: UmlModelIdentity;
  readonly metaclass: 'State' | 'FinalState' | 'Pseudostate';
  readonly regions: readonly UmlModelIdentity[];
  readonly pseudostateKind?: keyof typeof nativeStatePseudostateGlyphs;
  readonly deferredTriggers: readonly UmlModelIdentity[];
}
export interface NativeStateTransitionInfo {
  readonly identity: UmlModelIdentity;
  readonly region: UmlModelIdentity;
  readonly source: UmlModelIdentity;
  readonly target: UmlModelIdentity;
  readonly kind: 'external' | 'local' | 'internal';
}
export interface NativeStateFacetDecision {
  readonly element: UmlModelIdentity;
  readonly rule: string;
  readonly sourcePath: string;
  readonly value: true;
}

/** Selected ownership/cardinality/kind facets;not complete StateMachine semantics. */
/**
 * Resolve Region ownership before selecting visible vertices and transitions.
 * UML 2.5.1 §§14.5.6 and 14.5.8–14.5.11 supply the metaclass rule IDs.
 */
export class NativeStateViewTree {
  readonly regions = new Map<string, NativeStateRegionInfo>();
  readonly vertices = new Map<string, NativeStateVertexInfo>();
  readonly transitions = new Map<string, NativeStateTransitionInfo>();
  readonly decisions: NativeStateFacetDecision[] = [];
  readonly machineRegions: readonly UmlModelIdentity[];
  constructor(readonly c: NativeStateViewContext) {
    const machine = c.options.stateMachine,
      root = c.node(machine);
    if (root.metaclass !== 'StateMachine')
      c.fail(
        machine,
        '',
        'native-state-root-kind',
        'Select an exact native StateMachine;ProtocolStateMachine execution is outside the adapter.',
        c.catalog.isSubtypeOf(root.metaclass, 'StateMachine') ? 'unsupported-capability' : 'invalid-model',
      );
    for (const field of ['connectionPoint', 'extendedStateMachine'])
      if (c.refs(machine, field).length)
        c.fail(
          machine,
          field,
          'native-state-feature-unsupported',
          'Connection-point and inherited-machine expansion are outside this finite adapter.',
          'unsupported-capability',
        );
    this.machineRegions = c.refs(machine, 'region');
    if (!this.machineRegions.length)
      c.fail(
        machine,
        'region',
        'native-state-machine-region',
        'The selected StateMachine requires at least one actual Region.',
      );
    const queue = this.machineRegions.map((region) => ({ region, owner: machine }));
    for (const { region, owner } of queue) {
      c.spend();
      if (this.regions.has(key(region)))
        c.fail(region, 'owner', 'native-state-region-owner', 'A selected Region must have one native owner.');
      if (
        c.node(region).metaclass !== 'Region' ||
        key(c.owner(region) ?? { resource: '', ref: '' }) !== key(owner)
      )
        c.fail(
          region,
          'owner',
          'native-state-region-owner',
          'Region containment must match its actual StateMachine or State owner.',
        );
      const inMachine = c.refs(region, 'stateMachine'),
        inState = c.refs(region, 'state'),
        machineOwner = key(owner) === key(machine);
      this.check(
        region,
        'Region-owned',
        machineOwner
          ? inMachine.length === 1 && key(inMachine[0]!) === key(owner) && inState.length === 0
          : inState.length === 1 && key(inState[0]!) === key(owner) && inMachine.length === 0,
      );
      const vertices = c.refs(region, 'subvertex'),
        transitions = c.refs(region, 'transition');
      this.regions.set(key(region), { identity: region, owner, vertices, transitions });
      for (const vertex of vertices) {
        if (this.vertices.has(key(vertex)))
          c.fail(
            vertex,
            'container',
            'native-state-vertex-owner',
            'A Vertex must have one native containing Region.',
          );
        const n = c.node(vertex),
          container = c.one(vertex, 'container', true);
        if (
          key(c.owner(vertex) ?? { resource: '', ref: '' }) !== key(region) ||
          key(container!) !== key(region)
        )
          c.fail(
            vertex,
            'container',
            'native-state-vertex-owner',
            'The Vertex owner and container must identify its actual Region.',
          );
        if (!['State', 'FinalState', 'Pseudostate'].includes(n.metaclass))
          c.fail(
            vertex,
            '',
            'native-state-vertex-unsupported',
            'Only the documented State,FinalState and finite Pseudostate subset is projected.',
            'unsupported-capability',
          );
        let regions: readonly UmlModelIdentity[] = [],
          pseudostateKind: NativeStateVertexInfo['pseudostateKind'],
          deferredTriggers: readonly UmlModelIdentity[] = [];
        if (n.metaclass === 'Pseudostate') {
          const kind = c.scalar(vertex, 'kind');
          if (typeof kind !== 'string' || !Object.hasOwn(nativeStatePseudostateGlyphs, kind))
            c.fail(
              vertex,
              'kind',
              'native-state-pseudostate-unsupported',
              'The native Pseudostate kind is outside the finite initial/choice/junction/fork/join/history subset.',
              'unsupported-capability',
            );
          pseudostateKind = kind as NativeStateVertexInfo['pseudostateKind'];
        } else {
          regions = c.refs(vertex, 'region');
          if (n.metaclass === 'FinalState')
            for (const [field, rule] of [
              ['region', 'no_regions'],
              ['submachine', 'cannot_reference_submachine'],
              ['entry', 'no_entry_behavior'],
              ['exit', 'no_exit_behavior'],
              ['doActivity', 'no_state_behavior'],
            ] as const)
              this.check(vertex, 'FinalState-' + rule, c.refs(vertex, field).length === 0);
          for (const field of ['submachine', 'connection', 'connectionPoint'])
            if (c.refs(vertex, field).length)
              c.fail(
                vertex,
                field,
                'native-state-feature-unsupported',
                'Submachine/connection-point expansion is outside the static adapter;the native records remain preserved.',
                'unsupported-capability',
              );
          deferredTriggers = c.refs(vertex, 'deferrableTrigger');
          for (const child of regions) queue.push({ region: child, owner: vertex });
        }
        this.vertices.set(key(vertex), {
          identity: vertex,
          region,
          metaclass: n.metaclass as NativeStateVertexInfo['metaclass'],
          regions,
          pseudostateKind,
          deferredTriggers,
        });
      }
      for (const transition of transitions) {
        if (c.node(transition).metaclass !== 'Transition')
          c.fail(
            transition,
            '',
            'native-state-transition-unsupported',
            'Protocol/specialized Transition admission is outside this adapter.',
            'unsupported-capability',
          );
        const container = c.one(transition, 'container', true);
        if (
          key(c.owner(transition) ?? { resource: '', ref: '' }) !== key(region) ||
          key(container!) !== key(region)
        )
          c.fail(
            transition,
            'container',
            'native-state-transition-owner',
            'A Transition must be owned by its actual container Region.',
          );
        const source = c.one(transition, 'source', true)!,
          target = c.one(transition, 'target', true)!,
          kind = c.scalar(transition, 'kind');
        if (!['external', 'internal', 'local'].includes(String(kind)))
          c.fail(
            transition,
            'kind',
            'native-state-transition-kind',
            'The native Transition kind is not supported.',
            'unsupported-capability',
          );
        this.transitions.set(key(transition), {
          identity: transition,
          region,
          source,
          target,
          kind: kind as NativeStateTransitionInfo['kind'],
        });
      }
    }
    for (const region of this.regions.values())
      for (const [kind, rule] of [
        ['initial', 'initial_vertex'],
        ['shallowHistory', 'shallow_history_vertex'],
        ['deepHistory', 'deep_history_vertex'],
      ] as const) {
        const count = region.vertices.filter((id) => {
          c.spend();
          return this.vertices.get(key(id))?.pseudostateKind === kind;
        }).length;
        this.check(region.identity, 'Region-' + rule, count <= 1);
      }
    for (const vertex of this.vertices.values()) {
      const incoming = c.refs(vertex.identity, 'incoming'),
        outgoing = c.refs(vertex.identity, 'outgoing');
      for (const edge of [...incoming, ...outgoing])
        if (!this.transitions.has(key(edge)))
          c.fail(
            vertex.identity,
            'incoming',
            'native-state-transition-scope',
            'A selected Vertex has a Transition outside the selected StateMachine.',
          );
      if (vertex.metaclass === 'FinalState')
        this.check(vertex.identity, 'FinalState-no_outgoing_transitions', outgoing.length === 0);
      const kind = vertex.pseudostateKind;
      if (kind === 'initial') this.check(vertex.identity, 'Pseudostate-initial_vertex', outgoing.length <= 1);
      if (kind === 'shallowHistory' || kind === 'deepHistory')
        this.check(vertex.identity, 'Pseudostate-history_vertices', outgoing.length <= 1);
      if (kind === 'choice' || kind === 'junction')
        this.check(
          vertex.identity,
          'Pseudostate-' + kind + '_vertex',
          incoming.length >= 1 && outgoing.length >= 1,
        );
      if (kind === 'fork')
        this.check(vertex.identity, 'Pseudostate-fork_vertex', incoming.length === 1 && outgoing.length >= 2);
      if (kind === 'join')
        this.check(vertex.identity, 'Pseudostate-join_vertex', outgoing.length === 1 && incoming.length >= 2);
    }
    for (const edge of this.transitions.values()) {
      const source = this.vertices.get(key(edge.source)),
        target = this.vertices.get(key(edge.target));
      this.check(edge.identity, 'Transition-transition_vertices', !!source && !!target);
      const guard = c.refs(edge.identity, 'guard'),
        triggers = c.refs(edge.identity, 'trigger');
      if (edge.kind === 'internal')
        this.check(
          edge.identity,
          'Transition-state_is_internal',
          source!.metaclass === 'State' && key(edge.source) === key(edge.target),
        );
      if (edge.kind === 'local')
        this.check(
          edge.identity,
          'Transition-state_is_local',
          source!.metaclass === 'State' && source!.regions.length > 0,
        );
      if (source!.pseudostateKind === 'initial')
        this.check(
          edge.source,
          'Pseudostate-outgoing_from_initial',
          guard.length === 0 && triggers.length === 0,
        );
      if (source!.metaclass === 'Pseudostate' && source!.pseudostateKind !== 'initial')
        this.check(edge.identity, 'Transition-outgoing_pseudostates', triggers.length === 0);
      if (source!.metaclass === 'Pseudostate' && c.refs(edge.region, 'stateMachine').length)
        this.check(edge.identity, 'Transition-initial_transition', triggers.length === 0);
      if (source!.pseudostateKind === 'fork') {
        this.check(edge.identity, 'Transition-fork_segment_state', target!.metaclass !== 'Pseudostate');
        this.check(
          edge.identity,
          'Transition-fork_segment_guards',
          guard.length === 0 && triggers.length === 0,
        );
      }
      if (target!.pseudostateKind === 'join') {
        this.check(edge.identity, 'Transition-join_segment_state', source!.metaclass === 'State');
        this.check(
          edge.identity,
          'Transition-join_segment_guards',
          guard.length === 0 && triggers.length === 0,
        );
      }
    }
  }
  check(id: UmlModelIdentity, rule: string, value: boolean) {
    this.c.spend();
    if (!value) this.c.fail(id, '', rule, 'The selected native ' + rule + ' facet is false.');
    this.decisions.push({
      element: id,
      rule,
      sourcePath: this.c.catalog.definition(rule).sourcePath,
      value: true,
    });
  }
}
