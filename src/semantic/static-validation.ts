import { types } from 'node:util';
import { z } from 'zod';
import { getUmlMetamodelCatalog } from './catalog.js';
import { immutableData } from './immutable.js';
import { NativeMultiplicityIndex, type NativeMultiplicity } from './multiplicity.js';
import { NativeProfileIndex } from './profiles.js';
import { NativeProfileApplicationIndex } from './profile-applications.js';
import { NativeRedefinitionIndex } from './redefinitions.js';
import { parseNativeProfileDisplay, type NativeProfileDisplay } from './profile-captions.js';
import {
  SemanticDataError,
  type SemanticDiagnostic,
} from './resources.js';
import {
  SemanticWorkspaceBindings,
  SemanticWorkspaceTransaction,
  parseUmlWorkspaceJson,
  type UmlModelWorkspace,
} from './workspace.js';
import {
  nativeStaticViewSelectionSchema,
  projectBoundNativeStaticViews,
  type NativeStaticViewSelection,
  type NativeStaticViewProjectionSet,
} from './static-workspace.js';
import {
  NativeValidationBudget,
  NativeValidationWorkLimitError,
  readNativeValidationData,
  type NativeValidationWork,
} from './validation-work.js';
import type { UmlModelIdentity } from './ownership.js';

const limit = z.number().int().positive().max(Number.MAX_SAFE_INTEGER).optional();
const optionSchema = z.strictObject({
  selections: z.array(nativeStaticViewSelectionSchema).max(64).optional(),
  maxValidationSteps: limit,
  maxViewSteps: limit,
  maxReferenceFacts: limit,
  maxClassifierSteps: limit,
  maxTemplateBindings: limit,
  seed: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER).optional(),
  sourceName: z.string().optional(),
  profileDisplay: z.unknown().optional(),
});
export interface NativeStaticValidationOptions
  extends Omit<z.infer<typeof optionSchema>, 'profileDisplay' | 'selections'> {
  readonly selections?: readonly NativeStaticViewSelection[];
  readonly profileDisplay?: NativeProfileDisplay;
}
const facets = [
  'canonical-identities',
  'native-admission-and-view-bindings',
  'literal-multiplicities',
  'introduced-redefinitions',
  'profile-definitions',
  'complete-profile-applications',
  'selected-behavioral-projections',
] as const;
export interface NativeStaticValidationSuccess {
  readonly format: 'inkstick.uml-static-validation';
  readonly version: 1;
  readonly status: 'pass-selected-facets';
  readonly facets: typeof facets;
  readonly workspace: UmlModelWorkspace;
  readonly views: NativeStaticViewProjectionSet['views'];
  readonly multiplicities: readonly (UmlModelIdentity & NativeMultiplicity)[];
  readonly sourceLimitations: readonly SemanticDiagnostic[];
  readonly diagnostics: readonly [];
  readonly work: NativeValidationWork;
  readonly fullModelValidation: false;
}
export interface NativeStaticValidationFailure {
  readonly format: 'inkstick.uml-static-validation';
  readonly version: 1;
  readonly status: 'malformed' | 'invalid' | 'unsupported' | 'inconclusive' | 'conflict';
  readonly diagnostics: readonly SemanticDiagnostic[];
  readonly work: NativeValidationWork;
  readonly fullModelValidation: false;
}
export type NativeStaticValidationReport =
  | NativeStaticValidationSuccess
  | NativeStaticValidationFailure;
export class NativeStaticValidationError extends SemanticDataError {
  readonly work: NativeValidationWork;
  constructor(diagnostics: readonly SemanticDiagnostic[], work: NativeValidationWork) {
    super(diagnostics);
    this.name = 'NativeStaticValidationError';
    this.work = work;
    Object.freeze(this);
  }
}
function issue(
  code: string,
  path: string,
  message: string,
  category: SemanticDiagnostic['category'] = 'malformed-transport',
): never {
  throw new SemanticDataError([
    {
      severity: 'error',
      category,
      code,
      path,
      message,
      hint: 'Use explicit native251 records and qualified selections;repair model,profile data and views in one transaction. No candidate was published.',
    },
  ]);
}
function budgetFor(input: NativeStaticValidationOptions): NativeValidationBudget {
  // Read the work limit from its own data descriptor before traversal.
  if (!input || typeof input !== 'object' || types.isProxy(input))
    issue('native-static-validation-options', '/options', 'Use passive validation options.');
  const d = Object.getOwnPropertyDescriptor(input, 'maxValidationSteps');
  if (d && !('value' in d))
    issue(
      'native-static-validation-options',
      '/options/maxValidationSteps',
      'A work allowance must be passive data.',
    );
  return new NativeValidationBudget(d?.value === undefined ? 1000000 : d.value);
}
function optionsFor(
  input: NativeStaticValidationOptions,
  budget: NativeValidationBudget,
): NativeStaticValidationOptions {
  const raw = readNativeValidationData(input, budget),
    parsed = optionSchema.safeParse(raw);
  if (!parsed.success)
    issue('native-static-validation-options', '/options', parsed.error.message);
  const value = parsed.data!,
    seen = new Set<string>();
  for (const row of value.selections ?? []) {
    if (seen.has(row.view))
      issue(
        'native-static-selection-duplicate',
        '/options/selections',
        'Each workspace view may be selected only once.',
      );
    seen.add(row.view);
  }
  return immutableData({
    ...value,
    ...(value.profileDisplay === undefined
      ? {}
      : { profileDisplay: parseNativeProfileDisplay(value.profileDisplay) }),
  }) as NativeStaticValidationOptions;
}
function modelDiagnostics(error: unknown): never {
  if (!(error instanceof SemanticDataError)) throw error;
  throw new SemanticDataError(
    error.diagnostics.map((d) => ({
      ...d,
      path:
        d.path.startsWith('/model') || d.path.startsWith('/options')
          ? d.path
          : '/model' + d.path,
    })),
  );
}
interface Prepared {
  readonly options: NativeStaticValidationOptions;
  readonly bound: SemanticWorkspaceBindings;
  readonly report: NativeStaticValidationSuccess;
}
function prepare(
  input: unknown,
  options: NativeStaticValidationOptions,
  budget: NativeValidationBudget,
): Prepared {
  const opts = optionsFor(options, budget),
    raw = readNativeValidationData(input, budget, { sourceName: opts.sourceName }),
    workspace = parseUmlWorkspaceJson(raw);
  if (workspace.model.umlVersion !== '2.5.1')
    issue(
      'native-static-validation-version',
      '/model/umlVersion',
      'Selected static validation requires explicit UML2.5.1.',
      'unsupported-capability',
    );
  budget.spend(1, 'catalog');
  const catalog = getUmlMetamodelCatalog('2.5.1');
  // Fixed pinned metadata preparation has the same logical cost on a cold or warm cache.
  budget.spend(catalog.definitions().length, 'catalog');
  const consumeWork = budget.consumer(),
    bound = new SemanticWorkspaceBindings(workspace, { ...opts, consumeWork }),
    model = bound.document.model;
  const multiplicities: (UmlModelIdentity & NativeMultiplicity)[] = [];
  try {
    const bounds = new NativeMultiplicityIndex(model, { consumeWork }),
      redefining: UmlModelIdentity[] = [];
    let profiles = false,
      applications = false;
    for (const r of model.resources)
      for (const e of r.elements) {
        consumeWork();
        const id = { resource: r.uri, ref: e.id };
        if (catalog.isSubtypeOf(e.metaclass, 'MultiplicityElement'))
          multiplicities.push({ ...id, ...bounds.multiplicity(id) });
        if (
          (catalog.isSubtypeOf(e.metaclass, 'Property') ||
            catalog.isSubtypeOf(e.metaclass, 'Operation')) &&
          bound.relations().referenceSet(id, 'redefinedElement').length
        )
          redefining.push(id);
        profiles ||= e.metaclass === 'Profile';
        applications ||= e.metaclass === 'ProfileApplication';
      }
    if (redefining.length) {
      const report = new NativeRedefinitionIndex(bound.relations(), {
        maxSteps: opts.maxClassifierSteps,
        consumeIndexWork: consumeWork,
      }).inspectReferences(redefining);
      if (report.diagnostics.length) throw new SemanticDataError(report.diagnostics);
    }
    if (model.profileData || applications) {
      if (!model.profileData)
        issue(
          'profile-carrier-required',
          '/profileData',
          'Native ProfileApplications require explicit versioned definition bindings.',
          'invalid-model',
        );
      new NativeProfileApplicationIndex(model, {
        maxSteps: opts.maxClassifierSteps,
        maxReferenceFacts: opts.maxReferenceFacts,
        completeApplications: true,
        consumeIndexWork: consumeWork,
      }).assertApplications();
    } else if (profiles) {
      // UML 2.5.1 §12.3.4 uses qualified Profile roles. Definitions
      // without an application carrier are checked in expanded mode.
      new NativeProfileIndex(model, {
        expandedProfiles: true,
        maxSteps: opts.maxClassifierSteps,
        maxReferenceFacts: opts.maxReferenceFacts,
        consumeIndexWork: consumeWork,
      }).assertProfiles();
    }
  } catch (error) {
    modelDiagnostics(error);
  }
  let projectionUsed = 0;
  const work = {
    limit: opts.maxViewSteps ?? 100000,
    get used() {
      return projectionUsed;
    },
    set used(next: number) {
      budget.spend(next - projectionUsed, 'projection');
      projectionUsed = next;
    },
  };
  const selections = opts.selections ?? [];
  const projected = selections.length
    ? projectBoundNativeStaticViews(
        bound,
        {
          selections,
          maxViewSteps: opts.maxViewSteps,
          maxReferenceFacts: opts.maxReferenceFacts,
          maxClassifierSteps: opts.maxClassifierSteps,
          maxTemplateBindings: opts.maxTemplateBindings,
          seed: opts.seed,
          profileDisplay: opts.profileDisplay,
        },
        work,
      )
    : undefined;
  return {
    options: opts,
    bound,
    report: immutableData({
      format: 'inkstick.uml-static-validation',
      version: 1,
      status: 'pass-selected-facets',
      facets,
      workspace: bound.document,
      views: projected?.views ?? [],
      multiplicities,
      sourceLimitations: projected?.sourceLimitations ?? [],
      diagnostics: [],
      work: budget.snapshot(),
      fullModelValidation: false,
    }),
  };
}
function diagnostics(error: unknown): readonly SemanticDiagnostic[] {
  if (error instanceof NativeValidationWorkLimitError) return [error.diagnostic];
  if (error instanceof SemanticDataError) return error.diagnostics;
  throw error;
}
function status(ds: readonly SemanticDiagnostic[]): NativeStaticValidationFailure['status'] {
  if (ds.some((d) => d.category === 'malformed-transport')) return 'malformed';
  if (ds.some((d) => d.category === 'invalid-model' || d.category === 'unresolved-resource'))
    return 'invalid';
  if (ds.some((d) => d.category === 'edit-conflict')) return 'conflict';
  if (ds.some((d) => d.category === 'inconclusive')) return 'inconclusive';
  return 'unsupported';
}
/** Report selected native static facets under one explicit validation budget. */
export function inspectNativeStaticWorkspace(
  input: unknown,
  options: NativeStaticValidationOptions = {},
): NativeStaticValidationReport {
  let budget = new NativeValidationBudget();
  try {
    budget = budgetFor(options);
    return prepare(input, options, budget).report;
  } catch (error) {
    const ds = diagnostics(error);
    return immutableData({
      format: 'inkstick.uml-static-validation',
      version: 1,
      status: status(ds),
      diagnostics: ds,
      work: budget.snapshot(),
      fullModelValidation: false,
    });
  }
}
function required(
  input: unknown,
  options: NativeStaticValidationOptions,
  budget: NativeValidationBudget,
): Prepared {
  try {
    return prepare(input, options, budget);
  } catch (error) {
    throw new NativeStaticValidationError(diagnostics(error), budget.snapshot());
  }
}
/** Stage and validate each candidate under a fresh shared request budget. */
export class NativeValidatedWorkspaceRepository {
  readonly options: NativeStaticValidationOptions;
  readonly capabilities = immutableData({
    atomicModelViewsProfiles: true,
    completeProfileApplications: true,
    sharedRequestValidationWork: true,
    selectedBehavioralViews: ['activity', 'state', 'sequence', 'timing'],
    fullModelValidation: false,
  } as const);
  #prepared: Prepared;
  #revision = 0;
  constructor(input: unknown, options: NativeStaticValidationOptions = {}) {
    const budget = budgetFor(options);
    this.#prepared = required(input, options, budget);
    this.options = this.#prepared.options;
    Object.freeze(this);
  }
  get revision() {
    return this.#revision;
  }
  snapshot() {
    return this.#prepared.report.workspace;
  }
  bindings() {
    return this.#prepared.bound;
  }
  inspection() {
    return this.#prepared.report;
  }
  beginTransaction() {
    const budget = budgetFor(this.options),
      revision = this.#revision;
    return new SemanticWorkspaceTransaction(
      this.snapshot(),
      revision,
      (candidate, baseRevision) => {
        if (baseRevision !== this.#revision)
          issue(
            'stale-transaction',
            '',
            'The validated workspace transaction has a stale revision.',
            'edit-conflict',
          );
        if (this.snapshot().model.profileData && !candidate.model.profileData)
          issue(
            'profile-carrier-removal',
            '/model/profileData',
            'Remove applications explicitly and retain the versioned profile carrier.',
            'edit-conflict',
          );
        const prepared = required(candidate, this.options, budget);
        this.#prepared = prepared;
        this.#revision++;
        return prepared.report.workspace;
      },
      budget.consumer(),
    );
  }
}
