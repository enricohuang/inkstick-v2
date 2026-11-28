import { z } from 'zod';
import { immutableData } from './immutable.js';
import { SemanticDataError } from './resources.js';
import { nativeInteractionIdentitySchema } from './native-interaction-context.js';
import {
  SemanticWorkspaceBindings,
  SemanticWorkspaceTransaction,
  type UmlModelWorkspace,
} from './workspace.js';
import {
  projectBoundNativeTimingView,
  type NativeTimingViewOptions,
  type NativeTimingViewProjection,
} from './project-timing.js';
import type { UmlModelIdentity } from './ownership.js';

export interface NativeTimingViewSelection {
  readonly view: string;
  readonly interaction: UmlModelIdentity;
}
export type NativeTimingViewSetOptions = Omit<NativeTimingViewOptions, 'interaction'>;
export interface NativeTimingViewSetProjection {
  readonly workspace: UmlModelWorkspace;
  readonly views: readonly NativeTimingViewProjection[];
  readonly work: {
    readonly maxInteractionSteps: number;
    readonly usedInteractionSteps: number;
  };
  readonly fullModelValidation: false;
}
function invalid(code: string, path: string, message: string): never {
  throw new SemanticDataError([
    {
      severity: 'error',
      category: 'malformed-transport',
      code,
      path,
      message,
      hint: 'Use1to64unique view IDs with explicit qualified interaction identities and positive safe-integer work limits.',
    },
  ]);
}
function parseNativeTimingSelections(
  input: unknown,
): readonly NativeTimingViewSelection[] {
  const result = z
    .array(z.strictObject({ view: z.string().min(1).max(8000), interaction: nativeInteractionIdentitySchema }))
    .min(1)
    .max(64)
    .safeParse(input);
  if (!result.success)
    invalid('native-timing-selection-shape', '/options/selections', result.error.message);
  const rows = result.data!,
    seen = new Set<string>();
  for (const row of rows) {
    if (seen.has(row.view))
      invalid(
        'native-timing-selection-duplicate',
        '/options/selections',
        'A view is selected more than once.',
      );
    seen.add(row.view);
  }
  return immutableData(rows);
}
function interactionLimit(options: NativeTimingViewSetOptions) {
  const max = options.maxInteractionSteps ?? 100000;
  if (!Number.isSafeInteger(max) || max < 1)
    invalid(
      'native-timing-options',
      '/options/maxInteractionSteps',
      'maxInteractionSteps must be a positive safe integer.',
    );
  return max;
}
export function projectBoundNativeTimingViews(
  bound: SemanticWorkspaceBindings,
  selections: readonly NativeTimingViewSelection[],
  options: NativeTimingViewSetOptions = {},
): NativeTimingViewSetProjection {
  const rows = parseNativeTimingSelections(selections),
    work = { used: 0, limit: interactionLimit(options) };
  const views = rows.map((row) =>
    projectBoundNativeTimingView(
      bound,
      row.view,
      { ...options, interaction: row.interaction },
      work,
    ),
  );
  return immutableData({
    workspace: bound.document,
    views,
    work: { maxInteractionSteps: work.limit, usedInteractionSteps: work.used },
    fullModelValidation: false,
  });
}
export function projectNativeTimingViews(
  workspace: UmlModelWorkspace,
  selections: readonly NativeTimingViewSelection[],
  options: NativeTimingViewSetOptions = {},
): NativeTimingViewSetProjection {
  parseNativeTimingSelections(selections);
  return projectBoundNativeTimingViews(
    new SemanticWorkspaceBindings(workspace, {
      maxReferenceFacts: options.maxReferenceFacts,
      maxClassifierSteps: interactionLimit(options),
    }),
    selections,
    options,
  );
}
export type NativeTimingWorkspaceOptions = NativeTimingViewSetOptions & {
  readonly selections: readonly NativeTimingViewSelection[];
};
/** Publishes one model and all selected Timing projections atomically. */
export class NativeTimingWorkspaceRepository {
  readonly capabilities = immutableData({
    atomicModelAndViews: true,
    selectedTimingPublication: true,
    sharedViewWork: true,
    fullModelValidation: false,
  } as const);
  readonly selections: readonly NativeTimingViewSelection[];
  readonly options: NativeTimingViewSetOptions;
  #bindings: SemanticWorkspaceBindings;
  #projection: NativeTimingViewSetProjection;
  #revision = 0;
  constructor(workspace: UmlModelWorkspace, options: NativeTimingWorkspaceOptions) {
    this.selections = parseNativeTimingSelections(options?.selections);
    const { selections: _selections, ...viewOptions } = options;
    this.options = immutableData(viewOptions);
    this.#bindings = this.#bind(workspace);
    this.#projection = projectBoundNativeTimingViews(
      this.#bindings,
      this.selections,
      this.options,
    );
    Object.freeze(this);
  }
  #bind(workspace: UmlModelWorkspace) {
    return new SemanticWorkspaceBindings(workspace, {
      maxReferenceFacts: this.options.maxReferenceFacts,
      maxClassifierSteps: interactionLimit(this.options),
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
          message: 'The Timing workspace transaction has a stale revision.',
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
    // Stage and validate projections before replacing any accepted state.
    const bindings = this.#bind(workspace);
    const projection = projectBoundNativeTimingViews(bindings, this.selections, this.options);
    this.#bindings = bindings;
    this.#projection = projection;
    this.#revision++;
    return bindings.document;
  }
  beginTransaction() {
    return new SemanticWorkspaceTransaction(
      this.snapshot(),
      this.#revision,
      (candidate, revision) => this.#install(candidate, revision),
    );
  }
}

export function getNativeTimingViewCapabilities() {
  return immutableData({
    nativeVersion: '2.5.1',
    viewKind: 'timing',
    nativeBasis: ['Interaction', 'Lifeline', 'StateInvariant', 'Message'],
    temporalKinds: [
      'TimeObservation',
      'DurationObservation',
      'TimeExpression',
      'Duration',
      'TimeConstraint',
      'DurationConstraint',
    ],
    literalKinds: ['LiteralInteger', 'LiteralReal', 'finite LiteralUnlimitedNatural'],
    timingViewVersion: 1,
    explicitSamples: true,
    explicitSegments: true,
    knownMessageAndExecutionBoundaries: true,
    exactClosedLiteralBoundChecks: true,
    numericPositionsAreNativeFacts: false,
    symbolicExpressions: 'inspectable;numeric plotting inconclusive',
    passiveCaptions: true,
    atomicWorkspaceSdk: 'NativeTimingWorkspaceRepository',
    projectSdk: 'projectNativeTimingView',
    projectViewsSdk: 'projectNativeTimingViews',
    artifactSdk: 'prepareNativeTimingViewArtifacts',
    cli: 'semantic-render --interaction QUALIFIED_JSON (kind:timing)',
    capabilityCli: 'semantic-capabilities --timing-views',
    mcp: 'inkstick_semantic_render.interaction (kind:timing)',
    limits: {
      defaultMaxInteractionSteps: 100000,
      maximumViewSelections: 64,
      sharedAcrossSelectedViews: true,
      maximumVisibleLifelines: 64,
      maximumSamples: 256,
      maximumSegments: 256,
      maximumCaptionCharacters: 8000,
      maximumCoefficientDigits: 256,
      maximumExponentMagnitude: 1024,
    },
    inferredPersistentState: false,
    unitConversion: false,
    scheduler: false,
    generalConstraintSolver: false,
    traceExecution: false,
    fullInteractionValidation: false,
    fullModelValidation: false,
    fullUmlConformance: false,
    reference: 'docs/native-timing-views.txt',
  } as const);
}
