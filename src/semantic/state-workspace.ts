import { z } from 'zod';
import { immutableData } from './immutable.js';
import { SemanticDataError, semanticResourceUriSchema } from './resources.js';
import {
  SemanticWorkspaceBindings,
  SemanticWorkspaceTransaction,
  type UmlModelWorkspace,
} from './workspace.js';
import {
  projectBoundNativeStateView,
  type NativeStateViewOptions,
  type NativeStateViewProjection,
} from './project-state.js';
import type { UmlModelIdentity } from './ownership.js';

export interface NativeStateViewSelection {
  readonly view: string;
  readonly stateMachine: UmlModelIdentity;
}
export type NativeStateViewSetOptions = Omit<NativeStateViewOptions, 'stateMachine'>;
export interface NativeStateViewSetProjection {
  readonly workspace: UmlModelWorkspace;
  readonly views: readonly NativeStateViewProjection[];
  readonly work: { readonly maxStateSteps: number; readonly usedStateSteps: number };
  readonly fullModelValidation: false;
}
export const nativeStateIdentitySchema = z.strictObject({
  resource: semanticResourceUriSchema,
  ref: z.string().min(1),
});
function invalid(code: string, path: string, message: string): never {
  throw new SemanticDataError([
    {
      severity: 'error',
      category: 'malformed-transport',
      code,
      path,
      message,
      hint: 'Use1to64unique view IDs with explicit qualified stateMachine identities and positive safe-integer work limits.',
    },
  ]);
}
export function parseNativeStateIdentity(input: unknown): UmlModelIdentity {
  const result = nativeStateIdentitySchema.safeParse(input);
  if (!result.success) invalid('native-state-options', '/options/stateMachine', result.error.message);
  return immutableData(result.data!);
}
export function parseNativeStateSelections(input: unknown): readonly NativeStateViewSelection[] {
  const result = z
    .array(z.strictObject({ view: z.string().min(1).max(8000), stateMachine: nativeStateIdentitySchema }))
    .min(1)
    .max(64)
    .safeParse(input);
  if (!result.success) invalid('native-state-selection-shape', '/options/selections', result.error.message);
  const rows = result.data!,
    seen = new Set<string>();
  for (const row of rows) {
    if (seen.has(row.view))
      invalid(
        'native-state-selection-duplicate',
        '/options/selections',
        'A view is selected more than once.',
      );
    seen.add(row.view);
  }
  return immutableData(rows);
}
function stateLimit(options: NativeStateViewSetOptions) {
  const max = options.maxStateSteps ?? 100000;
  if (!Number.isSafeInteger(max) || max < 1)
    invalid(
      'native-state-options',
      '/options/maxStateSteps',
      'maxStateSteps must be a positive safe integer.',
    );
  return max;
}
export function projectBoundNativeStateViews(
  bound: SemanticWorkspaceBindings,
  selections: readonly NativeStateViewSelection[],
  options: NativeStateViewSetOptions = {},
): NativeStateViewSetProjection {
  const rows = parseNativeStateSelections(selections),
    work = { used: 0, limit: stateLimit(options) };
  const views = rows.map((row) =>
    projectBoundNativeStateView(bound, row.view, { ...options, stateMachine: row.stateMachine }, work),
  );
  return immutableData({
    workspace: bound.document,
    views,
    work: { maxStateSteps: work.limit, usedStateSteps: work.used },
    fullModelValidation: false,
  });
}
export function projectNativeStateViews(
  workspace: UmlModelWorkspace,
  selections: readonly NativeStateViewSelection[],
  options: NativeStateViewSetOptions = {},
): NativeStateViewSetProjection {
  parseNativeStateSelections(selections);
  return projectBoundNativeStateViews(
    new SemanticWorkspaceBindings(workspace, {
      maxReferenceFacts: options.maxReferenceFacts,
      maxClassifierSteps: stateLimit(options),
    }),
    selections,
    options,
  );
}
export type NativeStateWorkspaceOptions = NativeStateViewSetOptions & {
  readonly selections: readonly NativeStateViewSelection[];
};
/** Explicit static State publication policy;ordinary workspace admission is unchanged. */
export class NativeStateWorkspaceRepository {
  readonly capabilities = immutableData({
    atomicModelAndViews: true,
    selectedStatePublication: true,
    sharedViewWork: true,
    fullModelValidation: false,
  } as const);
  readonly selections: readonly NativeStateViewSelection[];
  readonly options: NativeStateViewSetOptions;
  #bindings: SemanticWorkspaceBindings;
  #projection: NativeStateViewSetProjection;
  #revision = 0;
  constructor(workspace: UmlModelWorkspace, options: NativeStateWorkspaceOptions) {
    this.selections = parseNativeStateSelections(options?.selections);
    const { selections, ...viewOptions } = options;
    this.options = immutableData(viewOptions);
    this.#bindings = this.#bind(workspace);
    this.#projection = projectBoundNativeStateViews(this.#bindings, this.selections, this.options);
    Object.freeze(this);
  }
  #bind(workspace: UmlModelWorkspace) {
    return new SemanticWorkspaceBindings(workspace, {
      maxReferenceFacts: this.options.maxReferenceFacts,
      maxClassifierSteps: stateLimit(this.options),
    });
  }
  get revision() {
    return this.#revision;
  }
  snapshot() {
    return this.#bindings.document;
  }
  bindings() {
    return this.#bindings;
  }
  projections() {
    return this.#projection;
  }
  #install(workspace: UmlModelWorkspace, revision: number) {
    if (revision !== this.#revision)
      throw new SemanticDataError([
        {
          severity: 'error',
          category: 'edit-conflict',
          code: 'stale-transaction',
          path: '',
          message: 'The State workspace transaction has a stale revision.',
          hint: 'Begin a fresh transaction;no changes were published.',
        },
      ]);
    if (this.snapshot().model.profileData && !workspace.model.profileData)
      throw new SemanticDataError([
        {
          severity: 'error',
          category: 'edit-conflict',
          code: 'profile-carrier-removal',
          path: '/model/profileData',
          message: 'An active profile carrier cannot be removed by workspace replacement.',
          hint: 'Remove applications explicitly and retain the versioned carrier.',
        },
      ]);
    const bindings = this.#bind(workspace),
      projection = projectBoundNativeStateViews(bindings, this.selections, this.options);
    // Every selected view binds to the new snapshot before it is published.
    this.#bindings = bindings;
    this.#projection = projection;
    this.#revision++;
    return bindings.document;
  }
  beginTransaction() {
    return new SemanticWorkspaceTransaction(this.snapshot(), this.#revision, (candidate, revision) =>
      this.#install(candidate, revision),
    );
  }
}

export function getNativeStateViewCapabilities() {
  return immutableData({
    version: 1,
    nativeVersion: '2.5.1',
    viewKind: 'state',
    nodeKinds: ['StateMachine', 'Region', 'State', 'FinalState', 'Pseudostate'],
    pseudostateKinds: ['initial', 'choice', 'junction', 'fork', 'join', 'shallowHistory', 'deepHistory'],
    transitionKinds: ['external', 'internal', 'local'],
    orthogonalRegions: true,
    passiveCaptions: true,
    atomicWorkspaceSdk: 'NativeStateWorkspaceRepository',
    projectSdk: 'projectNativeStateView',
    projectViewsSdk: 'projectNativeStateViews',
    artifactSdk: 'prepareNativeStateViewArtifacts',
    cli: 'semantic-render --state-machine QUALIFIED_JSON',
    capabilityCli: 'semantic-capabilities --state-views',
    mcp: 'inkstick_semantic_render.stateMachine',
    limits: {
      defaultMaxStateSteps: 100000,
      maximumViewSelections: 64,
      sharedAcrossSelectedViews: true,
    },
    submachineExpansion: false,
    protocolExecution: false,
    deferredEventScheduling: false,
    pssmExecution: false,
    fullStateMachineValidation: false,
    fullModelValidation: false,
    fullUmlConformance: false,
    reference: 'docs/native-state-views.txt',
  } as const);
}
