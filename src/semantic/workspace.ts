import { nativeWorkConsumer } from './native-work.js';
import { timingViewDataSchema, type UmlTimingViewData } from './timing-view-data.js';
import { interactionViewDataSchema, type UmlInteractionViewData } from './interaction-view-data.js';
import { z } from 'zod';
import { getUmlMetamodelCatalog } from './catalog.js';
import { immutableData } from './immutable.js';
import { NativeOwnershipRepository, NativeOwnershipTransaction } from './native-repository.js';
import type { UmlModelIdentity } from './ownership.js';
import {
  parseUmlModelJson,
  readSemanticJson,
  semanticResourceUriSchema,
  SemanticDataError,
  SemanticReferenceIndex,
  type SemanticDiagnostic,
  type UmlModelDocument,
} from './resources.js';

export interface UmlAssociationEndSelector {
  readonly end: UmlModelIdentity;
  readonly occurrence: string;
}
export interface UmlViewOccurrence {
  readonly id: string;
  readonly element: UmlModelIdentity;
  readonly parent?: string;
  readonly hidden?: boolean;
  readonly associationEnds?: readonly [UmlAssociationEndSelector, UmlAssociationEndSelector];
  readonly associationEndBindings?: readonly UmlAssociationEndSelector[];
}
export interface UmlSemanticView {
  readonly id: string;
  readonly kind?: string;
  readonly title?: string;
  readonly occurrences: readonly UmlViewOccurrence[];
  readonly interactionView?: UmlInteractionViewData;
  readonly timingView?: UmlTimingViewData;
}
export interface UmlModelWorkspace {
  readonly format: 'inkstick.uml-workspace';
  readonly version: 1;
  readonly model: UmlModelDocument;
  readonly views: readonly UmlSemanticView[];
}
export interface UmlBindingProjection extends UmlViewOccurrence {
  readonly metaclass: string;
  readonly nativeName?: string;
  readonly effectiveHidden: boolean;
}

export const associationEndSelectorSchema = z.strictObject({
  end: z.strictObject({ resource: semanticResourceUriSchema, ref: z.string().min(1) }),
  occurrence: z.string().min(1),
});
export const associationEndsSchema = z.tuple([associationEndSelectorSchema, associationEndSelectorSchema]);
export const naryAssociationEndBindingsSchema = z.array(associationEndSelectorSchema).min(3);
const occurrenceSchema = z
  .strictObject({
    id: z.string().min(1),
    element: z.strictObject({ resource: semanticResourceUriSchema, ref: z.string().min(1) }),
    parent: z.string().min(1).optional(),
    hidden: z.boolean().optional(),
    associationEnds: associationEndsSchema.optional(),
    associationEndBindings: naryAssociationEndBindingsSchema.optional(),
  })
  .refine(
    (value) => !(value.associationEnds && value.associationEndBindings),
    'Use exactly one binary or n-ary selector field.',
  )
  .transform((value) => ({
    id: value.id,
    element: value.element,
    ...(value.parent === undefined ? {} : { parent: value.parent }),
    ...(value.hidden === undefined ? {} : { hidden: value.hidden }),
    ...(value.associationEnds === undefined ? {} : { associationEnds: value.associationEnds }),
    ...(value.associationEndBindings === undefined
      ? {}
      : { associationEndBindings: value.associationEndBindings }),
  }));
const viewSchema = z
  .strictObject({
    id: z.string().min(1),
    kind: z.string().min(1).optional(),
    title: z.string().optional(),
    occurrences: z.array(occurrenceSchema),
    interactionView: interactionViewDataSchema.optional(),
    timingView: timingViewDataSchema.optional(),
  })
  .refine(
    (value) => !value.interactionView || ['sequence', 'timing'].includes(value.kind ?? ''),
    'interactionView requires kind:sequence or kind:timing.',
  )
  .refine((value) => !value.timingView || value.kind === 'timing', 'timingView requires kind:timing.')
  .transform((value) => ({
    id: value.id,
    ...(value.kind === undefined ? {} : { kind: value.kind }),
    ...(value.title === undefined ? {} : { title: value.title }),
    occurrences: value.occurrences,
    ...(value.interactionView === undefined ? {} : { interactionView: value.interactionView }),
    ...(value.timingView === undefined ? {} : { timingView: value.timingView }),
  }));
const workspaceSchema = z.strictObject({
  format: z.literal('inkstick.uml-workspace'),
  version: z.literal(1),
  model: z.custom<UmlModelDocument>(
    (value) => !!value && typeof value === 'object' && !Array.isArray(value),
    'Use a canonical semantic model object.',
  ),
  views: z.array(viewSchema),
});
const escaped = (value: string | number) => String(value).replaceAll('~', '~0').replaceAll('/', '~1');
const issue = (
  code: string,
  message: string,
  path: string,
  hint: string,
  category: SemanticDiagnostic['category'] = 'malformed-transport',
): SemanticDiagnostic => ({ severity: 'error', category, code, message, path, hint });
function modelDiagnostic(error: unknown): never {
  if (!(error instanceof SemanticDataError)) throw error;
  throw new SemanticDataError(error.diagnostics.map((d) => ({ ...d, path: '/model' + d.path })));
}

/** Transport only. Bound/native workspace validation is a separate facet. */
export function parseUmlWorkspaceJson(
  input: unknown,
  options: { readonly sourceName?: string } = {},
): UmlModelWorkspace {
  const parsed = workspaceSchema.safeParse(readSemanticJson(input, options));
  if (!parsed.success)
    throw new SemanticDataError(
      parsed.error.issues.map((d) =>
        issue(
          'workspace-json-shape',
          d.message,
          '/' + d.path.map((p) => escaped(p as string | number)).join('/'),
          'Use the workspace shape;occurrences require explicit semantic identities and no coordinates.',
        ),
      ),
    );
  let model: UmlModelDocument;
  try {
    model = parseUmlModelJson(parsed.data.model, options);
  } catch (error) {
    modelDiagnostic(error);
  }
  const diagnostics: SemanticDiagnostic[] = [],
    views = new Set<string>();
  for (const [vi, view] of parsed.data.views.entries()) {
    if (views.has(view.id))
      diagnostics.push(
        issue(
          'duplicate-view-id',
          `View ID '${view.id}' is repeated.`,
          `/views/${vi}/id`,
          'Use unique view IDs;occurrence IDs are scoped within each view.',
        ),
      );
    views.add(view.id);
    const ids = new Set<string>();
    for (const [oi, occurrence] of view.occurrences.entries()) {
      if (ids.has(occurrence.id))
        diagnostics.push(
          issue(
            'duplicate-occurrence-id',
            `Occurrence ID '${occurrence.id}' is repeated in view '${view.id}'.`,
            `/views/${vi}/occurrences/${oi}/id`,
            'Use distinct occurrence IDs to share a semantic element within one view.',
          ),
        );
      ids.add(occurrence.id);
    }
  }
  if (diagnostics.length) throw new SemanticDataError(diagnostics);
  return immutableData({
    format: 'inkstick.uml-workspace',
    version: 1,
    model: model!,
    views: parsed.data.views,
  });
}
export function serializeUmlWorkspaceJson(workspace: UmlModelWorkspace): string {
  return JSON.stringify(parseUmlWorkspaceJson(workspace), null, 2) + '\n';
}

/**
 * Resolve view occurrences in their resource-qualified model.
 * The placement tree is independent of model ownership, as in UML 2.5.1 §B.2.2.
 */
export class SemanticWorkspaceBindings {
  readonly document: UmlModelWorkspace;
  readonly capabilities = immutableData({
    sharedIdentity: true,
    viewBindings: true,
    bindingProjections: true,
    diagramProjection: false,
    umlDiagramInterchange: false,
    fullModelValidation: false,
  } as const);
  #native: NativeOwnershipRepository;
  #references: SemanticReferenceIndex;
  #consumeWork?: () => void;
  #views = new Map<string, UmlSemanticView>();
  constructor(
    workspace: UmlModelWorkspace,
    options: {
      readonly maxReferenceFacts?: number;
      readonly maxClassifierSteps?: number;
      readonly maxTemplateBindings?: number;
      readonly consumeWork?: () => void;
    } = {},
  ) {
    this.#consumeWork = nativeWorkConsumer(options.consumeWork);
    const parsed = parseUmlWorkspaceJson(workspace);
    try {
      this.#native = new NativeOwnershipRepository(parsed.model, options);
    } catch (error) {
      modelDiagnostic(error);
    }
    this.document = immutableData({ ...parsed, model: this.#native!.snapshot() });
    this.#references = new SemanticReferenceIndex(this.document.model);
    const diagnostics: SemanticDiagnostic[] = [];
    for (const [vi, view] of this.document.views.entries()) {
      this.#consumeWork?.();
      this.#views.set(view.id, view);
      const occurrences = new Map(
        view.occurrences.map((o) => {
          this.#consumeWork?.();
          return [o.id, o] as const;
        }),
      );
      for (const [oi, occurrence] of view.occurrences.entries()) {
        this.#consumeWork?.();
        const path = `/views/${vi}/occurrences/${oi}`;
        const target = this.#references.resolve(occurrence.element, undefined, { path: path + '/element' });
        if (!target.ok) diagnostics.push(target.diagnostic);
        if (
          (occurrence.associationEnds !== undefined || occurrence.associationEndBindings !== undefined) &&
          target.ok
        ) {
          const relations = this.#native!.relations(),
            key = (id: UmlModelIdentity) => JSON.stringify([id.resource, id.ref]);
          const selectorField = occurrence.associationEndBindings
              ? 'associationEndBindings'
              : 'associationEnds',
            selectors = occurrence.associationEndBindings ?? occurrence.associationEnds!;
          const selectorIssue = (
            code: string,
            message: string,
            suffix: string,
            identity = occurrence.element,
          ) =>
            diagnostics.push({
              ...issue(
                code,
                message,
                path + '/' + selectorField + suffix,
                'Bind each real memberEnd exactly once to an occurrence of its Type in this same view;repair selectors and native edits in one transaction.',
                'invalid-model',
              ),
              resourceUri: identity.resource,
              elementId: identity.ref,
            });
          if (
            !getUmlMetamodelCatalog(this.document.model.umlVersion).isSubtypeOf(
              target.element.metaclass,
              'Association',
            )
          )
            selectorIssue(
              'association-selector-kind',
              'associationEnds requires a native Association occurrence.',
              '',
            );
          else {
            const members = new Set(relations.referenceSet(occurrence.element, 'memberEnd').map(key)),
              selected = new Set<string>();
            if (occurrence.associationEndBindings && (members.size < 3 || selectors.length !== members.size))
              selectorIssue(
                'association-selector-arity',
                'N-ary end bindings require exactly one selector for each of at least three real memberEnds.',
                '',
              );
            for (const [si, selector] of selectors.entries()) {
              this.#consumeWork?.();
              const suffix = '/' + si,
                endKey = key(selector.end),
                end = this.#references.resolve(selector.end, undefined, {
                  path: path + '/' + selectorField + suffix + '/end',
                });
              if (!end.ok) diagnostics.push(end.diagnostic);
              else if (!members.has(endKey))
                selectorIssue(
                  'association-selector-wrong-end',
                  'Selected Property is not a memberEnd of this Association.',
                  suffix + '/end',
                  selector.end,
                );
              if (selected.has(endKey))
                selectorIssue(
                  'association-selector-duplicate-end',
                  'The same memberEnd was selected twice.',
                  suffix + '/end',
                  selector.end,
                );
              selected.add(endKey);
              const node = occurrences.get(selector.occurrence);
              if (!node)
                selectorIssue(
                  'association-selector-occurrence-unresolved',
                  `Endpoint occurrence '${selector.occurrence}' does not exist in view '${view.id}'.`,
                  suffix + '/occurrence',
                  selector.end,
                );
              else if (end.ok) {
                const type = relations.referenceSet(selector.end, 'type')[0];
                if (!type || key(type) !== key(node.element))
                  selectorIssue(
                    'association-selector-type',
                    'Selected occurrence does not represent the exact memberEnd Type.',
                    suffix + '/occurrence',
                    selector.end,
                  );
              }
            }
            if (
              occurrence.associationEndBindings &&
              (selected.size !== members.size || [...members].some((id) => !selected.has(id)))
            )
              selectorIssue(
                'association-selector-coverage',
                'N-ary end bindings must cover every real memberEnd exactly once.',
                '',
              );
          }
        }
        if (occurrence.parent !== undefined && !occurrences.has(occurrence.parent))
          diagnostics.push(
            issue(
              'view-parent-unresolved',
              `Occurrence parent '${occurrence.parent}' does not exist in view '${view.id}'.`,
              path + '/parent',
              'Choose a parent occurrence in the same view;semantic ownership is independent.',
              'invalid-model',
            ),
          );
      }
      // Validate view-local parent chains separately from native composition.
      // A previously checked chain lets subsequent occurrences stop early.
      const done = new Set<string>();
      for (const start of occurrences.keys()) {
        this.#consumeWork?.();
        const chain = new Set<string>();
        let at: string | undefined = start;
        while (at !== undefined && occurrences.has(at) && !done.has(at)) {
          this.#consumeWork?.();
          if (chain.has(at)) {
            diagnostics.push(
              issue(
                'view-parent-cycle',
                `Visual containment in view '${view.id}' contains a cycle.`,
                `/views/${vi}/occurrences`,
                'Remove the cyclic visual parent link;this does not change semantic ownership.',
                'invalid-model',
              ),
            );
            break;
          }
          chain.add(at);
          at = occurrences.get(at)!.parent;
        }
        for (const id of chain) done.add(id);
      }
    }
    if (diagnostics.length) throw new SemanticDataError(diagnostics);
    Object.freeze(this);
  }
  ownership() {
    return this.#native.ownership();
  }
  relations() {
    return this.#native.relations();
  }
  classifiers() {
    return this.#native.classifiers();
  }
  templates() {
    return this.#native.templates();
  }
  view(id: string): UmlSemanticView {
    this.#consumeWork?.();
    const view = this.#views.get(id);
    if (!view)
      throw new SemanticDataError([
        issue(
          'view-not-found',
          `View '${id}' is not present.`,
          '/views',
          'Choose an existing view ID.',
          'invalid-model',
        ),
      ]);
    return view;
  }
  projectBindings(viewId: string): readonly UmlBindingProjection[] {
    const view = this.view(viewId),
      occurrences = new Map(
        view.occurrences.map((o) => {
          this.#consumeWork?.();
          return [o.id, o] as const;
        }),
      ),
      hidden = new Map<string, boolean>();
    for (const occurrence of view.occurrences) {
      this.#consumeWork?.();
      const chain: UmlViewOccurrence[] = [];
      let at: UmlViewOccurrence | undefined = occurrence;
      while (at && !hidden.has(at.id)) {
        this.#consumeWork?.();
        chain.push(at);
        at = at.parent === undefined ? undefined : occurrences.get(at.parent);
      }
      let concealed = at === undefined ? false : hidden.get(at.id)!;
      for (let i = chain.length - 1; i >= 0; i--) {
        this.#consumeWork?.();
        concealed = concealed || chain[i]!.hidden === true;
        hidden.set(chain[i]!.id, concealed);
      }
    }
    return immutableData(
      view.occurrences.map((occurrence) => {
        this.#consumeWork?.();
        const resolved = this.#references.resolve(occurrence.element);
        if (!resolved.ok) throw new SemanticDataError([resolved.diagnostic]);
        const name = resolved.element.properties.name?.[0];
        return {
          ...occurrence,
          metaclass: resolved.element.metaclass,
          ...(typeof name === 'string' ? { nativeName: name } : {}),
          effectiveHidden: hidden.get(occurrence.id)!,
        };
      }),
    );
  }
}

type Install = (workspace: UmlModelWorkspace, revision: number) => UmlModelWorkspace;
export class SemanticWorkspaceRepository {
  readonly capabilities = immutableData({
    atomicModelAndViews: true,
    sharedIdentity: true,
    bindingProjections: true,
    diagramProjection: false,
    fullModelValidation: false,
  } as const);
  readonly maxReferenceFacts: number;
  readonly maxClassifierSteps: number;
  readonly maxTemplateBindings: number;
  #bindings: SemanticWorkspaceBindings;
  #consumeWork?: () => void;
  #revision = 0;
  constructor(
    workspace: UmlModelWorkspace,
    options: {
      readonly maxReferenceFacts?: number;
      readonly maxClassifierSteps?: number;
      readonly maxTemplateBindings?: number;
      readonly consumeWork?: () => void;
    } = {},
  ) {
    this.#consumeWork = nativeWorkConsumer(options.consumeWork);
    this.maxReferenceFacts = options.maxReferenceFacts ?? 100000;
    this.maxClassifierSteps = options.maxClassifierSteps ?? 100000;
    this.maxTemplateBindings = options.maxTemplateBindings ?? 64;
    this.#bindings = new SemanticWorkspaceBindings(workspace, options);
    Object.freeze(this);
  }
  get revision(): number {
    return this.#revision;
  }
  snapshot(): UmlModelWorkspace {
    return this.#bindings.document;
  }
  bindings(): SemanticWorkspaceBindings {
    return this.#bindings;
  }
  #install(workspace: UmlModelWorkspace, revision: number): UmlModelWorkspace {
    if (revision !== this.#revision)
      throw new SemanticDataError([
        issue(
          'stale-transaction',
          `Workspace revision ${revision} differs from current revision ${this.#revision}.`,
          '',
          'Start from the current immutable workspace snapshot;no staged changes were published.',
          'edit-conflict',
        ),
      ]);
    if (this.snapshot().model.profileData && !workspace.model.profileData)
      throw new SemanticDataError([
        issue(
          'profile-carrier-removal',
          'An active profile carrier cannot be removed through raw workspace replacement.',
          '/model/profileData',
          'Explicitly remove applications and retain the versioned empty carrier; no model or view changes were published.',
          'edit-conflict',
        ),
      ]);
    const bindings = new SemanticWorkspaceBindings(workspace, {
      maxReferenceFacts: this.maxReferenceFacts,
      maxClassifierSteps: this.maxClassifierSteps,
      maxTemplateBindings: this.maxTemplateBindings,
      consumeWork: this.#consumeWork,
    });
    this.#bindings = bindings;
    this.#revision++;
    return bindings.document;
  }
  beginTransaction(): SemanticWorkspaceTransaction {
    return new SemanticWorkspaceTransaction(
      this.snapshot(),
      this.#revision,
      (candidate, revision) => this.#install(candidate, revision),
      this.#consumeWork,
    );
  }
}

/**
 * Publish staged views through the native model transaction's install hook.
 * Validate both parts before updating the repository revision.
 */
export class SemanticWorkspaceTransaction {
  readonly model: NativeOwnershipTransaction;
  #consumeWork?: () => void;
  #views = new Map<string, UmlSemanticView>();
  #published: UmlModelWorkspace | undefined;
  constructor(workspace: UmlModelWorkspace, revision: number, install: Install, consumeWork?: () => void) {
    this.#consumeWork = nativeWorkConsumer(consumeWork);
    for (const view of workspace.views) {
      this.#consumeWork?.();
      this.#views.set(view.id, view);
    }
    this.model = new NativeOwnershipTransaction(
      workspace.model,
      revision,
      getUmlMetamodelCatalog(workspace.model.umlVersion),
      (model, base) => {
        const published = install(
          { format: 'inkstick.uml-workspace', version: 1, model, views: [...this.#views.values()] },
          base,
        );
        this.#published = published;
        return published.model;
      },
      undefined,
      this.#consumeWork,
    );
    Object.freeze(this);
  }
  get state(): string {
    return this.model.state;
  }
  #active(): void {
    if (this.state !== 'active')
      throw new SemanticDataError([
        issue(
          'transaction-closed',
          `Workspace transaction is ${this.state}.`,
          '',
          'Start a fresh transaction.',
          'edit-conflict',
        ),
      ]);
  }
  #view(id: string): UmlSemanticView {
    this.#active();
    this.#consumeWork?.();
    const view = this.#views.get(id);
    if (!view)
      throw new SemanticDataError([
        issue(
          'view-not-found',
          `View '${id}' is not staged.`,
          '/views',
          'Create the view before editing occurrences.',
          'edit-conflict',
        ),
      ]);
    return view;
  }
  #occurrence(view: UmlSemanticView, id: string): UmlViewOccurrence {
    this.#consumeWork?.();
    const occurrence = view.occurrences.find((o) => {
      this.#consumeWork?.();
      return o.id === id;
    });
    if (!occurrence)
      throw new SemanticDataError([
        issue(
          'occurrence-not-found',
          `Occurrence '${id}' is not in view '${view.id}'.`,
          '/views',
          'Use an occurrence in this view.',
          'edit-conflict',
        ),
      ]);
    return occurrence;
  }
  #parsedView(view: UmlSemanticView): UmlSemanticView {
    const parsed = parseUmlWorkspaceJson({
      format: 'inkstick.uml-workspace',
      version: 1,
      model: this.model.stagedSnapshot(),
      views: [view],
    }).views[0]!;
    for (const _ of parsed.occurrences) this.#consumeWork?.();
    return parsed;
  }
  createView(view: UmlSemanticView): this {
    this.#active();
    if (this.#views.has(view.id))
      throw new SemanticDataError([
        issue(
          'view-already-exists',
          `View '${view.id}' already exists.`,
          '/views',
          'Use replaceView explicitly to replace data.',
          'edit-conflict',
        ),
      ]);
    const parsed = this.#parsedView(view);
    this.#views.set(parsed.id, parsed);
    return this;
  }
  replaceView(view: UmlSemanticView): this {
    this.#view(view.id);
    const parsed = this.#parsedView(view);
    this.#views.set(parsed.id, parsed);
    return this;
  }
  removeView(id: string): this {
    this.#view(id);
    this.#views.delete(id);
    return this;
  }
  createOccurrence(viewId: string, occurrence: UmlViewOccurrence): this {
    const view = this.#view(viewId);
    if (
      view.occurrences.some((o) => {
        this.#consumeWork?.();
        return o.id === occurrence.id;
      })
    )
      throw new SemanticDataError([
        issue(
          'occurrence-already-exists',
          `Occurrence '${occurrence.id}' already exists in view '${viewId}'.`,
          '/views',
          'Choose another occurrence ID;semantic elements may be shared.',
          'edit-conflict',
        ),
      ]);
    return this.replaceView({ ...view, occurrences: [...view.occurrences, occurrence] });
  }
  removeOccurrence(viewId: string, id: string): this {
    const view = this.#view(viewId);
    this.#occurrence(view, id);
    return this.replaceView({
      ...view,
      occurrences: view.occurrences.filter((o) => {
        this.#consumeWork?.();
        return o.id !== id;
      }),
    });
  }
  setOccurrenceParent(viewId: string, id: string, parent: string | undefined): this {
    const view = this.#view(viewId);
    this.#occurrence(view, id);
    return this.replaceView({
      ...view,
      occurrences: view.occurrences.map((o) => {
        this.#consumeWork?.();
        if (o.id !== id) return o;
        const { parent: _, ...rest } = o;
        return { ...rest, ...(parent === undefined ? {} : { parent }) };
      }),
    });
  }
  setOccurrenceHidden(viewId: string, id: string, hidden: boolean | undefined): this {
    const view = this.#view(viewId);
    this.#occurrence(view, id);
    return this.replaceView({
      ...view,
      occurrences: view.occurrences.map((o) => {
        this.#consumeWork?.();
        if (o.id !== id) return o;
        const { hidden: _, ...rest } = o;
        return { ...rest, ...(hidden === undefined ? {} : { hidden }) };
      }),
    });
  }
  stagedWorkspace(): UmlModelWorkspace {
    this.#active();
    this.#consumeWork?.();
    return parseUmlWorkspaceJson({
      format: 'inkstick.uml-workspace',
      version: 1,
      model: this.model.stagedSnapshot(),
      views: [...this.#views.values()],
    });
  }
  commit(): UmlModelWorkspace {
    this.model.commit();
    return this.#published!;
  }
  abort(): void {
    this.model.abort();
    this.#views.clear();
  }
}
