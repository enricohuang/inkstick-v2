import { z } from 'zod';
import {
  SemanticDataError,
  SemanticReferenceIndex,
  type SemanticDiagnostic,
  type UmlModelElement,
} from './resources.js';
import type { UmlModelIdentity } from './ownership.js';
import type { SemanticWorkspaceBindings, UmlBindingProjection } from './workspace.js';
import type { DiagramEdge } from '../model.js';
import type { NativeRelationshipBinding } from './project-class.js';

export const nativeInterfaceViewOptionsSchema = z.strictObject({
  showInterfaces: z
    .boolean()
    .optional()
    .describe(
      'Opt-in explicitly authored native251 rectangular Interfaces and InterfaceRealizations; default false.',
    )
    .meta({ default: false }),
  maxInterfaceSteps: z
    .number()
    .int()
    .min(1)
    .max(Number.MAX_SAFE_INTEGER)
    .optional()
    .describe('Shared selected Interface/feature-rule/binding/relation work; default100000.')
    .meta({ default: 100000 }),
});
export function parseNativeInterfaceViewOptions(input: unknown): {
  readonly showInterfaces: boolean;
  readonly maxInterfaceSteps: number;
} {
  const hint = 'Use showInterfaces:boolean and maxInterfaceSteps as a positive safe integer (default100000).';
  if (!input || typeof input !== 'object' || Array.isArray(input))
    throw new SemanticDataError([
      {
        severity: 'error',
        category: 'malformed-transport',
        code: 'native-interface-view-options',
        path: '/options',
        message: 'Native Class view options must be an object.',
        hint,
      },
    ]);
  const { showInterfaces, maxInterfaceSteps } = input as Record<string, unknown>,
    p = nativeInterfaceViewOptionsSchema.safeParse({ showInterfaces, maxInterfaceSteps });
  if (!p.success)
    throw new SemanticDataError(
      p.error.issues.map((i) => ({
        severity: 'error',
        category: 'malformed-transport',
        code: 'native-interface-view-options',
        path: '/options/' + i.path.join('/'),
        message: i.message,
        hint,
      })),
    );
  return {
    showInterfaces: p.data.showInterfaces === true,
    maxInterfaceSteps: p.data.maxInterfaceSteps ?? 100000,
  };
}
export interface NativeInterfaceBinding {
  readonly presentationId: string;
  readonly occurrenceId: string;
  readonly interface: UmlModelIdentity;
  /** Canonical identity order for a native set,not an inherited/row sequence. */
  readonly features: readonly UmlModelIdentity[];
  readonly keyword: 'interface';
  readonly visibilityRule: 'Interface-visibility';
  readonly featureScope: 'native-feature';
  readonly status: 'pass-facet';
  readonly fullInterfaceValidation: false;
}
export interface NativeInterfaceRealizationBinding extends NativeRelationshipBinding {
  readonly implementingClassifier: UmlModelIdentity;
  readonly contract: UmlModelIdentity;
  readonly owner: UmlModelIdentity;
  readonly implementingOccurrenceId: string;
  readonly contractOccurrenceId: string;
}
const key = (id: UmlModelIdentity) => JSON.stringify([id.resource, id.ref]);
/** Selected native Interface source facet. Never changes repository admission. */
export class NativeInterfaceViews {
  readonly bindings: NativeInterfaceBinding[] = [];
  readonly realizations: NativeInterfaceRealizationBinding[] = [];
  #references: SemanticReferenceIndex;
  #paths = new Map<string, string>();
  #features = new Map<string, readonly UmlModelIdentity[]>();
  #steps = 0;
  constructor(
    readonly bound: SemanticWorkspaceBindings,
    readonly maxSteps: number,
  ) {
    this.#references = new SemanticReferenceIndex(bound.document.model);
    for (const [ri, r] of bound.document.model.resources.entries())
      for (const [ei, e] of r.elements.entries())
        this.#paths.set(key({ resource: r.uri, ref: e.id }), `/model/resources/${ri}/elements/${ei}`);
  }
  spend(amount = 1): void {
    this.#steps += amount;
    if (this.#steps > this.maxSteps)
      throw new SemanticDataError([
        {
          severity: 'error',
          category: 'inconclusive',
          code: 'native-interface-view-budget',
          path: '/options/maxInterfaceSteps',
          message: `Interface projection exhausted its shared ${this.maxSteps}-step budget.`,
          hint: 'Increase maxInterfaceSteps or select fewer Interface/feature/relationship bindings;no partial artifact bundle is returned.',
        },
      ]);
  }
  fail(
    id: UmlModelIdentity,
    field: string,
    code: string,
    message: string,
    category: SemanticDiagnostic['category'] = 'unsupported-capability',
    relatedElements: readonly UmlModelIdentity[] = [],
  ): never {
    throw new SemanticDataError([
      {
        severity: 'error',
        category,
        code,
        message,
        path: (this.#paths.get(key(id)) ?? '/model') + (field ? '/properties/' + field : ''),
        resourceUri: id.resource,
        elementId: id.ref,
        ...(relatedElements.length ? { relatedElements } : {}),
        hint:
          category === 'invalid-model'
            ? 'Repair the identified native Feature/role facts. Interface features require explicit public visibility;compartment hiding does not change membership and no public default is invented.'
            : category === 'inconclusive'
              ? 'Supply complete native feature/order/endpoint facts or increase the declared work budget;an unavailable closure is not an empty valid set.'
              : 'Use the declared native251 rectangular Interface subset;excluded notation and passive bodies stay preserved in the model.',
      },
    ]);
  }
  node(id: UmlModelIdentity): UmlModelElement {
    this.spend();
    const r = this.#references.resolve(id);
    if (!r.ok) throw new SemanticDataError([r.diagnostic]);
    return r.element;
  }
  references(id: UmlModelIdentity, field: string): readonly UmlModelIdentity[] {
    this.spend();
    const values = this.bound.relations().referenceSet(id, field);
    this.spend(values.length);
    return values;
  }
  // UML 2.5.1 §10.5.5.5 constrains native Feature ownership, so hiding a row
  // does not exempt its Feature from the public-visibility check.
  select(occurrence: UmlBindingProjection): void {
    this.source(occurrence.element);
  }
  source(id: UmlModelIdentity): void {
    this.spend();
    if (this.#features.has(key(id))) return;
    const element = this.node(id);
    if (element.metaclass !== 'Interface')
      this.fail(id, '', 'native-interface-kind-unsupported', 'Only exact Interface has this source facet.');
    let features: readonly UmlModelIdentity[];
    try {
      features = this.references(id, 'feature');
    } catch (error) {
      if (!(error instanceof SemanticDataError)) throw error;
      if (error.diagnostics.some((d) => d.code === 'native-interface-view-budget')) throw error;
      if (
        error.diagnostics.every(
          (d) => d.category === 'unsupported-capability' || d.category === 'inconclusive',
        )
      )
        this.fail(
          id,
          'feature',
          'native-interface-feature-inconclusive',
          'Complete native Interface.feature membership is unavailable: ' +
            error.diagnostics.map((d) => d.code).join(', ') +
            '.',
          'inconclusive',
        );
      throw error;
    }
    for (const feature of features) {
      const f = this.node(feature);
      this.spend();
      if (f.properties.visibility?.[0] !== 'public')
        this.fail(
          feature,
          'visibility',
          'Interface-visibility',
          `Interface ${id.resource}#${id.ref} requires public visibility on Feature ${feature.resource}#${feature.ref};${f.properties.visibility?.[0] === undefined ? 'missing visibility has no native default' : 'the stored visibility is ' + f.properties.visibility[0]}.`,
          'invalid-model',
          [id],
        );
    }
    this.#features.set(
      key(id),
      [...features].sort((a, b) => (key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0)),
    );
  }
  bind(occurrence: UmlBindingProjection, presentationId: string, templates = false): void {
    const element = this.node(occurrence.element);
    for (const field of ['ownedTemplateSignature', 'templateBinding', 'redefinedInterface'])
      if (this.references(occurrence.element, field).length && (!templates || field === 'redefinedInterface'))
        this.fail(
          occurrence.element,
          field,
          'native-interface-header-unsupported',
          `Selected Interface ${field} header notation is outside this view subset.`,
        );
    const name = String(element.properties.name?.[0] ?? '');
    this.spend(name.length + 1);
    if (name.length > 8000)
      this.fail(
        occurrence.element,
        'name',
        'native-interface-character-limit',
        'An Interface name exceeds the existing8000character presentation bound.',
        'inconclusive',
      );
    const features = this.#features.get(key(occurrence.element));
    if (!features)
      this.fail(
        occurrence.element,
        'feature',
        'native-interface-feature-inconclusive',
        'Interface source facet was not established.',
        'inconclusive',
      );
    this.bindings.push({
      presentationId,
      occurrenceId: occurrence.id,
      interface: occurrence.element,
      features,
      keyword: 'interface',
      visibilityRule: 'Interface-visibility',
      featureScope: 'native-feature',
      status: 'pass-facet',
      fullInterfaceValidation: false,
    });
  }
  members(count: number): void {
    this.spend(count);
  }
  realization(
    occurrence: UmlBindingProjection,
    visible: readonly UmlBindingProjection[],
    presentation: (id: string) => string,
  ): { readonly edge: DiagramEdge; readonly binding: NativeInterfaceRealizationBinding } {
    const id = occurrence.element;
    this.spend();
    if (occurrence.parent !== undefined)
      this.fail(
        id,
        '',
        'native-interface-realization-parent-unsupported',
        'InterfaceRealization visual parents are not projected.',
      );
    // UML 2.5.1 §§10.4.3 and 10.5.6.4 give InterfaceRealization a typed implementer and
    // contract. Require the complete directed closure to agree with both.
    const implementers = this.references(id, 'implementingClassifier'),
      contracts = this.references(id, 'contract');
    if (implementers.length !== 1 || contracts.length !== 1)
      this.fail(
        id,
        'contract',
        'native-interface-realization-role-invalid',
        'InterfaceRealization requires one native implementingClassifier and one contract.',
        'invalid-model',
      );
    const implementingClassifier = implementers[0]!,
      contract = contracts[0]!;
    if (this.node(implementingClassifier).metaclass !== 'Class')
      this.fail(
        id,
        'implementingClassifier',
        'native-interface-realization-implementer-unsupported',
        'This projection requires an exact Class implementer.',
        'unsupported-capability',
        [implementingClassifier],
      );
    if (this.node(contract).metaclass !== 'Interface')
      this.fail(
        id,
        'contract',
        'native-interface-realization-contract-invalid',
        'This projection requires an exact Interface contract.',
        'invalid-model',
        [contract],
      );
    this.spend();
    const owner = this.bound.ownership().ownerOf(id);
    if (!owner || key(owner) !== key(implementingClassifier))
      this.fail(
        id,
        'implementingClassifier',
        'native-interface-realization-owner-invalid',
        'Native realization ownership must be its implementingClassifier.',
        'invalid-model',
        [implementingClassifier, ...(owner ? [owner] : [])],
      );
    const clients = this.references(id, 'client'),
      suppliers = this.references(id, 'supplier'),
      endpoints = this.bound.relations().directedEndpoints(id);
    this.spend(1 + endpoints.sources.length + endpoints.targets.length);
    const exact = (values: readonly UmlModelIdentity[], role: UmlModelIdentity) =>
      values.length === 1 && key(values[0]!) === key(role);
    if (
      !exact(clients, implementingClassifier) ||
      !exact(suppliers, contract) ||
      !exact(endpoints.sources, implementingClassifier) ||
      !exact(endpoints.targets, contract)
    )
      this.fail(
        id,
        'client',
        'native-interface-realization-multi-endpoint-unsupported',
        'Complete native client/supplier/source/target closures contain endpoints beyond the typed implementer/contract pair;no endpoint is dropped.',
        'unsupported-capability',
        [...clients, ...suppliers],
      );
    const selected = (role: UmlModelIdentity, field: string) => {
      this.spend(visible.length);
      const candidates = visible.filter((n) => key(n.element) === key(role));
      if (candidates.length !== 1)
        this.fail(
          id,
          field,
          'native-interface-endpoint-occurrence-unavailable',
          'Select exactly one visible occurrence of this native endpoint in the same view;missing,hidden or duplicate candidates cannot be guessed. No directed endpoint-selector field is supported.',
          'unsupported-capability',
          [role],
        );
      return candidates[0]!;
    };
    const source = selected(implementingClassifier, 'implementingClassifier'),
      target = selected(contract, 'contract'),
      presentationId = presentation(occurrence.id);
    this.spend(1);
    const binding: NativeInterfaceRealizationBinding = {
      presentationId,
      occurrenceId: occurrence.id,
      element: id,
      ...endpoints,
      sourceOccurrenceId: source.id,
      targetOccurrenceId: target.id,
      implementingClassifier,
      contract,
      owner: owner!,
      implementingOccurrenceId: source.id,
      contractOccurrenceId: target.id,
    };
    this.realizations.push(binding);
    const name = this.node(id).properties.name?.[0] as string | undefined;
    if (name !== undefined) {
      this.spend(name.length);
      if (name.length > 8000)
        this.fail(
          id,
          'name',
          'native-interface-character-limit',
          'A realization caption exceeds the existing8000character presentation bound.',
          'inconclusive',
        );
    }
    return {
      edge: {
        id: presentationId,
        from: presentation(source.id),
        to: presentation(target.id),
        kind: 'realization',
        realizationType: 'interface',
        ...(name === undefined ? {} : { label: name }),
      },
      binding,
    };
  }
}
