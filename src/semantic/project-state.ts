import type { NativeProfileCaptionBinding } from './profile-captions.js';
import { nativeViewProfileCaptions } from './native-view-profile-captions.js';
import { GraphSchema, type DiagramNode, type GraphDiagram, type GraphInput } from '../model.js';
import { immutableData } from './immutable.js';
import type { UmlModelWorkspace, UmlBindingProjection } from './workspace.js';
import type { UmlModelIdentity } from './ownership.js';
import {
  NativeStateViewContext,
  stateIdentityKey as key,
  statePresentationId as presentationId,
  type NativeStateViewOptions,
} from './state-view-context.js';
import {
  NativeStateViewTree,
  nativeStatePseudostateGlyphs,
  type NativeStateFacetDecision,
  type NativeStateTransitionInfo,
} from './state-view-facets.js';
import {
  NativeStateCaptions,
  type NativeStateBehaviorCaption,
  type NativeStateTransitionCaption,
} from './state-view-captions.js';
export type { NativeStateViewOptions } from './state-view-context.js';

export interface NativeStateNodeBinding {
  readonly presentationId: string;
  readonly occurrenceId: string;
  readonly element: UmlModelIdentity;
  readonly metaclass: string;
  readonly owner?: UmlModelIdentity;
  readonly region?: UmlModelIdentity;
  readonly pseudostateKind?: string;
  readonly regions: readonly UmlModelIdentity[];
  readonly isComposite?: boolean;
  readonly isOrthogonal?: boolean;
  readonly deferredTriggers: readonly UmlModelIdentity[];
}
export interface NativeStateTransitionBinding extends NativeStateTransitionInfo {
  readonly occurrenceId: string;
  readonly presentationId: string;
  readonly sourceOccurrenceId: string;
  readonly targetOccurrenceId: string;
  readonly presentation: 'edge' | 'state-body';
  readonly row?: number;
  readonly memberKey?: string;
  readonly keywordIsProfileApplication: false;
  readonly captions: NativeStateTransitionCaption;
}
export interface NativeStateBehaviorBinding extends NativeStateBehaviorCaption {
  readonly presentationId: string;
  readonly occurrenceId: string;
  readonly row: number;
  readonly memberKey: string;
}
export interface NativeStateViewProjection {
  readonly profileApplications?: readonly NativeProfileCaptionBinding[];
  readonly workspace: UmlModelWorkspace;
  readonly viewId: string;
  readonly stateMachine: UmlModelIdentity;
  readonly diagram: GraphDiagram;
  readonly nodes: readonly NativeStateNodeBinding[];
  readonly transitions: readonly NativeStateTransitionBinding[];
  readonly behaviors: readonly NativeStateBehaviorBinding[];
  readonly facets: readonly NativeStateFacetDecision[];
  readonly capabilities: {
    readonly staticStateMachineProjection: true;
    readonly orthogonalRegions: true;
    readonly internalTransitionRows: true;
    readonly submachineExpansion: false;
    readonly protocolExecution: false;
    readonly deferredEventScheduling: false;
    readonly pssmExecution: false;
    readonly fullStateMachineValidation: false;
    readonly fullModelValidation: false;
    readonly workLimits: {
      readonly maxStateSteps: number;
      readonly defaultMaxStateSteps: 100000;
      readonly sharedProjectionWork: true;
    };
  };
}

/** Project the StateMachine vertices and directed Transitions of UML 2.5.1 §§14.2.4 and 14.5. */
export function projectNativeStateView(
  workspace: UmlModelWorkspace,
  viewId: string,
  options: NativeStateViewOptions,
): NativeStateViewProjection {
  return projectStateView(workspace, viewId, options);
}
/** Trusted bindings and one counter are supplied by atomic selected-view publication. */
export function projectBoundNativeStateView(
  bound: import('./workspace.js').SemanticWorkspaceBindings,
  viewId: string,
  options: NativeStateViewOptions,
  work: import('./state-view-context.js').NativeStateViewWork,
): NativeStateViewProjection {
  return projectStateView(bound.document, viewId, options, { bound, work });
}
function projectStateView(
  workspace: UmlModelWorkspace,
  viewId: string,
  options: NativeStateViewOptions,
  trusted?: {
    bound: import('./workspace.js').SemanticWorkspaceBindings;
    work: import('./state-view-context.js').NativeStateViewWork;
  },
): NativeStateViewProjection {
  const c = new NativeStateViewContext(workspace, options, trusted),
    tree = new NativeStateViewTree(c),
    captions = new NativeStateCaptions(c),
    view = c.bound.view(viewId);
  if (view.kind !== 'state')
    c.fail(
      options.stateMachine,
      'view',
      'native-state-view-kind',
      'Select an explicit kind:state workspace view.',
      'unsupported-capability',
    );
  const occurrences = c.bound.projectBindings(viewId).filter((o) => !o.effectiveHidden),
    byOccurrence = new Map(occurrences.map((o) => [o.id, o])),
    rootKey = key(options.stateMachine),
    rootOccurrences = occurrences.filter((o) => key(o.element) === rootKey);
  if (rootOccurrences.length !== 1)
    c.fail(
      options.stateMachine,
      'occurrences',
      'native-state-root-occurrence',
      'One visible occurrence of the selected StateMachine frame is required.',
    );
  const root = rootOccurrences[0]!;
  const profiles = nativeViewProfileCaptions(
    c.bound.document.model,
    options,
    (amount) => c.spend(amount),
    c.maxSteps,
  );
  const profileLabel = (
    identity: UmlModelIdentity,
    presentation: string,
    occurrence: string,
    value: string,
    memberKey?: string,
  ) => profiles?.label(identity, presentation, occurrence, value, memberKey) ?? value;
  if (root.parent !== undefined)
    c.fail(
      options.stateMachine,
      'parent',
      'native-state-root-parent',
      'The selected StateMachine frame is a visual root.',
    );
  const nativeOwner = (id: UmlModelIdentity) =>
    tree.regions.get(key(id))?.owner ??
    tree.vertices.get(key(id))?.region ??
    tree.transitions.get(key(id))?.region;
  const parentOccurrence = (o: UmlBindingProjection) => {
    const owner = nativeOwner(o.element);
    if (!owner) return undefined;
    if (o.parent !== undefined) {
      const p = byOccurrence.get(o.parent);
      if (!p || key(p.element) !== key(owner))
        c.fail(
          o.element,
          'parent',
          'native-state-parent-selection',
          'The visual parent must select an occurrence of the actual native Region/State owner.',
        );
      return p!;
    }
    const candidates = occurrences.filter((p) => {
      c.spend();
      return key(p.element) === key(owner);
    });
    if (candidates.length !== 1)
      c.fail(
        o.element,
        'parent',
        'native-state-parent-occurrence',
        'Select one visible occurrence of the actual native owner;missing/ambiguous owners cannot be guessed.',
      );
    return candidates[0];
  };
  for (const o of occurrences) {
    c.spend();
    if (
      key(o.element) !== rootKey &&
      !tree.regions.has(key(o.element)) &&
      !tree.vertices.has(key(o.element)) &&
      !tree.transitions.has(key(o.element))
    )
      c.fail(
        o.element,
        'occurrences',
        'native-state-occurrence-scope',
        'Visible occurrences must belong to the selected StateMachine subset.',
      );
  }
  const nodeOccurrences = occurrences.filter((o) => !tree.transitions.has(key(o.element))),
    nodeBindings: NativeStateNodeBinding[] = [],
    behaviorBindings: NativeStateBehaviorBinding[] = [],
    transitionBindings: NativeStateTransitionBinding[] = [],
    nodes: GraphInput['nodes'] = nodeOccurrences.map((o) => {
      const vertex = tree.vertices.get(key(o.element)),
        region = tree.regions.get(key(o.element)),
        isMachine = key(o.element) === rootKey,
        parent = isMachine ? undefined : parentOccurrence(o),
        n = c.node(o.element),
        nativeRegions = isMachine ? tree.machineRegions : (vertex?.regions ?? []),
        body: string[] = [],
        kind: DiagramNode['kind'] = isMachine
          ? 'group'
          : region
            ? 'region'
            : vertex!.metaclass === 'State'
              ? 'state'
              : vertex!.metaclass === 'FinalState'
                ? 'final'
                : nativeStatePseudostateGlyphs[vertex!.pseudostateKind!];
      if (vertex?.metaclass === 'State')
        for (const role of ['entry', 'exit', 'doActivity'] as const) {
          const behavior = captions.behavior(o.element, role);
          if (behavior) {
            const row = body.length;
            body.push(c.text(o.element, role, role + ' / ' + behavior.caption));
            behaviorBindings.push({
              ...behavior,
              presentationId: presentationId(o.id),
              occurrenceId: o.id,
              row,
              memberKey: 'behavior:' + role,
            });
          }
        }
      nodeBindings.push({
        presentationId: presentationId(o.id),
        occurrenceId: o.id,
        element: o.element,
        metaclass: n.metaclass,
        ...(isMachine ? { owner: c.owner(o.element) } : { owner: nativeOwner(o.element) }),
        ...(vertex ? { region: vertex.region, pseudostateKind: vertex.pseudostateKind } : {}),
        regions: nativeRegions,
        ...(vertex && vertex.metaclass !== 'Pseudostate'
          ? { isComposite: nativeRegions.length > 0, isOrthogonal: nativeRegions.length > 1 }
          : {}),
        deferredTriggers: vertex?.deferredTriggers ?? [],
      });
      return {
        id: presentationId(o.id),
        kind,
        label: profiles
          ? c.text(
              o.element,
              'profile-caption',
              profileLabel(o.element, presentationId(o.id), o.id, c.name(o.element)),
            )
          : c.name(o.element),
        body,
        ...(parent ? { parent: presentationId(parent.id) } : {}),
        ...(isMachine ? { descriptionShape: 'frame' as const, container: true as const } : {}),
        ...(vertex?.pseudostateKind === 'choice' || vertex?.pseudostateKind === 'junction'
          ? { compactLabel: true }
          : {}),
      };
    });
  for (const node of nodes) {
    const children = nodes.filter((n) => {
      c.spend();
      return n.parent === node.id;
    });
    if (children.length >= 2 && children.every((n) => n.kind === 'region'))
      node.regionLayout = options.regionLayout ?? 'stacked';
  }
  // Internal Transitions use the State's body rows per UML 2.5.1
  // §14.2.4.4. The binding keeps both native endpoints.
  const edges: GraphInput['edges'] = [];
  for (const occurrence of occurrences.filter((o) => tree.transitions.has(key(o.element)))) {
    parentOccurrence(occurrence);
    const edge = tree.transitions.get(key(occurrence.element))!,
      candidates = (id: UmlModelIdentity) =>
        nodeOccurrences.filter((o) => {
          c.spend();
          return key(o.element) === key(id);
        }),
      source = candidates(edge.source),
      target = candidates(edge.target);
    if (source.length !== 1 || target.length !== 1)
      c.fail(
        edge.identity,
        'source',
        'native-state-endpoint-occurrence',
        'Each displayed Transition needs one unique visible occurrence of its actual source and target.',
      );
    const caption = captions.transition(edge.identity),
      common = {
        ...edge,
        occurrenceId: occurrence.id,
        sourceOccurrenceId: source[0]!.id,
        targetOccurrenceId: target[0]!.id,
        keywordIsProfileApplication: false as const,
        captions: caption,
      };
    if (edge.kind === 'internal') {
      const node = nodes.find((n) => n.id === presentationId(source[0]!.id))!,
        body = node.body ?? [],
        row = body.length;
      node.body = [
        ...body,
        c.text(
          edge.identity,
          'caption',
          profileLabel(
            edge.identity,
            node.id,
            occurrence.id,
            'internal: ' + (caption.text || edge.identity.ref),
            'internal:' + presentationId(occurrence.id),
          ),
        ),
      ];
      transitionBindings.push({
        ...common,
        presentation: 'state-body',
        presentationId: node.id,
        row,
        memberKey: 'internal:' + presentationId(occurrence.id),
      });
    } else {
      const id = presentationId(occurrence.id),
        label = c.text(
          edge.identity,
          'name',
          profileLabel(
            edge.identity,
            id,
            occurrence.id,
            [edge.kind === 'local' ? '«local»' : undefined, caption.name]
              .filter((v) => v !== undefined && v !== '')
              .join(' '),
          ),
        );
      edges.push({
        id,
        kind: 'transition',
        from: presentationId(source[0]!.id),
        to: presentationId(target[0]!.id),
        ...(label ? { label } : {}),
        ...(caption.triggers.length ? { trigger: caption.triggers.map((t) => t.caption).join(', ') } : {}),
        ...(caption.guard ? { guard: caption.guard.caption } : {}),
        ...(caption.effect ? { effect: caption.effect.caption } : {}),
      });
      transitionBindings.push({ ...common, presentation: 'edge', presentationId: id });
    }
  }
  const parsed = GraphSchema.safeParse({
    type: 'state',
    umlVersion: c.bound.document.model.umlVersion,
    textFormat: 'plain',
    title:
      view.title === undefined
        ? c.name(options.stateMachine)
        : c.text(options.stateMachine, 'title', view.title),
    nodes,
    edges,
    ...(options.direction ? { direction: options.direction } : {}),
    ...(options.theme ? { theme: options.theme } : {}),
    ...(options.seed === undefined ? {} : { seed: options.seed }),
  });
  if (!parsed.success)
    c.fail(
      options.stateMachine,
      'presentation',
      'native-state-presentation-shape',
      parsed.error.issues.map((d) => d.message).join('; '),
      'malformed-transport',
    );
  return immutableData({
    workspace: c.bound.document,
    viewId,
    stateMachine: options.stateMachine,
    diagram: parsed.data!,
    nodes: nodeBindings,
    transitions: transitionBindings,
    behaviors: behaviorBindings,
    facets: tree.decisions,
    ...(profiles ? { profileApplications: profiles.bindings } : {}),
    capabilities: {
      staticStateMachineProjection: true,
      orthogonalRegions: true,
      internalTransitionRows: true,
      submachineExpansion: false,
      protocolExecution: false,
      deferredEventScheduling: false,
      pssmExecution: false,
      fullStateMachineValidation: false,
      fullModelValidation: false,
      workLimits: {
        maxStateSteps: c.maxSteps,
        defaultMaxStateSteps: 100000,
        sharedProjectionWork: true,
      },
    },
  });
}
