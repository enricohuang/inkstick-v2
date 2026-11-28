import type { FumlActivityActivationGroup, FumlActivityToken } from './fuml-activity-types.js';
import { fumlRoutingSources } from './fuml-routing-sources.js';
import { fumlInvocationSources } from './fuml-invocation-sources.js';
import { fumlActivitySources } from './fuml-activity-sources.js';
import { z } from 'zod';
import {
  NativeFumlLocusEvaluator,
  type FumlActivityExecutionValue,
  type FumlLocusSnapshot,
} from './fuml-locus.js';
import { NativeFumlExecutionParameters, type FumlParameterValue } from './fuml-parameters.js';
import type { FumlValue, FumlRuntimeIdentity } from './fuml-values.js';
import { fumlActivationSources } from './fuml-activation-sources.js';
import { getUmlMetamodelCatalog } from '../semantic/catalog.js';
import { NativeActivityIndex } from '../semantic/activities.js';
import { nativeDefault } from '../semantic/defaults.js';
import { immutableData } from '../semantic/immutable.js';
import { assertPassiveQueryData } from '../semantic/passive-query-data.js';
import {
  SemanticReferenceIndex,
  SemanticDataError,
  semanticReferenceSchema,
  type UmlModelDocument,
  type UmlModelReference,
  type UmlModelElement,
  type SemanticDiagnostic,
} from '../semantic/resources.js';
import type { NativeReferenceRelations } from '../semantic/relations.js';
import type { UmlModelIdentity } from '../semantic/ownership.js';
export { fumlActivationSources } from './fuml-activation-sources.js';
export type FumlExecutionContext = UmlModelReference | FumlRuntimeIdentity | null;
export interface FumlBehaviorExecution extends Omit<FumlActivityExecution, 'format' | 'status'> {
  readonly format: 'inkstick.fuml-behavior-execution';
  readonly status: 'executed-selected-behavior';
  readonly behavior: UmlModelIdentity;
  readonly context: FumlRuntimeIdentity;
  readonly activityStateBeforeDestroy: FumlActivityExecutionValue;
  readonly destroyedExecution: {
    readonly identity: FumlRuntimeIdentity;
    readonly types: readonly never[];
    readonly locus: null;
  };
}
export interface FumlActivityInput {
  readonly parameter: UmlModelReference;
  readonly values: readonly UmlModelReference[];
}
export interface FumlExecutionTraceEvent {
  readonly ordinal: number;
  readonly method: string;
  readonly sourceMethod: string;
  readonly sourcePath: string;
  readonly sourceBodySha256: readonly string[];
  readonly sourceArtifact?: 'FUML-1.4-PDF';
  readonly classifierChoice?: unknown;
}
export interface FumlActivityExecution {
  readonly format: 'inkstick.fuml-activity-execution';
  readonly version: 1;
  readonly profile: 'fuml-1.4';
  readonly status: 'executed-selected-activity';
  readonly execution: FumlRuntimeIdentity;
  readonly outputs: readonly FumlParameterValue[];
  readonly locus: FumlLocusSnapshot;
  readonly trace: readonly FumlExecutionTraceEvent[];
  readonly choices: {
    readonly nodeOrder: readonly UmlModelIdentity[];
    readonly edgeOrder: readonly UmlModelIdentity[];
    readonly edgeTakePolicy: 'pdf-1.4-noarg' | null;
    readonly scheduler: 'deterministic-permitted-interleaving';
  };
  readonly sourceIssues: readonly string[];
  readonly modelAdmission: 'unverified';
  readonly fullActivityExecution: false;
  readonly fullInvocationAdmission: false;
  readonly fullExecutor: false;
  readonly fullFumlConformance: false;
  readonly fullModelValidation: false;
}
type Environment = ConstructorParameters<typeof NativeFumlLocusEvaluator>[1] & {
  readonly edgeTakePolicy?: 'pdf-1.4-noarg' | 'xmi-1.4-noarg';
  readonly scheduling?: {
    readonly nodeOrder?: readonly UmlModelReference[];
    readonly edgeOrder?: readonly UmlModelReference[];
  };
};
interface Node {
  identity: UmlModelIdentity;
  element: UmlModelElement;
  path: string;
}
interface Token {
  id: string;
  kind: 'ObjectToken' | 'ControlToken' | 'ForkedToken';
  value: FumlValue | null;
  holder: Activation | null;
  base?: Token;
  remainingOffersCount?: number;
  baseTokenIsWithdrawn?: boolean;
}
interface Activation {
  node: Node;
  parameter?: UmlModelIdentity;
  running: boolean;
  offeredTokenCount: number;
  held: Token[];
  incoming: Edge[];
  outgoing: Edge[];
}
interface Offer {
  tokens: Token[];
}
interface Edge {
  node: Node;
  source: Activation;
  target: Activation;
  offers: Offer[];
}
const key = (id: UmlModelIdentity) => JSON.stringify([id.resource, id.ref]),
  bindingSchema = z.strictObject({
    parameter: semanticReferenceSchema,
    values: z.array(semanticReferenceSchema).max(64),
  }),
  scheduleSchema = z.strictObject({
    nodeOrder: z.array(semanticReferenceSchema).max(1024).optional(),
    edgeOrder: z.array(semanticReferenceSchema).max(1024).optional(),
  });
const problem = (
  code: string,
  message: string,
  category: SemanticDiagnostic['category'] = 'inconclusive',
  node?: Node,
) =>
  new SemanticDataError([
    {
      severity: 'error',
      category,
      code,
      message,
      path: node?.path ?? '/fumlActivity',
      ...(node ? { resourceUri: node.identity.resource, elementId: node.identity.ref } : {}),
      hint: 'Use an explicit native Activity InstanceValue,complete input bindings and finite limits. Flows require the explicitly PDF-bound noarg policy;other node semantics and whole invocation/profile admission remain required.',
    },
  ]);
const executionSources = {
  ...fumlActivitySources.methods,
  ...fumlActivationSources.methods,
  ...fumlInvocationSources.methods,
  ...fumlRoutingSources.methods,
};

/** Execute the selected fUML 1.4 §8.9.2 Activity and activation methods. */
export class NativeFumlActivityExecutor {
  readonly document: UmlModelDocument;
  readonly relations: NativeReferenceRelations;
  readonly maxSteps: number;
  readonly maxTraceEvents: number;
  readonly maxOutputCharacters: number;
  readonly capabilities = immutableData({
    profile: 'fuml-1.4',
    nativeVersion: '2.5.1',
    controlRoutingNodes: ['InitialNode', 'MergeNode', 'ForkNode', 'FlowFinalNode', 'ActivityFinalNode'],
    controlTokens: true,
    forkedTokens: true,
    fullControlNodeExecution: false,
    activityBehaviorInvocation: true,
    executionDestruction: true,
    persistentLocus: true,
    parameterNodeActivities: true,
    objectTokenTransfer: true,
    withdrawnOfferPruning: true,
    explicitScheduling: true,
    atomicCalls: true,
    sourceConflict: 'FUML14-EDGE-NOARG-MAXCOUNT',
    fullActivityExecution: false,
    fullInvocationAdmission: false,
    fullExecutor: false,
    fullFumlConformance: false,
    fullModelValidation: false,
    opaqueCodeExecution: false,
  } as const);
  #locus: NativeFumlLocusEvaluator;
  #environment: Environment;
  #references: SemanticReferenceIndex;
  #catalog = getUmlMetamodelCatalog('2.5.1');
  #nodes = new Map<string, Node>();
  constructor(input: UmlModelDocument | NativeReferenceRelations, options: Environment) {
    assertPassiveQueryData(options, 'fUML Activity environment', (kind, message) =>
      problem(
        kind === 'budget' ? 'fuml-transport-budget-exhausted' : 'non-passive-fuml-activity',
        message,
        kind === 'budget' ? 'inconclusive' : 'malformed-transport',
      ),
    );
    if (!options || typeof options !== 'object' || Array.isArray(options))
      throw problem(
        'invalid-fuml-activity-environment',
        'Supply a passive Activity execution environment.',
        'malformed-transport',
      );
    const { edgeTakePolicy, scheduling, ...base } = options;
    if (edgeTakePolicy !== undefined && !['pdf-1.4-noarg', 'xmi-1.4-noarg'].includes(edgeTakePolicy))
      throw problem(
        'invalid-fuml-edge-take-policy',
        'Select the pinned PDF or XMI noarg artifact explicitly.',
        'malformed-transport',
      );
    const schedule = scheduleSchema.safeParse(scheduling ?? {});
    if (!schedule.success)
      throw problem(
        'invalid-fuml-activity-scheduling',
        'Supply optional complete native node/edge permutations.',
        'malformed-transport',
      );
    const locus = new NativeFumlLocusEvaluator(input, base);
    this.#locus = locus;
    this.document = locus.document;
    this.relations = locus.relations;
    this.maxSteps = locus.maxSteps;
    this.maxTraceEvents = base.maxTraceEvents ?? 1024;
    this.maxOutputCharacters = locus.maxOutputCharacters;
    this.#environment = immutableData(
      structuredClone({
        ...base,
        ...(edgeTakePolicy ? { edgeTakePolicy } : {}),
        ...(scheduling ? { scheduling: schedule.data } : {}),
      }),
    );
    this.#references = new SemanticReferenceIndex(this.document);
    for (const [ri, r] of this.document.resources.entries())
      for (const [ei, element] of r.elements.entries()) {
        const identity = { resource: r.uri, ref: element.id };
        this.#nodes.set(key(identity), { identity, element, path: '/resources/' + ri + '/elements/' + ei });
      }
    Object.freeze(this);
  }
  #node(ref: UmlModelReference, from?: string): Node {
    const result = this.#references.resolve(
      ref,
      from ?? (this.document.resources.length === 1 ? this.document.resources[0]!.uri : undefined),
    );
    if (!result.ok) throw new SemanticDataError([result.diagnostic]);
    return this.#nodes.get(key(result.target))!;
  }
  snapshot(): FumlLocusSnapshot {
    return this.#locus.snapshot();
  }
  activate(
    executionReference: UmlModelReference,
    inputs: readonly FumlActivityInput[] = [],
    from?: string,
  ): FumlActivityExecution {
    return this.#run(executionReference, inputs, from, false) as FumlActivityExecution;
  }
  executeBehavior(
    behavior: UmlModelReference,
    inputs: readonly FumlActivityInput[] = [],
    context: FumlExecutionContext = null,
    from?: string,
  ): FumlBehaviorExecution {
    return this.#run(behavior, inputs, from, true, context) as FumlBehaviorExecution;
  }
  #run(
    executionReference: UmlModelReference,
    inputs: readonly FumlActivityInput[],
    from: string | undefined,
    invocation: boolean,
    context: FumlExecutionContext = null,
  ): FumlActivityExecution | FumlBehaviorExecution {
    assertPassiveQueryData(
      { executionReference, inputs, context },
      'fUML Activity request',
      (kind, message) =>
        problem(
          kind === 'budget' ? 'fuml-transport-budget-exhausted' : 'non-passive-fuml-activity',
          message,
          kind === 'budget' ? 'inconclusive' : 'malformed-transport',
        ),
    );
    const parsed = z.array(bindingSchema).max(64).safeParse(inputs);
    if (!parsed.success)
      throw problem(
        'invalid-fuml-activity-inputs',
        'Supply at most64 Parameter bindings with passive ValueSpecification references.',
        'malformed-transport',
      );
    let steps = 0,
      tokenCounter = 0;
    const trace: FumlExecutionTraceEvent[] = [],
      tokens: Token[] = [],
      sourceIssues: string[] = [];
    const spend = (id?: UmlModelIdentity) => {
      if (++steps > this.maxSteps)
        throw problem(
          'fuml-work-budget-exhausted',
          'Factory/value/native/parameter/token execution exceeded its shared ' +
            this.maxSteps +
            '-step limit.',
          'inconclusive',
          id ? this.#nodes.get(key(id)) : undefined,
        );
    };
    const append = (event: Omit<FumlExecutionTraceEvent, 'ordinal'>) => {
      if (trace.length >= this.maxTraceEvents)
        throw problem(
          'fuml-trace-budget-exhausted',
          'The complete execution exceeded its shared trace-event limit.',
        );
      trace.push({ ...event, ordinal: trace.length });
    };
    const call = (
      method:
        | keyof typeof fumlActivationSources.methods
        | keyof typeof fumlActivitySources.methods
        | keyof typeof fumlInvocationSources.methods
        | keyof typeof fumlRoutingSources.methods,
    ) => {
      spend();
      const s = executionSources[method];
      append({
        method,
        sourceMethod: s.sourceId,
        sourcePath: s.sourcePath,
        sourceBodySha256: s.bodySha256,
        ...(method === 'ActivityEdgeInstance.takeOfferedTokens'
          ? { sourceArtifact: 'FUML-1.4-PDF' as const }
          : {}),
      });
    };
    const root = this.#node(executionReference, from);
    spend(root.identity);
    const { edgeTakePolicy, scheduling, ...base } = this.#environment,
      locus = invocation
        ? this.#locus.fork(spend)
        : new NativeFumlLocusEvaluator(this.relations, base, spend);
    let execution: FumlActivityExecutionValue;
    let preparedInputs: readonly FumlValue[][] | undefined;
    if (invocation) {
      if (!this.#catalog.isSubtypeOf(root.element.metaclass, 'Behavior'))
        throw problem(
          'fuml-factory-not-behavior',
          'Invocation requires a native Behavior.',
          'invalid-model',
          root,
        );
      if (!this.#catalog.isSubtypeOf(root.element.metaclass, 'Activity'))
        throw problem(
          'fuml-factory-behavior-unavailable',
          'This Behavior requires its own factory visitor or registered primitive prototype.',
          'unsupported-capability',
          root,
        );
      const contextSchema = z.union([
          semanticReferenceSchema,
          z.strictObject({ locus: z.string().min(1), identifier: z.string().min(1) }),
          z.null(),
        ]),
        ctx = contextSchema.safeParse(context);
      if (!ctx.success)
        throw problem(
          'invalid-fuml-runtime-context',
          'Supply a context ValueSpecification,runtime Object identity or null.',
          'malformed-transport',
          root,
        );
      let runtimeContext: FumlRuntimeIdentity | null = null;
      if (ctx.data !== null) {
        if ('ref' in ctx.data) {
          const evaluated = locus.evaluate(ctx.data, from);
          for (const e of evaluated.evaluations[0]!.trace) append(e);
          const v = evaluated.evaluations[0]!.value;
          if (v !== null && v.kind !== 'Reference')
            throw problem(
              'fuml-execution-context-not-reference',
              'A non-null context must evaluate to an Object Reference.',
              'invalid-model',
              root,
            );
          runtimeContext = v?.kind === 'Reference' ? v.referent : null;
        } else runtimeContext = ctx.data;
      }
      preparedInputs = parsed.data.map((binding) => {
        const evaluated = locus.evaluateMany(binding.values, from);
        for (const v of evaluated.evaluations) for (const e of v.trace) append(e);
        return evaluated.evaluations.flatMap((e) => (e.value === null ? [] : [e.value]));
      });
      call('Executor.execute');
      const created = locus.createExecution(root.identity, runtimeContext);
      for (const e of created.trace) append(e);
      execution = created.execution;
    } else {
      if (root.element.metaclass !== 'InstanceValue')
        throw problem(
          'fuml-activity-instance-value-required',
          'Supply an InstanceValue that creates an ActivityExecution.',
          'invalid-model',
          root,
        );
      const created = locus.evaluate(root.identity);
      for (const e of created.evaluations[0]!.trace) append(e);
      const reference = created.evaluations[0]!.value;
      if (!reference || reference.kind !== 'Reference')
        throw problem(
          'fuml-activity-execution-required',
          'This InstanceValue did not create an ActivityExecution.',
          'unsupported-capability',
          root,
        );
      const object = created.locus.extensionalValues.find(
        (o) =>
          o.identity.locus === reference.referent.locus &&
          o.identity.identifier === reference.referent.identifier,
      );
      if (object?.kind !== 'ActivityExecution')
        throw problem(
          'fuml-activity-execution-required',
          'This InstanceValue created a different object kind.',
          'unsupported-capability',
          root,
        );
      execution = object;
    }
    const activity = this.#node(execution.types[0]!);
    spend(activity.identity);
    const members = this.relations.referenceSet(activity.identity, 'node').map((id) => this.#node(id)),
      edgeMembers = this.relations.referenceSet(activity.identity, 'edge').map((id) => this.#node(id));
    const ordered = (
      members: Node[],
      configured: readonly UmlModelReference[] | undefined,
      label: string,
    ) => {
      for (const n of members) spend(n.identity);
      const byId = new Map(members.map((n) => [key(n.identity), n]));
      if (!configured) return [...members].sort((a, b) => (key(a.identity) < key(b.identity) ? -1 : 1));
      const order = configured.map((ref) => this.#node(ref, from));
      if (
        order.length !== members.length ||
        new Set(order.map((n) => key(n.identity))).size !== members.length ||
        order.some((n) => !byId.has(key(n.identity)))
      )
        throw problem(
          'fuml-activity-schedule-not-permutation',
          'The ' + label + ' schedule must be a complete permutation of this Activity set.',
          'malformed-transport',
          activity,
        );
      return order;
    };
    const nodes = ordered(members, scheduling?.nodeOrder, 'node'),
      edges_ = ordered(edgeMembers, scheduling?.edgeOrder, 'edge');
    const isObjectNode = (a: Activation) => a.node.element.metaclass === 'ActivityParameterNode',
      supportedNodes = new Set([
        'ActivityParameterNode',
        'InitialNode',
        'MergeNode',
        'ForkNode',
        'FlowFinalNode',
        'ActivityFinalNode',
      ]);
    for (const n of nodes) {
      spend(n.identity);
      if (!supportedNodes.has(n.element.metaclass))
        throw problem(
          'fuml-activity-node-unavailable',
          n.element.metaclass + ' activation requires its own node/action semantics.',
          'unsupported-capability',
          n,
        );
      if (n.element.metaclass === 'ActivityParameterNode')
        for (const field of ['selection', 'upperBound', 'inState'])
          if (this.relations.referenceSet(n.identity, field).length)
            throw problem(
              'fuml-activity-node-feature-unavailable',
              'Explicit ' + field + ' execution is not implemented by this parameter-node service.',
              'unsupported-capability',
              n,
            );
    }
    for (const n of edges_) {
      spend(n.identity);
      if (!['ObjectFlow', 'ControlFlow'].includes(n.element.metaclass))
        throw problem(
          'fuml-activity-edge-unavailable',
          n.element.metaclass + ' requires its own edge semantics.',
          'unsupported-capability',
          n,
        );
      for (const field of n.element.metaclass === 'ObjectFlow'
        ? ['guard', 'weight', 'selection', 'transformation']
        : ['guard', 'weight'])
        if (this.relations.referenceSet(n.identity, field).length)
          throw problem(
            'fuml-activity-edge-feature-unavailable',
            'Explicit ' + field + ' execution is not implemented by this parameter-node service.',
            'unsupported-capability',
            n,
          );
    }
    const staticReport = new NativeActivityIndex(
      this.relations,
      {
        maxSteps: this.maxSteps,
        controlNodeChecks: nodes.some((n) => n.element.metaclass !== 'ActivityParameterNode'),
      },
      spend,
    ).inspect();
    const budgets = staticReport.diagnostics.filter((d) => d.code.endsWith('budget-exhausted'));
    if (budgets.length) throw new SemanticDataError(budgets);
    const invalid = staticReport.diagnostics.filter(
      (d) => d.category === 'invalid-model' || d.category === 'unresolved-resource',
    );
    if (invalid.length) throw new SemanticDataError(invalid);
    // fUML 1.4 §8.9.2.1 operation 5 drains offers in the PDF. Its XMI
    // counterpart refers to an undeclared maxCount. Carry the selected
    // PDF interpretation and the source discrepancy in the result.
    if (edges_.length) {
      sourceIssues.push('FUML14-EDGE-NOARG-MAXCOUNT');
      if (edgeTakePolicy !== 'pdf-1.4-noarg')
        throw problem(
          'fuml-edge-noarg-source-conflict',
          edgeTakePolicy === 'xmi-1.4-noarg'
            ? 'The pinned XMI noarg body reads undeclared maxCount;no value is invented.'
            : 'Select edgeTakePolicy:pdf-1.4-noarg explicitly;both normative artifacts disagree.',
          'inconclusive',
          activity,
        );
    }
    const parameters = new NativeFumlExecutionParameters(
      this.relations,
      {
        profile: 'fuml-1.4',
        maxSteps: this.maxSteps,
        maxTraceEvents: this.maxTraceEvents,
        maxOutputCharacters: this.maxOutputCharacters,
      },
      { consumeWork: () => spend(), onTrace: append, preserveFrozenValueIdentity: true },
    );
    const owned = this.relations.referenceSet(activity.identity, 'ownedParameter'),
      required = owned.filter((id) => {
        const n = this.#node(id);
        spend(id);
        const direction =
          n.element.properties.direction?.[0] ??
          nativeDefault(this.#catalog.property(n.element.metaclass, 'direction'), this.#catalog);
        return direction === 'in' || direction === 'inout';
      }),
      seen = new Set<string>();
    for (const [bindingIndex, binding] of parsed.data.entries()) {
      const p = this.#node(binding.parameter, from);
      spend(p.identity);
      if (seen.has(key(p.identity)))
        throw problem(
          'fuml-duplicate-activity-input',
          'An input Parameter is bound more than once.',
          'invalid-model',
          p,
        );
      seen.add(key(p.identity));
      if (!required.some((id) => key(id) === key(p.identity)))
        throw problem(
          'fuml-activity-input-not-input',
          'A binding must name an owned in/inout Parameter.',
          'invalid-model',
          p,
        );
      let values: FumlValue[];
      if (preparedInputs) values = [...preparedInputs[bindingIndex]!];
      else {
        const evaluated = locus.evaluateMany(binding.values, from);
        for (const v of evaluated.evaluations) for (const e of v.trace) append(e);
        values = evaluated.evaluations.flatMap((e) => (e.value === null ? [] : [e.value]));
      }
      parameters.setParameterValue(p.identity, values);
    }
    if (required.some((id) => !seen.has(key(id))))
      throw problem(
        'fuml-activity-input-missing',
        'Every owned input/inout Parameter requires one explicit binding.',
        'invalid-model',
        activity,
      );
    const activations: Activation[] = [],
      edges: Edge[] = [];
    const createToken = (
      value: FumlValue | null,
      holder: Activation | null = null,
      kind: Token['kind'] = 'ObjectToken',
      base?: Token,
      remainingOffersCount?: number,
    ) => {
      spend();
      const t: Token = {
        id: execution.identity.identifier + '$token' + ++tokenCounter,
        kind,
        value,
        holder,
        ...(base ? { base, remainingOffersCount: remainingOffersCount!, baseTokenIsWithdrawn: false } : {}),
      };
      tokens.push(t);
      return t;
    };
    const getActivity = () => {
      call('ActivityNodeActivation.getActivityExecution');
      call('ActivityNodeActivationGroup.getActivityExecution');
    };
    const isWithdrawn = (t: Token) => {
      call('Token.isWithdrawn');
      return t.holder === null;
    };
    const removeToken = (a: Activation, t: Token) => {
      if (isObjectNode(a)) call('ObjectNodeActivation.removeToken');
      call('ActivityNodeActivation.removeToken');
      let index = 0;
      for (let i = 0; i < a.held.length; i++) {
        spend();
        if (a.held[i] === t) {
          a.held.splice(i, 1);
          index = i + 1;
          break;
        }
      }
      if (isObjectNode(a) && index > 0 && index <= a.offeredTokenCount) a.offeredTokenCount--;
    };
    const withdrawBase = (t: Token) => {
      call('Token.withdraw');
      if (!isWithdrawn(t)) {
        removeToken(t.holder!, t);
        t.holder = null;
      }
    };
    // ForkedToken.withdraw (§8.9.2.13) withdraws the base once. Later
    // withdrawals account for the remaining offers, even in nested forks.
    const withdraw = (t: Token) => {
      const pending: { token: Token; phase: number }[] = [{ token: t, phase: 0 }];
      while (pending.length) {
        spend();
        const f = pending[pending.length - 1]!,
          token = f.token;
        if (token.kind !== 'ForkedToken') {
          withdrawBase(token);
          pending.pop();
          continue;
        }
        if (f.phase === 0) {
          call('ForkedToken.withdraw');
          const withdrawn = isWithdrawn(token.base!);
          if (!token.baseTokenIsWithdrawn && !withdrawn) {
            f.phase = 1;
            pending.push({ token: token.base!, phase: 0 });
            continue;
          }
          f.phase = 2;
        }
        if (f.phase === 1) {
          token.baseTokenIsWithdrawn = true;
          f.phase = 2;
        }
        if (token.remainingOffersCount! > 0) token.remainingOffersCount!--;
        if (token.remainingOffersCount === 0) withdrawBase(token);
        pending.pop();
      }
    };
    const getValue = (t: Token) => {
      let leaf = t;
      while (leaf.kind === 'ForkedToken') {
        call('ForkedToken.getValue');
        leaf = leaf.base!;
      }
      if (leaf.kind === 'ControlToken') {
        call('ControlToken.getValue');
        return null;
      }
      call('ObjectToken.getValue');
      return leaf.value;
    };
    const copyToken = (t: Token) => {
      let leaf = t;
      while (leaf.kind === 'ForkedToken') {
        call('ForkedToken.copy');
        leaf = leaf.base!;
      }
      if (leaf.kind === 'ControlToken') {
        call('ControlToken.copy');
        return createToken(null, null, 'ControlToken');
      }
      call('ObjectToken.copy');
      return createToken(leaf.value);
    };
    const addToken = (a: Activation, t: Token) => {
      if (isObjectNode(a)) {
        call('ObjectNodeActivation.addToken');
        if (getValue(t) === null) {
          withdraw(t);
          return;
        }
      }
      call('ActivityNodeActivation.addToken');
      call('Token.transfer');
      let transferred = t;
      if (t.holder !== null) {
        withdraw(t);
        transferred = copyToken(t);
      }
      transferred.holder = a;
      a.held.push(transferred);
    };
    const addTokens = (a: Activation, ts: Token[]) => {
      call('ActivityNodeActivation.addTokens');
      for (const t of ts) addToken(a, t);
    };
    const clearTokens = (a: Activation) => {
      call('ActivityNodeActivation.clearTokens');
      while (a.held.length) {
        spend();
        withdraw(a.held[0]!);
      }
    };
    const terminate = (a: Activation) => {
      if (isObjectNode(a)) {
        call('ObjectNodeActivation.terminate');
        call('ActivityNodeActivation.terminate');
        a.running = false;
        call('ObjectNodeActivation.clearTokens');
        clearTokens(a);
        a.offeredTokenCount = 0;
      } else if (a.node.element.metaclass === 'ForkNode') {
        call('ForkNodeActivation.terminate');
        clearTokens(a);
        call('ActivityNodeActivation.terminate');
        a.running = false;
      } else {
        call('ActivityNodeActivation.terminate');
        a.running = false;
      }
    };
    const offerTokens = (offer: Offer) => {
      call('Offer.getOfferedTokens');
      call('Offer.removeWithdrawnTokens');
      offer.tokens = offer.tokens.filter((t) => !isWithdrawn(t));
      return [...offer.tokens];
    };
    const take = (edge: Edge) => {
      call('ActivityEdgeInstance.takeOfferedTokens');
      const taken: Token[] = [];
      while (edge.offers.length) {
        spend();
        taken.push(...offerTokens(edge.offers.shift()!));
      }
      return taken;
    };
    type Task = Generator<Task, void, unknown>;
    function* sendOffers(a: Activation, ts: Token[]): Task {
      call('ActivityNodeActivation.sendOffers');
      if (ts.length)
        for (const edge of a.outgoing) {
          call('ActivityEdgeInstance.sendOffer');
          edge.offers.push({ tokens: [...ts] });
          yield receive(edge.target);
        }
    }
    function* fire(a: Activation, incoming: Token[]): Task {
      const kind = a.node.element.metaclass;
      if (kind === 'ActivityParameterNode') {
        call('ActivityParameterNodeActivation.fire');
        if (!a.incoming.length) {
          getActivity();
          const p = parameters.getParameterValue(a.parameter!),
            value = (p.results[0] as { value: FumlParameterValue | null }).value;
          if (value) {
            for (const v of value.values) addToken(a, createToken(v));
            call('ObjectNodeActivation.sendUnofferedTokens');
            call('ObjectNodeActivation.getUnofferedTokens');
            const unoffered: Token[] = [];
            let i = 0;
            while (true) {
              call('ObjectNodeActivation.countUnofferedTokens');
              if (!a.held.length) a.offeredTokenCount = 0;
              if (i >= a.held.length - a.offeredTokenCount) break;
              unoffered.push(a.held[a.offeredTokenCount + i]!);
              i++;
            }
            a.offeredTokenCount += unoffered.length;
            call('ObjectNodeActivation.sendOffers');
            if (!unoffered.length) unoffered.push(createToken(null, a));
            yield sendOffers(a, unoffered);
          }
        } else addTokens(a, incoming);
      } else if (kind === 'InitialNode') {
        call('InitialNodeActivation.fire');
        const ts = [createToken(null, null, 'ControlToken')];
        addTokens(a, ts);
        yield sendOffers(a, ts);
      } else if (kind === 'MergeNode') {
        call('ControlNodeActivation.fire');
        yield sendOffers(a, incoming);
      } else if (kind === 'ForkNode') {
        call('ForkNodeActivation.fire');
        const ts = incoming.map((t) => createToken(t.value, null, 'ForkedToken', t, a.outgoing.length));
        addTokens(a, ts);
        yield sendOffers(a, ts);
      } else if (kind === 'FlowFinalNode') {
        call('FlowFinalNodeActivation.fire');
        for (const t of incoming) withdraw(t);
      } else if (kind === 'ActivityFinalNode') {
        call('ActivityFinalNodeActivation.fire');
        if (incoming.length > 0 || a.incoming.length === 0) {
          call('ActivityExecution.terminate');
          call('ActivityNodeActivationGroup.terminateAll');
          for (const activation of activations) terminate(activation);
        }
      }
    }
    function* receive(a: Activation): Task {
      call('ActivityNodeActivation.receiveOffer');
      call('ActivityNodeActivation.isReady');
      call('ActivityNodeActivation.isRunning');
      if (!a.running) return;
      call('ActivityNodeActivation.takeOfferedTokens');
      const incoming: Token[] = [];
      for (const edge of a.incoming) incoming.push(...take(edge));
      yield fire(a, incoming);
    }
    // A task advances to its next nested receive or fire. Keeping the
    // continuations on this stack preserves offer order under a finite budget.
    const drive = (task: Task) => {
      const stack: Task[] = [task];
      while (stack.length) {
        spend();
        const next = stack[stack.length - 1]!.next();
        if (next.done) stack.pop();
        else stack.push(next.value);
      }
    };
    call('ActivityExecution.execute');
    call('Object.getTypes');
    call('ActivityNodeActivationGroup.activate');
    call('ActivityNodeActivationGroup.createNodeActivations');
    for (const n of nodes) {
      call('ActivityNodeActivationGroup.createNodeActivation');
      call('ActivityNodeActivationGroup.getActivityExecution');
      call('ExecutionFactory.instantiateVisitor');
      call('ActivityNodeActivation.initialize');
      const p =
        n.element.metaclass === 'ActivityParameterNode'
          ? this.relations.referenceSet(n.identity, 'parameter')
          : [];
      if (n.element.metaclass === 'ActivityParameterNode' && p.length !== 1)
        throw problem(
          'fuml-activity-parameter-required',
          'An ActivityParameterNode requires one Parameter.',
          'invalid-model',
          n,
        );
      activations.push({
        node: n,
        ...(p[0] ? { parameter: p[0] } : {}),
        running: false,
        offeredTokenCount: 0,
        held: [],
        incoming: [],
        outgoing: [],
      });
      call('ActivityNodeActivation.createNodeActivations');
    }
    const findActivation = (id: UmlModelIdentity) => {
      call('ActivityNodeActivationGroup.getNodeActivation');
      for (const a of activations) {
        call('ActivityNodeActivation.getNodeActivation');
        if (key(a.node.identity) === key(id)) return a;
      }
      throw problem(
        'fuml-activity-edge-endpoint',
        'An edge endpoint is not a directly activated node.',
        'invalid-model',
        this.#nodes.get(key(id)),
      );
    };
    call('ActivityNodeActivationGroup.createEdgeInstances');
    for (const n of edges_) {
      const source = this.relations.referenceSet(n.identity, 'source'),
        target = this.relations.referenceSet(n.identity, 'target');
      if (source.length !== 1 || target.length !== 1)
        throw problem(
          'fuml-activity-edge-endpoint',
          'An edge requires one source and target.',
          'invalid-model',
          n,
        );
      const a = findActivation(source[0]!),
        b = findActivation(target[0]!),
        edge = { node: n, source: a, target: b, offers: [] };
      edges.push(edge);
      call('ActivityNodeActivation.addOutgoingEdge');
      a.outgoing.push(edge);
      call('ActivityNodeActivation.addIncomingEdge');
      b.incoming.push(edge);
    }
    for (const a of activations) {
      spend(a.node.identity);
      call('ActivityNodeActivation.createEdgeInstances');
    }
    call('ActivityNodeActivationGroup.run');
    for (const a of activations) {
      if (isObjectNode(a)) call('ObjectNodeActivation.run');
      call('ActivityNodeActivation.run');
      a.running = true;
      a.offeredTokenCount = 0;
    }
    const enabled: Activation[] = [];
    for (const a of activations) {
      call('ActivityNodeActivationGroup.checkIncomingEdges');
      let found = false;
      for (const edge of a.incoming) {
        for (const candidate of activations) {
          call('ActivityNodeActivation.isSourceFor');
          if (edge.source === candidate) {
            found = true;
            break;
          }
        }
        if (found) break;
      }
      if (!found) enabled.push(a);
    }
    for (const a of enabled.filter(isObjectNode)) drive(receive(a));
    for (const a of enabled.filter((a) => !isObjectNode(a))) drive(receive(a));
    call('ActivityNodeActivationGroup.getOutputParameterNodeActivations');
    for (const a of activations)
      if (isObjectNode(a) && a.incoming.length) {
        call('ActivityNodeActivation.getTokens');
        const values: FumlValue[] = [];
        for (const t of a.held) {
          spend();
          if (t.value !== null) values.push(t.value);
        }
        parameters.setParameterValue(a.parameter!, values);
      }
    const output = parameters.getOutputParameterValues(),
      outputs = (output.results[0] as { value: readonly FumlParameterValue[] }).value,
      group: FumlActivityActivationGroup = {
        activityExecution: execution.identity,
        nodeActivations: activations.map((a) => ({
          node: a.node.identity,
          running: a.running,
          ...(isObjectNode(a) ? { offeredTokenCount: a.offeredTokenCount } : {}),
          heldTokens: a.held.map((t) => t.id),
        })),
        edgeInstances: edges.map((e) => ({
          edge: e.node.identity,
          source: e.source.node.identity,
          target: e.target.node.identity,
          offers: e.offers.map((o) => ({ offeredTokens: o.tokens.map((t) => t.id) })),
        })),
        tokens: tokens.map((t) => ({
          id: t.id,
          kind: t.kind,
          value: t.value,
          holder: t.holder?.node.identity ?? null,
          ...(t.kind === 'ForkedToken'
            ? {
                baseToken: t.base!.id,
                remainingOffersCount: t.remainingOffersCount!,
                baseTokenIsWithdrawn: t.baseTokenIsWithdrawn!,
              }
            : {}),
        })) as FumlActivityToken[],
      };
    const updated: FumlActivityExecutionValue = {
        ...execution,
        parameterValues: parameters.snapshot().parameterValues,
        activationGroup: group,
      },
      choices: FumlActivityExecution['choices'] = {
        nodeOrder: nodes.map((n) => n.identity),
        edgeOrder: edges_.map((n) => n.identity),
        edgeTakePolicy: edges_.length ? 'pdf-1.4-noarg' : null,
        scheduler: 'deterministic-permitted-interleaving',
      },
      claims = {
        modelAdmission: 'unverified' as const,
        fullActivityExecution: false as const,
        fullInvocationAdmission: false as const,
        fullExecutor: false as const,
        fullFumlConformance: false as const,
        fullModelValidation: false as const,
      };
    if (invocation) {
      const completed = locus.destroyExecution(execution.identity);
      for (const e of completed.trace) append(e);
      const result: FumlBehaviorExecution = immutableData({
        format: 'inkstick.fuml-behavior-execution',
        version: 1,
        profile: 'fuml-1.4',
        status: 'executed-selected-behavior',
        behavior: activity.identity,
        context: execution.context,
        execution: execution.identity,
        activityStateBeforeDestroy: updated,
        destroyedExecution: completed.destroyed,
        outputs,
        locus: completed.locus,
        trace,
        choices,
        sourceIssues,
        ...claims,
      });
      if (JSON.stringify(result).length > this.maxOutputCharacters)
        throw problem(
          'fuml-output-budget-exhausted',
          'Complete invocation,retained objects,activity state and lifecycle trace exceed the output limit.',
        );
      this.#locus = locus;
      return result;
    }
    const result: FumlActivityExecution = immutableData({
      format: 'inkstick.fuml-activity-execution',
      version: 1,
      profile: 'fuml-1.4',
      status: 'executed-selected-activity',
      execution: execution.identity,
      outputs,
      locus: {
        ...locus.snapshot(),
        extensionalValues: locus
          .snapshot()
          .extensionalValues.map((o) =>
            o.identity.locus === execution.identity.locus &&
            o.identity.identifier === execution.identity.identifier
              ? updated
              : o,
          ),
      },
      trace,
      choices,
      sourceIssues,
      ...claims,
    });
    if (JSON.stringify(result).length > this.maxOutputCharacters)
      throw problem(
        'fuml-output-budget-exhausted',
        'Complete execution,locus,tokens,parameters and trace exceed the output limit.',
      );
    return result;
  }
}
