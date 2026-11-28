import type { NativeProfileDisplay } from './profile-captions.js';
import { getUmlMetamodelCatalog } from './catalog.js';
import { nativeDefault } from './defaults.js';
import { SemanticWorkspaceBindings, type UmlModelWorkspace } from './workspace.js';
import {
  SemanticDataError,
  SemanticReferenceIndex,
  semanticResourceUriSchema,
  type SemanticDiagnostic,
  type UmlModelElement,
} from './resources.js';
import type { UmlModelIdentity } from './ownership.js';
import type { GraphDiagram } from '../model.js';
import { z } from 'zod';

export interface NativeStateViewOptions {
  readonly profileDisplay?: NativeProfileDisplay;
  readonly stateMachine: UmlModelIdentity;
  readonly direction?: GraphDiagram['direction'];
  readonly theme?: GraphDiagram['theme'];
  readonly seed?: number;
  readonly regionLayout?: 'stacked' | 'side-by-side';
  readonly maxStateSteps?: number;
  readonly maxReferenceFacts?: number;
}
export interface NativeStateViewWork {
  used: number;
  limit: number;
}
export const stateIdentityKey = (id: UmlModelIdentity) => JSON.stringify([id.resource, id.ref]);
export const statePresentationId = (id: string) =>
  'state_' +
  Array.from({ length: id.length }, (_, i) => id.charCodeAt(i).toString(16).padStart(4, '0')).join('');
const identitySchema = z.strictObject({
  resource: semanticResourceUriSchema,
  ref: z.string().min(1),
});
/** One bounded native context for the selected static State view. */
export class NativeStateViewContext {
  readonly bound: SemanticWorkspaceBindings;
  readonly catalog: ReturnType<typeof getUmlMetamodelCatalog>;
  readonly references: SemanticReferenceIndex;
  readonly maxSteps: number;
  readonly options: NativeStateViewOptions;
  readonly work: NativeStateViewWork;
  #paths = new Map<string, string>();
  constructor(
    workspace: UmlModelWorkspace,
    options: NativeStateViewOptions,
    trusted?: { bound: SemanticWorkspaceBindings; work: NativeStateViewWork },
  ) {
    if (!options || !identitySchema.safeParse(options.stateMachine).success)
      throw new SemanticDataError([
        {
          severity: 'error',
          category: 'malformed-transport',
          code: 'native-state-options',
          path: '/options/stateMachine',
          message: 'Select one explicit qualified StateMachine identity.',
          hint: 'Use stateMachine:{resource,ref};names and view order never select a machine.',
        },
      ]);
    this.options = options;
    this.maxSteps = options.maxStateSteps ?? 100000;
    this.work = trusted?.work ?? { used: 0, limit: this.maxSteps };
    if (!Number.isSafeInteger(this.maxSteps) || this.maxSteps < 1)
      throw new SemanticDataError([
        {
          severity: 'error',
          category: 'malformed-transport',
          code: 'native-state-options',
          path: '/options/maxStateSteps',
          message: 'maxStateSteps must be a positive safe integer.',
          hint: 'Use the finite100000default or an explicit positive safe-integer shared limit.',
        },
      ]);
    if (options.regionLayout !== undefined && !['stacked', 'side-by-side'].includes(options.regionLayout))
      this.fail(
        options.stateMachine,
        'regionLayout',
        'native-state-options',
        'Select stacked or side-by-side Region presentation.',
        'malformed-transport',
      );
    if (workspace.model.umlVersion !== '2.5.1')
      this.fail(
        options.stateMachine,
        'umlVersion',
        'native-state-view-version',
        'Native StateMachine projection requires explicit UML2.5.1.',
        'unsupported-capability',
      );
    this.bound =
      trusted?.bound ??
      new SemanticWorkspaceBindings(workspace, {
        maxReferenceFacts: options.maxReferenceFacts,
        maxClassifierSteps: this.maxSteps,
      });
    this.catalog = getUmlMetamodelCatalog(this.bound.document.model.umlVersion);
    this.references = new SemanticReferenceIndex(this.bound.document.model);
    for (const [ri, r] of this.bound.document.model.resources.entries())
      for (const [ei, e] of r.elements.entries()) {
        this.spend();
        this.#paths.set(
          stateIdentityKey({ resource: r.uri, ref: e.id }),
          `/model/resources/${ri}/elements/${ei}`,
        );
      }
  }
  spend(amount = 1) {
    if ((this.work.used += amount) > this.work.limit)
      this.fail(
        this.options.stateMachine,
        'maxStateSteps',
        'native-state-view-budget',
        'The shared StateMachine projection budget was exhausted.',
        'inconclusive',
      );
  }
  fail(
    id: UmlModelIdentity,
    field: string,
    code: string,
    message: string,
    category: SemanticDiagnostic['category'] = 'invalid-model',
  ): never {
    throw new SemanticDataError([
      {
        severity: 'error',
        category,
        code,
        path:
          (this.#paths.get(stateIdentityKey(id)) ?? '/stateMachine') + (field ? '/properties/' + field : ''),
        resourceUri: id.resource,
        elementId: id.ref,
        message,
        hint:
          category === 'inconclusive'
            ? 'Increase maxStateSteps or supply the missing explicit native/literal facts;no partial projection was returned.'
            : 'Repair the selected native owner,Region,endpoint or passive caption;layout and names do not create semantic facts.',
      },
    ]);
  }
  node(id: UmlModelIdentity): UmlModelElement {
    this.spend();
    const r = this.references.resolve(id);
    if (!r.ok) throw new SemanticDataError([r.diagnostic]);
    return r.element;
  }
  refs(id: UmlModelIdentity, field: string) {
    this.spend();
    const values = this.bound.relations().referenceSet(id, field);
    this.spend(values.length);
    return values;
  }
  one(id: UmlModelIdentity, field: string, required = false) {
    const values = this.refs(id, field);
    if (values.length > 1 || (required && values.length !== 1))
      this.fail(
        id,
        field,
        'native-state-reference-cardinality',
        'Expected ' + (required ? 'one' : 'at most one') + ' actual ' + field + ' reference.',
      );
    return values[0];
  }
  scalar(id: UmlModelIdentity, field: string) {
    const n = this.node(id);
    return n.properties[field]?.[0] ?? nativeDefault(this.catalog.property(n.metaclass, field), this.catalog);
  }
  owner(id: UmlModelIdentity) {
    this.spend();
    return this.bound.ownership().ownerOf(id);
  }
  text(id: UmlModelIdentity, field: string, value: string) {
    this.spend(value.length + 1);
    if (value.length > 8000)
      this.fail(
        id,
        field,
        'native-state-caption-limit',
        'A passive StateMachine caption exceeds8000characters.',
        'inconclusive',
      );
    return value;
  }
  name(id: UmlModelIdentity) {
    const n = this.node(id),
      value = n.properties.name?.[0];
    return this.text(id, 'name', typeof value === 'string' ? value : id.ref);
  }
}
