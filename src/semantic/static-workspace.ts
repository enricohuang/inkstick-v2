import { z } from 'zod';
import { immutableData } from './immutable.js';
import {
  SemanticDataError,
  semanticResourceUriSchema,
  type SemanticDiagnostic,
} from './resources.js';
import { parseNativeProfileDisplay, type NativeProfileDisplay } from './profile-captions.js';
import {
  SemanticWorkspaceBindings,
  SemanticWorkspaceTransaction,
  type UmlModelWorkspace,
} from './workspace.js';
import {
  projectBoundNativeActivityView,
  type NativeActivityViewProjection,
} from './project-activity.js';
import {
  projectBoundNativeStateView,
  type NativeStateViewProjection,
} from './project-state.js';
import {
  projectBoundNativeSequenceView,
  type NativeSequenceViewProjection,
} from './project-sequence.js';
import {
  projectBoundNativeTimingView,
  type NativeTimingViewProjection,
} from './project-timing.js';

const identity = z.strictObject({
  resource: semanticResourceUriSchema,
  ref: z.string().min(1),
});
const view = z.string().min(1).max(8000);
export const nativeStaticViewSelectionSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('activity'), view, activity: identity }),
  z.strictObject({ kind: z.literal('state'), view, stateMachine: identity }),
  z.strictObject({ kind: z.literal('sequence'), view, interaction: identity }),
  z.strictObject({ kind: z.literal('timing'), view, interaction: identity }),
]);
const limit = z.number().int().positive().max(Number.MAX_SAFE_INTEGER).optional();
const schema = z.strictObject({
  selections: z.array(nativeStaticViewSelectionSchema).min(1).max(64),
  maxViewSteps: limit,
  maxReferenceFacts: limit,
  maxClassifierSteps: limit,
  maxTemplateBindings: limit,
  seed: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER).optional(),
  profileDisplay: z.unknown().optional(),
});
export type NativeStaticViewSelection = z.infer<typeof nativeStaticViewSelectionSchema>;
export interface NativeStaticWorkspaceOptions
  extends Omit<z.infer<typeof schema>, 'profileDisplay' | 'selections'> {
  readonly selections: readonly NativeStaticViewSelection[];
  readonly profileDisplay?: NativeProfileDisplay;
}
type Projection =
  | NativeActivityViewProjection
  | NativeStateViewProjection
  | NativeSequenceViewProjection
  | NativeTimingViewProjection;
export interface NativeStaticViewProjectionSet {
  readonly workspace: UmlModelWorkspace;
  readonly selections: readonly NativeStaticViewSelection[];
  readonly views: readonly Projection[];
  readonly sourceLimitations: readonly SemanticDiagnostic[];
  readonly work: {
    readonly maxViewSteps: number;
    readonly usedViewSteps: number;
    readonly scope: 'selected-behavioral-projections';
    readonly nativeAdmissionIncluded: false;
  };
  readonly fullModelValidation: false;
}
function fail(
  category: SemanticDiagnostic['category'],
  code: string,
  path: string,
  message: string,
): never {
  throw new SemanticDataError([
    {
      severity: 'error',
      category,
      code,
      path,
      message,
      hint: 'Select1to64distinct workspace views with explicit native251 roots and positive limits;repair native records,profile data and views in one transaction. No candidate was published.',
    },
  ]);
}
function options(input: NativeStaticWorkspaceOptions): NativeStaticWorkspaceOptions {
  const parsed = schema.safeParse(input);
  if (!parsed.success)
    fail('malformed-transport', 'native-static-options', '/options', parsed.error.message);
  const value = parsed.data!,
    seen = new Set<string>();
  for (const row of value.selections) {
    if (seen.has(row.view))
      fail(
        'malformed-transport',
        'native-static-selection-duplicate',
        '/options/selections',
        'A view is selected more than once.',
      );
    seen.add(row.view);
  }
  return immutableData({
    ...value,
    ...(value.profileDisplay === undefined
      ? {}
      : { profileDisplay: parseNativeProfileDisplay(value.profileDisplay) }),
  }) as NativeStaticWorkspaceOptions;
}
function bind(
  workspace: UmlModelWorkspace,
  opts: NativeStaticWorkspaceOptions,
): SemanticWorkspaceBindings {
  if (workspace.model.umlVersion !== '2.5.1')
    fail(
      'unsupported-capability',
      'native-static-version',
      '/model/umlVersion',
      'Mixed native static views require explicit UML2.5.1.',
    );
  return new SemanticWorkspaceBindings(workspace, opts);
}
/** Each adapter uses the same native bindings and cumulative view counter. */
function project(
  bound: SemanticWorkspaceBindings,
  opts: NativeStaticWorkspaceOptions,
  work = { used: 0, limit: opts.maxViewSteps ?? 100000 },
): NativeStaticViewProjectionSet {
  const common = {
    seed: opts.seed,
    profileDisplay: opts.profileDisplay,
    maxReferenceFacts: opts.maxReferenceFacts,
  };
  const views = opts.selections.map((row) => {
    switch (row.kind) {
      case 'activity':
        return projectBoundNativeActivityView(
          bound,
          row.view,
          { ...common, activity: row.activity, maxActivitySteps: work.limit },
          work,
        );
      case 'state':
        return projectBoundNativeStateView(
          bound,
          row.view,
          { ...common, stateMachine: row.stateMachine, maxStateSteps: work.limit },
          work,
        );
      case 'sequence':
        return projectBoundNativeSequenceView(
          bound,
          row.view,
          { ...common, interaction: row.interaction, maxInteractionSteps: work.limit },
          work,
        );
      case 'timing':
        return projectBoundNativeTimingView(
          bound,
          row.view,
          { ...common, interaction: row.interaction, maxInteractionSteps: work.limit },
          work,
        );
    }
  });
  return immutableData({
    workspace: bound.document,
    selections: opts.selections,
    views,
    sourceLimitations: views.flatMap((v) =>
      'sourceLimitations' in v ? v.sourceLimitations : [],
    ),
    work: {
      maxViewSteps: work.limit,
      usedViewSteps: work.used,
      scope: 'selected-behavioral-projections',
      nativeAdmissionIncluded: false,
    },
    fullModelValidation: false,
  });
}
/** Internal composition accepts a trusted cumulative selected-projection counter. */
export function projectBoundNativeStaticViews(
  bound: SemanticWorkspaceBindings,
  input: NativeStaticWorkspaceOptions,
  work: { used: number; limit: number },
): NativeStaticViewProjectionSet {
  return project(bound, options(input), work);
}
/** Projects selected behavioral views under their shared view limit. */
export function projectNativeStaticViews(
  workspace: UmlModelWorkspace,
  input: NativeStaticWorkspaceOptions,
): NativeStaticViewProjectionSet {
  const opts = options(input);
  return project(bind(workspace, opts), opts);
}
export class NativeStaticWorkspaceRepository {
  readonly options: NativeStaticWorkspaceOptions;
  readonly capabilities = immutableData({
    atomicModelAndViews: true,
    atomicProfileData: true,
    mixedSelectedBehavioralViews: ['activity', 'state', 'sequence', 'timing'],
    sharedSelectedViewWork: true,
    nativeAdmissionWorkIncluded: false,
    fullModelValidation: false,
  } as const);
  #bindings: SemanticWorkspaceBindings;
  #projection: NativeStaticViewProjectionSet;
  #revision = 0;
  constructor(workspace: UmlModelWorkspace, input: NativeStaticWorkspaceOptions) {
    this.options = options(input);
    this.#bindings = bind(workspace, this.options);
    this.#projection = project(this.#bindings, this.options);
    Object.freeze(this);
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
  #install(candidate: UmlModelWorkspace, revision: number): UmlModelWorkspace {
    if (revision !== this.#revision)
      fail(
        'edit-conflict',
        'stale-transaction',
        '',
        'The static workspace transaction has a stale revision.',
      );
    if (this.snapshot().model.profileData && !candidate.model.profileData)
      fail(
        'edit-conflict',
        'profile-carrier-removal',
        '/model/profileData',
        'Remove applications explicitly and retain the versioned profile carrier.',
      );
    // The latest selected view can still refuse the candidate. Keep its
    // bindings and earlier projections local until every view succeeds.
    const bindings = bind(candidate, this.options);
    const projection = project(bindings, this.options);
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
