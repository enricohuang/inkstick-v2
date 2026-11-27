import { immutableData } from './immutable.js';
import { SemanticDataError } from './resources.js';
import {
  SemanticWorkspaceBindings,
  SemanticWorkspaceTransaction,
  type UmlModelWorkspace,
} from './workspace.js';
import {
  parseNativeActivitySelections,
  projectBoundNativeActivityViews,
  type NativeActivityViewSelection,
  type NativeActivityViewSetOptions,
  type NativeActivityViewSetProjection,
} from './project-activity.js';

export type NativeActivityWorkspaceOptions = NativeActivityViewSetOptions & {
  readonly selections: readonly NativeActivityViewSelection[];
};
/** Publish a native Activity workspace only after every selected view projects successfully. */
export class NativeActivityWorkspaceRepository {
  readonly capabilities = immutableData({
    atomicModelAndViews: true,
    selectedActivityPublication: true,
    sharedViewWork: true,
    fullModelValidation: false,
  } as const);
  readonly selections: readonly NativeActivityViewSelection[];
  readonly options: NativeActivityViewSetOptions;
  #bindings: SemanticWorkspaceBindings;
  #projection: NativeActivityViewSetProjection;
  #revision = 0;
  constructor(workspace: UmlModelWorkspace, options: NativeActivityWorkspaceOptions) {
    this.selections = parseNativeActivitySelections(options?.selections);
    const { selections, ...viewOptions } = options;
    this.options = immutableData(viewOptions);
    this.#bindings = this.#bind(workspace);
    this.#projection = projectBoundNativeActivityViews(this.#bindings, this.selections, this.options);
    Object.freeze(this);
  }
  #bind(workspace: UmlModelWorkspace) {
    return new SemanticWorkspaceBindings(workspace, {
      maxReferenceFacts: this.options.maxReferenceFacts,
      maxClassifierSteps: this.options.maxActivitySteps ?? 100000,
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
  #install(workspace: UmlModelWorkspace, revision: number): UmlModelWorkspace {
    if (revision !== this.#revision)
      throw new SemanticDataError([
        {
          severity: 'error',
          category: 'edit-conflict',
          code: 'stale-transaction',
          path: '',
          message: 'The Activity workspace transaction has a stale revision.',
          hint: 'Begin a fresh transaction from the current immutable workspace;no edits were published.',
        },
      ]);
    if (this.snapshot().model.profileData && !workspace.model.profileData)
      throw new SemanticDataError([
        {
          severity: 'error',
          category: 'edit-conflict',
          code: 'profile-carrier-removal',
          path: '/model/profileData',
          message: 'An active profile carrier cannot be removed through workspace replacement.',
          hint: 'Remove applications explicitly and retain the versioned carrier;no model or view changes were published.',
        },
      ]);
    const bindings = this.#bind(workspace),
      projection = projectBoundNativeActivityViews(bindings, this.selections, this.options);
    // Both the native indexes and every view are ready before the revision advances.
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
