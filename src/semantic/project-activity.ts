import { nativeViewProfileCaptions } from './native-view-profile-captions.js';
import type { NativeProfileDisplay, NativeProfileCaptionBinding } from './profile-captions.js';
import {
  GraphSchema,
  type GraphDiagram,
  type GraphInput,
  type DiagramNode,
  type DiagramEdge,
} from '../model.js';
import { immutableData } from './immutable.js';
import { getUmlMetamodelCatalog } from './catalog.js';
import { nativeActivityRule, type ActivityRuleGraph } from './activity-rules.js';
import { nativeDefault } from './defaults.js';
import {
  NativeActivityPartitionViews,
  nativeActivityViewTopology,
  type NativeActivityPartitionBinding,
  type NativeActivityLaneBinding,
  type NativeActivityTopologyDecision,
} from './activity-view-facets.js';
import { NativeValueSpecificationIndex, type NativeValueQueryName } from './value-specifications.js';
import {
  SemanticDataError,
  SemanticReferenceIndex,
  semanticReferenceSchema,
  semanticResourceUriSchema,
  type SemanticDiagnostic,
} from './resources.js';
import { z } from 'zod';
import { SemanticWorkspaceBindings, type UmlModelWorkspace } from './workspace.js';
import type { UmlModelIdentity } from './ownership.js';
import type { NativePresentationBinding, NativeRelationshipBinding } from './project-class.js';

export interface NativeActivityViewOptions {
  readonly profileDisplay?: NativeProfileDisplay;
  readonly activity: UmlModelIdentity;
  readonly direction?: GraphDiagram['direction'];
  readonly theme?: GraphDiagram['theme'];
  readonly seed?: number;
  readonly maxActivitySteps?: number;
  readonly maxReferenceFacts?: number;
}
export interface NativeActivityNodeBinding extends NativePresentationBinding {
  readonly metaclass: string;
  readonly activity: UmlModelIdentity;
  readonly owner: UmlModelIdentity;
  readonly type?: UmlModelIdentity;
  readonly parameter?: UmlModelIdentity;
  readonly body?: readonly string[];
  readonly languages?: readonly string[];
  readonly lane?: NativeActivityLaneBinding;
}
export interface NativeActivityFlowBinding extends NativeRelationshipBinding {
  readonly guard?: UmlModelIdentity;
  readonly guardCaption?: string;
  readonly partitions: readonly UmlModelIdentity[];
}
export interface NativeActivityViewProjection {
  readonly profileApplications?: readonly NativeProfileCaptionBinding[];
  readonly workspace: UmlModelWorkspace;
  readonly viewId: string;
  readonly activity: UmlModelIdentity;
  readonly diagram: GraphDiagram;
  readonly nodes: readonly NativeActivityNodeBinding[];
  readonly relationships: readonly NativeActivityFlowBinding[];
  readonly partitions: readonly NativeActivityPartitionBinding[];
  readonly topology: readonly NativeActivityTopologyDecision[];
  readonly sourceLimitations: readonly SemanticDiagnostic[];
  readonly capabilities: {
    readonly staticActivityProjection: true;
    readonly pinGlyph: 'object-node';
    readonly partitions: true;
    readonly selectedControlTopology: true;
    readonly workLimits: {
      readonly maxActivitySteps: number;
      readonly defaultMaxActivitySteps: 100000;
      readonly sharedProjectionWork: true;
    };
    readonly completeControlNodeValidation: false;
    readonly fullActivityValidation: false;
    readonly fullModelValidation: false;
    readonly tokenExecution: false;
  };
}
const key = (id: UmlModelIdentity) => JSON.stringify([id.resource, id.ref]);
const presentationId = (id: string) =>
  'activity_' +
  Array.from({ length: id.length }, (_, i) => id.charCodeAt(i).toString(16).padStart(4, '0')).join('');
const kinds: Readonly<Record<string, DiagramNode['kind']>> = {
  OpaqueAction: 'action',
  InitialNode: 'initial',
  ActivityFinalNode: 'final',
  FlowFinalNode: 'flow-final',
  DecisionNode: 'decision',
  MergeNode: 'merge',
  ForkNode: 'fork',
  JoinNode: 'join',
  CentralBufferNode: 'object-node',
  ActivityParameterNode: 'object-node',
  InputPin: 'object-node',
  OutputPin: 'object-node',
};

export interface NativeActivityViewSelection {
  readonly view: string;
  readonly activity: UmlModelIdentity;
}
export type NativeActivityViewSetOptions = Omit<NativeActivityViewOptions, 'activity'>;
export interface NativeActivityViewSetProjection {
  readonly workspace: UmlModelWorkspace;
  readonly views: readonly NativeActivityViewProjection[];
  readonly work: { readonly maxActivitySteps: number; readonly usedActivitySteps: number };
  readonly fullModelValidation: false;
}
export const activityIdentitySchema = z.strictObject({
  resource: semanticResourceUriSchema,
  ref: z.string().min(1),
});
export function parseNativeActivityIdentity(input: unknown): UmlModelIdentity {
  const p = activityIdentitySchema.safeParse(input);
  if (!p.success)
    throw new SemanticDataError(
      p.error.issues.map((d) => ({
        severity: 'error',
        category: 'malformed-transport',
        code: 'native-activity-options',
        path: '/options/activity/' + d.path.join('/'),
        message: d.message,
        hint: 'Use an explicit qualified Activity identity with resource and ref fields.',
      })),
    );
  return immutableData(p.data);
}
const selectionSchema = z
  .array(z.strictObject({ view: z.string().min(1).max(8000), activity: activityIdentitySchema }))
  .min(1)
  .max(64);
export function parseNativeActivitySelections(input: unknown): readonly NativeActivityViewSelection[] {
  const result = selectionSchema.safeParse(input);
  if (!result.success)
    throw new SemanticDataError(
      result.error.issues.map((d) => ({
        severity: 'error',
        category: 'malformed-transport',
        code: 'native-activity-selection-shape',
        path: '/options/selections/' + d.path.join('/'),
        message: d.message,
        hint: 'Supply1to64unique view IDs,each with an explicit qualified Activity identity.',
      })),
    );
  const seen = new Set<string>();
  for (const row of result.data) {
    if (seen.has(row.view))
      throw new SemanticDataError([
        {
          severity: 'error',
          category: 'invalid-model',
          code: 'native-activity-selection-duplicate',
          path: '/options/selections',
          message: 'A view is selected more than once.',
          hint: 'Select each view once;do not infer an Activity from names or record order.',
        },
      ]);
    seen.add(row.view);
  }
  return immutableData(result.data);
}
const activityLimit = (value: number | undefined) => {
  const max = value ?? 100000;
  if (!Number.isSafeInteger(max) || max < 1)
    throw new SemanticDataError([
      {
        severity: 'error',
        category: 'malformed-transport',
        code: 'native-activity-options',
        path: '/options/maxActivitySteps',
        message: 'maxActivitySteps must be a positive safe integer.',
        hint: 'Use the finite100000default or an explicit positive safe-integer shared request limit.',
      },
    ]);
  return max;
};
export function projectBoundNativeActivityView(
  bound: SemanticWorkspaceBindings,
  viewId: string,
  options: NativeActivityViewOptions,
  work: { used: number; limit: number },
): NativeActivityViewProjection {
  return projectActivityView(bound.document, viewId, options, { bound, work });
}

/** Internal trusted bindings let atomic publication share one native snapshot. */
export function projectBoundNativeActivityViews(
  bound: SemanticWorkspaceBindings,
  selections: readonly NativeActivityViewSelection[],
  options: NativeActivityViewSetOptions = {},
): NativeActivityViewSetProjection {
  const rows = parseNativeActivitySelections(selections),
    max = activityLimit(options.maxActivitySteps),
    work = { used: 0, limit: max };
  const views = rows.map((row) =>
    projectBoundNativeActivityView(bound, row.view, { ...options, activity: row.activity }, work),
  );
  return immutableData({
    workspace: bound.document,
    views,
    work: { maxActivitySteps: max, usedActivitySteps: work.used },
    fullModelValidation: false,
  });
}
/** All selected views spend one counter and reuse one bound native workspace. */
export function projectNativeActivityViews(
  workspace: UmlModelWorkspace,
  selections: readonly NativeActivityViewSelection[],
  options: NativeActivityViewSetOptions = {},
): NativeActivityViewSetProjection {
  parseNativeActivitySelections(selections);
  const max = activityLimit(options.maxActivitySteps);
  return projectBoundNativeActivityViews(
    new SemanticWorkspaceBindings(workspace, {
      maxReferenceFacts: options.maxReferenceFacts,
      maxClassifierSteps: max,
    }),
    selections,
    options,
  );
}
export function getNativeActivityViewCapabilities() {
  return immutableData({
    version: 1,
    nativeVersion: '2.5.1',
    viewKind: 'activity',
    nodeKinds: Object.keys(kinds),
    flowKinds: ['ControlFlow', 'ObjectFlow'],
    oneLevelPartitions: true,
    pinGlyph: 'object-node',
    atomicWorkspaceSdk: 'NativeActivityWorkspaceRepository',
    projectSdk: 'projectNativeActivityView',
    projectViewsSdk: 'projectNativeActivityViews',
    artifactSdk: 'prepareNativeActivityViewArtifacts',
    cli: 'semantic-render --activity QUALIFIED_JSON',
    capabilityCli: 'semantic-capabilities --activity-views',
    mcp: 'inkstick_semantic_render.activity',
    limits: {
      defaultMaxActivitySteps: 100000,
      maximumViewSelections: 64,
      sharedAcrossSelectedViews: true,
    },
    sourceLimitedDecisionValidation: true,
    tokenExecution: false,
    fullActivityValidation: false,
    fullModelValidation: false,
    fullUmlConformance: false,
    reference: 'docs/native-activity-views.txt',
  } as const);
}

/**
 * Project qualified UML 2.5.1 Activity records and explicit view occurrences.
 * Each visible flow keeps its native source and target (OMG UML 2.5.1 §15.7.2).
 */
export function projectNativeActivityView(
  workspace: UmlModelWorkspace,
  viewId: string,
  options: NativeActivityViewOptions,
): NativeActivityViewProjection {
  return projectActivityView(workspace, viewId, options);
}
function projectActivityView(
  workspace: UmlModelWorkspace,
  viewId: string,
  options: NativeActivityViewOptions,
  trusted?: { bound: SemanticWorkspaceBindings; work: { used: number; limit: number } },
): NativeActivityViewProjection {
  const fail = (
    id: UmlModelIdentity | undefined,
    field: string,
    code: string,
    message: string,
    category: SemanticDiagnostic['category'] = 'invalid-model',
  ): never => {
    throw new SemanticDataError([
      {
        severity: 'error',
        category,
        code,
        path: '/activity' + (field ? '/' + field : ''),
        ...(id ? { resourceUri: id.resource, elementId: id.ref } : {}),
        message,
        hint:
          category === 'inconclusive'
            ? 'Increase maxActivitySteps or supply the missing explicit literal/native facts;no partial projection was returned.'
            : 'Select one native251 Activity and its supported nodes/flows with actual ownership,Type,Parameter and endpoint identities;passive bodies are never evaluated.',
      },
    ]);
  };
  if (!options || !semanticReferenceSchema.safeParse(options.activity).success || !options.activity.resource)
    fail(
      undefined,
      'options/activity',
      'native-activity-options',
      'Supply an explicit qualified Activity identity.',
      'malformed-transport',
    );
  const max = options.maxActivitySteps ?? 100000;
  if (!Number.isSafeInteger(max) || max < 1)
    fail(
      options.activity,
      'options/maxActivitySteps',
      'native-activity-options',
      'maxActivitySteps must be a positive safe integer.',
      'malformed-transport',
    );
  const work = trusted?.work ?? { used: 0, limit: max };
  const spend = (amount = 1) => {
    work.used += amount;
    if (work.used > work.limit)
      fail(
        options.activity,
        'options/maxActivitySteps',
        'native-activity-view-budget',
        'The shared static Activity projection budget was exhausted.',
        'inconclusive',
      );
  };
  if (workspace.model.umlVersion !== '2.5.1')
    fail(
      options.activity,
      'umlVersion',
      'native-activity-view-version',
      'Native Activity projection requires explicit UML2.5.1.',
      'unsupported-capability',
    );
  const bound =
      trusted?.bound ??
      new SemanticWorkspaceBindings(workspace, {
        maxReferenceFacts: options.maxReferenceFacts,
        maxClassifierSteps: max,
      }),
    document = bound.document.model,
    references = new SemanticReferenceIndex(document),
    relations = bound.relations(),
    ownership = bound.ownership(),
    catalog = getUmlMetamodelCatalog(document.umlVersion);
  const node = (id: UmlModelIdentity) => {
    spend();
    const r = references.resolve(id);
    if (!r.ok) throw new SemanticDataError([r.diagnostic]);
    return r.element;
  };
  const refs = (id: UmlModelIdentity, field: string) => {
    spend();
    const result = relations.referenceSet(id, field);
    spend(result.length);
    return result;
  };
  const one = (id: UmlModelIdentity, field: string, required = false) => {
    const result = refs(id, field);
    if (result.length > 1 || (required && result.length !== 1))
      fail(
        id,
        field,
        'native-activity-reference-cardinality',
        'Expected ' + (required ? 'one' : 'at most one') + ' native ' + field + ' reference.',
      );
    return result[0];
  };
  const text = (value: string, identity = options.activity, field = 'caption') => {
    spend(value.length + 1);
    if (value.length > 8000)
      fail(
        identity,
        field,
        'native-activity-caption-limit',
        'A passive caption exceeds8000characters.',
        'inconclusive',
      );
    return value;
  };
  const name = (id: UmlModelIdentity) => {
    const n = node(id);
    return text(String(n.properties.name?.[0] ?? id.ref), id, 'name');
  };
  if (node(options.activity).metaclass !== 'Activity')
    fail(
      options.activity,
      '',
      'native-activity-root-kind',
      'The selected root must be an exact native Activity.',
    );
  if (refs(options.activity, 'structuredNode').length)
    fail(
      options.activity,
      'group',
      'native-activity-view-unsupported',
      'Structured nodes remain outside the static Activity subset.',
      'unsupported-capability',
    );
  const profiles = nativeViewProfileCaptions(document, options, spend, max);
  const nativeNodes = refs(options.activity, 'node'),
    nativeEdges = refs(options.activity, 'edge'),
    members = new Map<
      string,
      {
        owner: UmlModelIdentity;
        type?: UmlModelIdentity;
        parameter?: UmlModelIdentity;
        body?: readonly string[];
        languages?: readonly string[];
      }
    >();
  for (const id of nativeNodes) {
    const n = node(id);
    if (!kinds[n.metaclass] || ['InputPin', 'OutputPin'].includes(n.metaclass))
      fail(
        id,
        '',
        'native-activity-view-unsupported',
        'This Activity node kind/ownership is outside the static foundation.',
        'unsupported-capability',
      );
    if (key(ownership.ownerOf(id) ?? { resource: '', ref: '' }) !== key(options.activity))
      fail(
        id,
        'owner',
        'native-activity-node-owner',
        'Each direct Activity node must be owned by the selected Activity.',
      );
    if (n.metaclass === 'DecisionNode' && refs(id, 'decisionInput').length)
      fail(
        id,
        'decisionInput',
        'native-activity-view-unsupported',
        'DecisionInput behavior admission is excluded;preserve it for inspection.',
        'unsupported-capability',
      );
    members.set(key(id), { owner: options.activity });
    if (n.metaclass === 'OpaqueAction') {
      const body = (n.properties.body ?? []) as readonly string[],
        languages = (n.properties.language ?? []) as readonly string[];
      body.forEach((value) => text(value, id, 'body'));
      languages.forEach((value) => text(value, id, 'language'));
      members.set(key(id), { owner: options.activity, body, languages });
      for (const [field, expected] of [
        ['input', 'InputPin'],
        ['output', 'OutputPin'],
      ] as const)
        for (const pin of refs(id, field)) {
          if (
            node(pin).metaclass !== expected ||
            key(ownership.ownerOf(pin) ?? { resource: '', ref: '' }) !== key(id)
          )
            fail(
              pin,
              'owner',
              'native-activity-pin-owner',
              'A Pin must have its actual OpaqueAction input/output owner and kind.',
            );
          members.set(key(pin), { owner: id });
        }
    }
  }
  for (const [identity, info] of members) {
    const [resource, ref] = JSON.parse(identity) as [string, string],
      id = { resource, ref },
      n = node(id),
      type = catalog.isSubtypeOf(n.metaclass, 'ObjectNode') ? one(id, 'type') : undefined;
    if (type && !catalog.isSubtypeOf(node(type).metaclass, 'Type'))
      fail(id, 'type', 'native-activity-node-type', 'An ObjectNode Type must be an actual native Type.');
    if (type) info.type = type;
    if (n.metaclass === 'ActivityParameterNode') {
      const parameter = one(id, 'parameter', true)!;
      if (
        node(parameter).metaclass !== 'Parameter' ||
        key(ownership.ownerOf(parameter) ?? { resource: '', ref: '' }) !== key(options.activity)
      )
        fail(
          id,
          'parameter',
          'native-activity-parameter-owner',
          'The Parameter must belong to the selected Activity.',
        );
      const parameterType = one(parameter, 'type');
      if ((type ? key(type) : undefined) !== (parameterType ? key(parameterType) : undefined))
        fail(
          id,
          'type',
          'native-activity-parameter-type',
          'The ActivityParameterNode and Parameter require the same actual Type identity.',
        );
      info.parameter = parameter;
    }
  }
  for (const id of nativeEdges) {
    if (!['ControlFlow', 'ObjectFlow'].includes(node(id).metaclass))
      fail(
        id,
        '',
        'native-activity-view-unsupported',
        'Only native ControlFlow and ObjectFlow are projected.',
        'unsupported-capability',
      );
    for (const field of ['source', 'target'])
      if (!members.has(key(one(id, field, true)!)))
        fail(
          id,
          field,
          'native-activity-endpoint-owner',
          'A native endpoint must belong to the selected Activity or one of its OpaqueAction Pins.',
        );
  }
  const decode = (id: string): UmlModelIdentity => {
    const [resource, ref] = JSON.parse(id) as [string, string];
    return { resource, ref };
  };
  const graph: ActivityRuleGraph = {
    spend: () => spend(),
    is: (id, type) => catalog.isSubtypeOf(node(decode(id)).metaclass, type),
    refs: (id, field) => refs(decode(id), field).map(key),
    scalar: (id, field) => {
      const n = node(decode(id));
      return n.properties[field]?.[0] ?? nativeDefault(catalog.property(n.metaclass, field), catalog);
    },
    issue: (code, id) =>
      new SemanticDataError([
        {
          severity: 'error',
          category: 'invalid-model',
          code,
          path: '/activity',
          resourceUri: decode(id).resource,
          elementId: decode(id).ref,
          message: 'The selected native Activity facet requires complete explicit facts.',
          hint: 'Repair the actual native reference;layout and labels supply no ownership or Type.',
        },
      ]),
  };
  for (const id of nativeEdges)
    if (
      node(id).metaclass === 'ControlFlow' &&
      !nativeActivityRule(key(id), 'ControlFlow', 'object_nodes', graph)
    )
      fail(
        id,
        'source',
        'ControlFlow-object_nodes',
        'A ControlFlow cannot use non-control ObjectNode endpoints.',
      );
  const access = {
      activity: options.activity,
      catalog,
      node,
      refs,
      owner: (id: UmlModelIdentity) => ownership.ownerOf(id),
      name,
      presentationId,
      spend,
      fail,
    },
    memberIdentities = [...members.keys()].map(decode),
    partitionViews = new NativeActivityPartitionViews(access, memberIdentities, nativeEdges),
    topology = nativeActivityViewTopology(access, nativeNodes, memberIdentities, graph);
  for (const id of nativeEdges) {
    if (node(id).metaclass !== 'ObjectFlow') continue;
    const source = one(id, 'source', true)!,
      target = one(id, 'target', true)!,
      sourceType = members.get(key(source))?.type,
      targetType = members.get(key(target))?.type;
    if (
      sourceType &&
      targetType &&
      !bound.classifiers().conformsTo(sourceType, targetType, undefined, () => spend())
    )
      fail(
        id,
        'target',
        'native-activity-object-flow-type',
        'The typed ObjectFlow source does not conform to its actual target Type.',
      );
  }
  const view = bound.view(viewId);
  if (view.kind !== 'activity')
    fail(
      options.activity,
      'view',
      'native-activity-view-kind',
      'Select an explicit activity view.',
      'unsupported-capability',
    );
  const occurrences = bound.projectBindings(viewId).filter((o) => !o.effectiveHidden),
    nodeOccurrences = occurrences.filter((o) => members.has(key(o.element))),
    edgeIds = new Set(nativeEdges.map(key));
  for (const o of occurrences) {
    spend();
    if (
      !members.has(key(o.element)) &&
      !edgeIds.has(key(o.element)) &&
      !partitionViews.partitions.has(key(o.element))
    )
      fail(
        o.element,
        'occurrences',
        'native-activity-occurrence-scope',
        'Visible occurrences must denote nodes/Pins/flows/partitions in the selected Activity.',
      );
    if (o.parent !== undefined && edgeIds.has(key(o.element)))
      fail(
        o.element,
        'parent',
        'native-activity-view-unsupported',
        'Flow occurrences use their native partition bindings;visual node parents select lanes.',
        'unsupported-capability',
      );
  }
  const bindings: NativeActivityNodeBinding[] = [],
    flowBindings: NativeActivityFlowBinding[] = [];
  const laneProjection = partitionViews.project(occurrences, members);
  const nodes: GraphInput['nodes'] = [
    ...laneProjection.nodes,
    ...nodeOccurrences.map((o) => {
      spend();
      const info = members.get(key(o.element))!,
        n = node(o.element),
        typeCaption = info.type ? ' : ' + name(info.type) : '',
        parameterCaption = info.parameter ? name(info.parameter) : name(o.element);
      bindings.push({
        presentationId: presentationId(o.id),
        occurrenceId: o.id,
        element: o.element,
        metaclass: n.metaclass,
        activity: options.activity,
        ...info,
        ...(laneProjection.lanes.has(o.id) ? { lane: laneProjection.lanes.get(o.id)! } : {}),
      });
      return {
        id: presentationId(o.id),
        kind: kinds[n.metaclass]!,
        ...(laneProjection.lanes.has(o.id) ? { parent: laneProjection.lanes.get(o.id)!.presentationId } : {}),
        label: text(
          parameterCaption + typeCaption + (info.body?.length ? '\n' + info.body.join('\n') : ''),
          o.element,
        ),
        ports: [],
        ...(n.metaclass === 'DecisionNode' || n.metaclass === 'MergeNode' ? { compactLabel: true } : {}),
      };
    }),
  ];
  let values: NativeValueSpecificationIndex | undefined;
  const guardCaption = (id: UmlModelIdentity) => {
    const n = node(id);
    if (n.metaclass === 'OpaqueExpression')
      return text(((n.properties.body ?? []) as readonly string[]).join('\n'), id, 'body');
    const query = (
      {
        LiteralBoolean: 'booleanValue',
        LiteralInteger: 'integerValue',
        LiteralReal: 'realValue',
        LiteralString: 'stringValue',
        LiteralUnlimitedNatural: 'unlimitedValue',
      } as Record<string, NativeValueQueryName>
    )[n.metaclass];
    if (!query)
      fail(
        id,
        '',
        'native-activity-guard-unsupported',
        'Only passive literal/OpaqueExpression guard captions are supported.',
        'unsupported-capability',
      );
    values ??= new NativeValueSpecificationIndex(document, {
      maxSteps: max,
      consumeWork: () => spend(),
    });
    // UML 2.5.1 §§8.2 and 15.2.4 use passive ValueSpecifications for guard
    // captions. Query literal denotations through the shared native index.
    const value = values.query(id, query!).value;
    if (value.kind === 'null')
      fail(
        id,
        'value',
        'native-activity-guard-unavailable',
        'The literal query has no denotation to caption.',
        'inconclusive',
      );
    return text(String('value' in value ? value.value : '*'), id, 'value');
  };
  const edges: DiagramEdge[] = occurrences
    .filter((o) => edgeIds.has(key(o.element)))
    .map((o) => {
      spend();
      const source = one(o.element, 'source', true)!,
        target = one(o.element, 'target', true)!;
      const candidates = (id: UmlModelIdentity) =>
          nodeOccurrences.filter((n) => {
            spend();
            return key(n.element) === key(id);
          }),
        from = candidates(source),
        to = candidates(target);
      if (from.length !== 1 || to.length !== 1)
        fail(
          o.element,
          'occurrences',
          'native-activity-endpoint-occurrence',
          'Each visible flow needs one visible occurrence of each actual endpoint.',
        );
      const guard = one(o.element, 'guard'),
        caption = guard ? guardCaption(guard) : undefined,
        label = text(
          [o.nativeName, ...(caption === undefined ? [] : ['[' + caption + ']'])]
            .filter((x) => x !== undefined)
            .join('\n'),
          o.element,
          'label',
        );
      flowBindings.push({
        presentationId: presentationId(o.id),
        occurrenceId: o.id,
        element: o.element,
        sources: [source],
        targets: [target],
        sourceOccurrenceId: from[0]!.id,
        targetOccurrenceId: to[0]!.id,
        partitions: partitionViews.edgeMemberships(o.element),
        ...(guard ? { guard, guardCaption: caption } : {}),
      });
      return {
        id: presentationId(o.id),
        from: presentationId(from[0]!.id),
        to: presentationId(to[0]!.id),
        kind: o.metaclass === 'ControlFlow' ? 'control-flow' : 'object-flow',
        ...(label ? { label } : {}),
      };
    });
  const parsed = GraphSchema.safeParse({
    type: 'activity',
    umlVersion: document.umlVersion,
    textFormat: 'plain',
    title: profiles
      ? text(
          profiles.label(
            options.activity,
            'activity-title:' + viewId,
            viewId,
            view.title === undefined ? name(options.activity) : view.title,
            'view-title',
          ),
          options.activity,
          'view/title',
        )
      : view.title === undefined
        ? name(options.activity)
        : text(view.title, options.activity, 'view/title'),
    nodes,
    edges,
    ...(laneProjection.swimlanes.length ? { swimlanes: laneProjection.swimlanes } : {}),
    ...(!nodes.length ? { emptyView: true } : {}),
    ...(options.direction ? { direction: options.direction } : {}),
    ...(options.theme ? { theme: options.theme } : {}),
    ...(options.seed === undefined ? {} : { seed: options.seed }),
  });
  if (!parsed.success)
    fail(
      options.activity,
      'presentation',
      'native-activity-presentation-shape',
      parsed.error.issues.map((i) => i.message).join('; '),
      'malformed-transport',
    );
  return immutableData({
    workspace: bound.document,
    viewId,
    activity: options.activity,
    diagram: parsed.data!,
    nodes: bindings,
    relationships: flowBindings,
    partitions: laneProjection.bindings,
    topology: topology.decisions,
    sourceLimitations: topology.sourceLimitations,
    ...(profiles ? { profileApplications: profiles.bindings } : {}),
    capabilities: {
      staticActivityProjection: true,
      pinGlyph: 'object-node',
      partitions: true,
      selectedControlTopology: true,
      workLimits: {
        maxActivitySteps: max,
        defaultMaxActivitySteps: 100000,
        sharedProjectionWork: true,
      },
      completeControlNodeValidation: false,
      fullActivityValidation: false,
      fullModelValidation: false,
      tokenExecution: false,
    },
  });
}
