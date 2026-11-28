import { z } from 'zod';
import { immutableData } from './immutable.js';
import { SemanticDataError } from './resources.js';
import { nativeMessageSorts } from './native-interaction.js';
import { nativeInteractionIdentitySchema } from './native-interaction-context.js';
import {
  SemanticWorkspaceBindings,
  SemanticWorkspaceTransaction,
  type UmlModelWorkspace,
} from './workspace.js';
import {
  projectBoundNativeSequenceView,
  type NativeSequenceViewOptions,
  type NativeSequenceViewProjection,
} from './project-sequence.js';
import type { UmlModelIdentity } from './ownership.js';

export interface NativeSequenceViewSelection {
  readonly view: string;
  readonly interaction: UmlModelIdentity;
}
export type NativeSequenceViewSetOptions = Omit<NativeSequenceViewOptions, 'interaction'>;
export interface NativeSequenceViewSetProjection {
  readonly workspace: UmlModelWorkspace;
  readonly views: readonly NativeSequenceViewProjection[];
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
export function parseNativeSequenceIdentity(input: unknown): UmlModelIdentity {
  const result = nativeInteractionIdentitySchema.safeParse(input);
  if (!result.success)
    invalid('native-sequence-options', '/options/interaction', result.error.message);
  return immutableData(result.data!);
}
export function parseNativeSequenceSelections(
  input: unknown,
): readonly NativeSequenceViewSelection[] {
  const result = z
    .array(z.strictObject({ view: z.string().min(1).max(8000), interaction: nativeInteractionIdentitySchema }))
    .min(1)
    .max(64)
    .safeParse(input);
  if (!result.success)
    invalid('native-sequence-selection-shape', '/options/selections', result.error.message);
  const rows = result.data!,
    seen = new Set<string>();
  for (const row of rows) {
    if (seen.has(row.view))
      invalid(
        'native-sequence-selection-duplicate',
        '/options/selections',
        'A view is selected more than once.',
      );
    seen.add(row.view);
  }
  return immutableData(rows);
}
function interactionLimit(options: NativeSequenceViewSetOptions) {
  const max = options.maxInteractionSteps ?? 100000;
  if (!Number.isSafeInteger(max) || max < 1)
    invalid(
      'native-sequence-options',
      '/options/maxInteractionSteps',
      'maxInteractionSteps must be a positive safe integer.',
    );
  return max;
}
export function projectBoundNativeSequenceViews(
  bound: SemanticWorkspaceBindings,
  selections: readonly NativeSequenceViewSelection[],
  options: NativeSequenceViewSetOptions = {},
): NativeSequenceViewSetProjection {
  const rows = parseNativeSequenceSelections(selections),
    work = { used: 0, limit: interactionLimit(options) };
  const views = rows.map((row) =>
    projectBoundNativeSequenceView(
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
export function projectNativeSequenceViews(
  workspace: UmlModelWorkspace,
  selections: readonly NativeSequenceViewSelection[],
  options: NativeSequenceViewSetOptions = {},
): NativeSequenceViewSetProjection {
  parseNativeSequenceSelections(selections);
  return projectBoundNativeSequenceViews(
    new SemanticWorkspaceBindings(workspace, {
      maxReferenceFacts: options.maxReferenceFacts,
      maxClassifierSteps: interactionLimit(options),
    }),
    selections,
    options,
  );
}
export type NativeSequenceWorkspaceOptions = NativeSequenceViewSetOptions & {
  readonly selections: readonly NativeSequenceViewSelection[];
};
/** Commits the model, views, bindings and selected Sequence projections together. */
export class NativeSequenceWorkspaceRepository {
  readonly capabilities = immutableData({
    atomicModelAndViews: true,
    selectedSequencePublication: true,
    sharedViewWork: true,
    fullModelValidation: false,
  } as const);
  readonly selections: readonly NativeSequenceViewSelection[];
  readonly options: NativeSequenceViewSetOptions;
  #bindings: SemanticWorkspaceBindings;
  #projection: NativeSequenceViewSetProjection;
  #revision = 0;
  constructor(workspace: UmlModelWorkspace, options: NativeSequenceWorkspaceOptions) {
    this.selections = parseNativeSequenceSelections(options?.selections);
    const { selections: _selections, ...viewOptions } = options;
    this.options = immutableData(viewOptions);
    this.#bindings = this.#bind(workspace);
    this.#projection = projectBoundNativeSequenceViews(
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
          message: 'The Sequence workspace transaction has a stale revision.',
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
    // Every selected view must project before the repository can expose
    // the candidate snapshot or advance its revision.
    const bindings = this.#bind(workspace);
    const projection = projectBoundNativeSequenceViews(bindings, this.selections, this.options);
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

export function getNativeSequenceViewCapabilities() {
  return immutableData({
    version: 1,
    nativeVersion: '2.5.1',
    viewKind: 'sequence',
    messageSorts: nativeMessageSorts,
    messageEnds: ['complete', 'found', 'lost', 'self'],
    combinedFragmentOperators: ['alt', 'opt', 'loop', 'par'],
    executionSpecifications: 'static keyed start/finish boundaries',
    interactionUse: 'passive refersTo caption',
    interactionViewVersion: 1,
    explicitViewLinearizations: true,
    authoredLinearizationIsNativeOrder: false,
    passiveCaptions: true,
    atomicWorkspaceSdk: 'NativeSequenceWorkspaceRepository',
    projectSdk: 'projectNativeSequenceView',
    projectViewsSdk: 'projectNativeSequenceViews',
    artifactSdk: 'prepareNativeSequenceViewArtifacts',
    cli: 'semantic-render --interaction QUALIFIED_JSON',
    capabilityCli: 'semantic-capabilities --sequence-views',
    mcp: 'inkstick_semantic_render.interaction',
    limits: {
      defaultMaxInteractionSteps: 100000,
      maximumViewSelections: 64,
      sharedAcrossSelectedViews: true,
      maximumCaptionCharacters: 8000,
    },
    gates: false,
    calledInteractionExpansion: false,
    traceExecution: false,
    fullMessageValidation: false,
    fullInteractionValidation: false,
    fullModelValidation: false,
    fullUmlConformance: false,
    reference: 'docs/native-sequence-views.txt',
  } as const);
}
