import type { GraphInput } from '../model.js';
import { nativeControlNodeRule, nativeControlNodeRules } from './control-node-rules.js';
import { nativeActivityRule, type ActivityRuleGraph } from './activity-rules.js';
import { nativePinFlagRule } from './pin-rules.js';
import type { UmlBindingProjection } from './workspace.js';
import type { UmlModelIdentity } from './ownership.js';
import type { SemanticDiagnostic, UmlModelElement } from './resources.js';
import type { UmlMetamodelCatalog } from './catalog.js';

const key = (id: UmlModelIdentity) => JSON.stringify([id.resource, id.ref]);
export interface NativeActivityViewAccess {
  readonly activity: UmlModelIdentity;
  readonly catalog: UmlMetamodelCatalog;
  node(id: UmlModelIdentity): UmlModelElement;
  refs(id: UmlModelIdentity, field: string): readonly UmlModelIdentity[];
  owner(id: UmlModelIdentity): UmlModelIdentity | undefined;
  name(id: UmlModelIdentity): string;
  presentationId(id: string): string;
  spend(amount?: number): void;
  fail(
    id: UmlModelIdentity | undefined,
    field: string,
    code: string,
    message: string,
    category?: SemanticDiagnostic['category'],
  ): never;
}
export interface NativeActivityPartitionBinding {
  readonly presentationId: string;
  readonly occurrenceId?: string;
  readonly partition?: UmlModelIdentity;
  readonly nativeMembers: readonly UmlModelIdentity[];
  readonly nativeEdges: readonly UmlModelIdentity[];
  readonly presentationOnly: boolean;
}
export interface NativeActivityLaneBinding {
  readonly presentationId: string;
  readonly partition?: UmlModelIdentity;
  readonly viaActionOwner: boolean;
  readonly memberships: readonly UmlModelIdentity[];
}

/**
 * UML 2.5.1 §§15.6.4.1 and 15.7.7 relate a partition to nodes and edges
 * while the Activity owns them. View parents choose one visible membership.
 */
export class NativeActivityPartitionViews {
  readonly partitions = new Map<
    string,
    {
      identity: UmlModelIdentity;
      members: readonly UmlModelIdentity[];
      edges: readonly UmlModelIdentity[];
    }
  >();
  constructor(
    readonly access: NativeActivityViewAccess,
    members: readonly UmlModelIdentity[],
    edges: readonly UmlModelIdentity[],
  ) {
    const a = access,
      nodes = new Set(members.map(key)),
      flows = new Set(edges.map(key));
    for (const id of a.refs(a.activity, 'group')) {
      if (a.node(id).metaclass !== 'ActivityPartition')
        a.fail(
          id,
          '',
          'native-activity-group-unsupported',
          'Only one-level ActivityPartition groups are supported.',
          'unsupported-capability',
        );
      if (key(a.owner(id) ?? { resource: '', ref: '' }) !== key(a.activity))
        a.fail(
          id,
          'owner',
          'native-activity-partition-owner',
          'A projected ActivityPartition must belong to the selected Activity.',
        );
      if (a.refs(id, 'subpartition').length || a.refs(id, 'superPartition').length)
        a.fail(
          id,
          'subpartition',
          'native-activity-partition-nested',
          'Nested partitions are outside the one-level subset.',
          'unsupported-capability',
        );
      const contained = a.refs(id, 'node'),
        containedEdges = a.refs(id, 'edge');
      for (const member of contained)
        if (!nodes.has(key(member)))
          a.fail(
            id,
            'node',
            'native-activity-partition-member',
            'A partition member must be a node/Pin in the selected Activity.',
          );
      for (const edge of containedEdges)
        if (!flows.has(key(edge)))
          a.fail(
            id,
            'edge',
            'native-activity-partition-member',
            'A partition edge must be a flow in the selected Activity.',
          );
      this.partitions.set(key(id), { identity: id, members: contained, edges: containedEdges });
    }
  }
  project(
    occurrences: readonly UmlBindingProjection[],
    members: ReadonlyMap<string, { owner: UmlModelIdentity }>,
  ) {
    const a = this.access,
      partitionOccurrences = occurrences.filter((o) => this.partitions.has(key(o.element))),
      all = new Map(occurrences.map((o) => [o.id, o])),
      bindings: NativeActivityPartitionBinding[] = [],
      lanes = new Map<string, NativeActivityLaneBinding>(),
      nodes: GraphInput['nodes'] = [],
      swimlanes: string[] = [];
    for (const occurrence of partitionOccurrences) {
      a.spend();
      if (occurrence.parent !== undefined)
        a.fail(
          occurrence.element,
          'parent',
          'native-activity-partition-nested',
          'A lane occurrence must be a visual root.',
          'unsupported-capability',
        );
      const p = this.partitions.get(key(occurrence.element))!,
        id = a.presentationId(occurrence.id);
      nodes.push({ id, kind: 'swimlane', label: a.name(p.identity) });
      swimlanes.push(id);
      bindings.push({
        presentationId: id,
        occurrenceId: occurrence.id,
        partition: p.identity,
        nativeMembers: p.members,
        nativeEdges: p.edges,
        presentationOnly: false,
      });
    }
    const memberships = (id: UmlModelIdentity) =>
      [...this.partitions.values()]
        .filter((p) => {
          a.spend();
          return p.members.some((m) => {
            a.spend();
            return key(m) === key(id);
          });
        })
        .map((p) => p.identity);
    for (const occurrence of occurrences.filter((o) => members.has(key(o.element)))) {
      if (!partitionOccurrences.length && occurrence.parent === undefined) continue;
      let native = memberships(occurrence.element),
        viaActionOwner = false;
      const owner = members.get(key(occurrence.element))!.owner;
      if (!native.length && a.node(owner).metaclass === 'OpaqueAction') {
        native = memberships(owner);
        viaActionOwner = native.length > 0;
      }
      let lane: UmlBindingProjection | undefined;
      if (occurrence.parent !== undefined) {
        lane = all.get(occurrence.parent);
        if (!lane || !native.some((p) => key(p) === key(lane!.element)))
          a.fail(
            occurrence.element,
            'parent',
            'native-activity-partition-selection',
            'The view parent must select an actual native partition membership.',
          );
      } else if (viaActionOwner) {
        const owners = occurrences.filter((o) => {
          a.spend();
          return key(o.element) === key(owner);
        });
        if (owners.length === 1 && owners[0]!.parent !== undefined) {
          const candidate = all.get(owners[0]!.parent!);
          if (candidate && native.some((p) => key(p) === key(candidate.element))) lane = candidate;
        }
      }
      if (!lane && native.length === 1) {
        const candidates = partitionOccurrences.filter((o) => {
          a.spend();
          return key(o.element) === key(native[0]!);
        });
        if (candidates.length !== 1)
          a.fail(
            occurrence.element,
            'parent',
            'native-activity-partition-occurrence',
            'One visible occurrence of the native partition is required;select its occurrence explicitly for duplicates.',
          );
        lane = candidates[0];
      } else if (!lane && native.length > 1)
        a.fail(
          occurrence.element,
          'parent',
          'native-activity-partition-selection-required',
          'Multiple native memberships require an explicit view parent;no import or record order chooses a lane.',
          'inconclusive',
        );
      if (lane)
        lanes.set(occurrence.id, {
          presentationId: a.presentationId(lane.id),
          partition: lane.element,
          viaActionOwner,
          memberships: native,
        });
      else if (partitionOccurrences.length) {
        const id = 'activity_unpartitioned';
        if (!swimlanes.includes(id)) {
          nodes.push({ id, kind: 'swimlane', label: 'Unpartitioned' });
          swimlanes.push(id);
          bindings.push({
            presentationId: id,
            nativeMembers: [],
            nativeEdges: [],
            presentationOnly: true,
          });
        }
        lanes.set(occurrence.id, {
          presentationId: id,
          viaActionOwner: false,
          memberships: [],
        });
      }
    }
    return { nodes, swimlanes, bindings, lanes };
  }
  edgeMemberships(id: UmlModelIdentity): readonly UmlModelIdentity[] {
    return [...this.partitions.values()]
      .filter((p) => {
        this.access.spend();
        return p.edges.some((e) => {
          this.access.spend();
          return key(e) === key(id);
        });
      })
      .map((p) => p.identity);
  }
}

export interface NativeActivityTopologyDecision {
  readonly element: UmlModelIdentity;
  readonly rule: string;
  readonly sourcePath: string;
  readonly value: true;
}
/** Apply the selected UML 2.5.1 §§15.3 and 15.7 topology rules before drawing. */
export function nativeActivityViewTopology(
  a: NativeActivityViewAccess,
  nativeNodes: readonly UmlModelIdentity[],
  members: readonly UmlModelIdentity[],
  graph: ActivityRuleGraph,
) {
  const decisions: NativeActivityTopologyDecision[] = [],
    sourceLimitations: SemanticDiagnostic[] = [];
  const checked = (id: UmlModelIdentity, rule: string, value: boolean) => {
    a.spend();
    if (!value) a.fail(id, 'topology', rule, 'The selected native ' + rule + ' topology facet is false.');
    decisions.push({
      element: id,
      rule,
      sourcePath: a.catalog.definition(rule).sourcePath,
      value: true,
    });
  };
  for (const name of ['maximum_one_parameter_node', 'maximum_two_parameter_nodes'])
    checked(a.activity, 'Activity-' + name, nativeActivityRule(key(a.activity), 'Activity', name, graph));
  for (const id of nativeNodes) {
    const kind = a.node(id).metaclass;
    for (const [owner, rules] of Object.entries(nativeControlNodeRules))
      if (a.catalog.isSubtypeOf(kind, owner))
        for (const rule of rules)
          checked(id, owner + '-' + rule, nativeControlNodeRule(key(id), owner, rule, graph));
    if (kind === 'DecisionNode') {
      const incoming = a.refs(id, 'incoming'),
        outgoing = a.refs(id, 'outgoing'),
        input = a.refs(id, 'decisionInputFlow');
      if (
        input.length > 1 ||
        (input.length &&
          (!incoming.some((e) => key(e) === key(input[0]!)) || a.node(input[0]!).metaclass !== 'ObjectFlow'))
      )
        a.fail(
          id,
          'decisionInputFlow',
          'native-activity-decision-input-flow',
          'The optional decisionInputFlow must be an actual incoming ObjectFlow.',
        );
      const primary = incoming.filter((e) => !input.some((i) => key(i) === key(e)));
      if (primary.length !== 1 || !outgoing.length)
        a.fail(
          id,
          'incoming',
          'native-activity-decision-structure',
          'A finite DecisionNode requires one primary incoming flow and at least one outgoing flow.',
        );
      const main = a.node(primary[0]!).metaclass;
      if (
        !outgoing.every((e) => {
          a.spend();
          return a.node(e).metaclass === main;
        })
      )
        a.fail(
          id,
          'outgoing',
          'native-activity-decision-flow-kind',
          'Primary incoming and outgoing DecisionNode flows must share their native flow kind.',
        );
      // The UML 2.5.1 §15.3.3.6 prose allows an absent input flow. Report the
      // disagreement with the published DecisionNode formal constraint.
      if (!input.length)
        sourceLimitations.push({
          severity: 'error',
          category: 'inconclusive',
          code: 'decision-node-published-source-conflict',
          path: '/activity/decisionInputFlow',
          resourceUri: id.resource,
          elementId: id.ref,
          message:
            'The unchanged published DecisionNode-decision_input_flow_incoming predicate is false for the optional absent role;this is the retained C08 source limitation.',
          hint: 'Keep the strict native validation result inconclusive. This well-bound static view does not claim semantic conformance or execute decisionInput.',
        });
    }
  }
  for (const id of members) {
    const kind = a.node(id).metaclass;
    if (!['InputPin', 'OutputPin'].includes(kind)) continue;
    for (const rule of ['control_pins', 'not_unique'] as const)
      checked(
        id,
        'Pin-' + rule,
        nativePinFlagRule(rule, (field) => graph.scalar(key(id), field)),
      );
    const forbidden = a.refs(id, kind === 'InputPin' ? 'outgoing' : 'incoming');
    checked(
      id,
      kind +
        '-' +
        (kind === 'InputPin' ? 'outgoing_edges_structured_only' : 'incoming_edges_structured_only'),
      forbidden.length === 0,
    );
  }
  return { decisions, sourceLimitations };
}
