import { z } from 'zod';
import type { DiagramEdge, DiagramNode } from '../model.js';
import { NativeAssociationIndex } from './associations.js';
import { NativePropertyIndex } from './property-rules.js';
import { NativeMultiplicityIndex, type NativeMultiplicity } from './multiplicity.js';
import {
  SemanticDataError,
  SemanticReferenceIndex,
  type SemanticDiagnostic,
  type UmlModelElement,
} from './resources.js';
import type { UmlModelIdentity } from './ownership.js';
import type {
  SemanticWorkspaceBindings,
  UmlBindingProjection,
  UmlAssociationEndSelector,
} from './workspace.js';
import { NativeAssociationEndModifiers, type NativeAssociationEndModifierBinding } from './association-end-modifiers.js';
import type { NativeProfileCaptions } from './profile-captions.js';
import { NativeAssociationQualifierCaptions, type NativeAssociationQualifierBinding } from './association-qualifiers.js';

export const nativeAssociationViewOptionsSchema = z.strictObject({
  showAssociations: z.boolean().optional().describe('Project explicitly selected binary native UML 2.5.1 Associations.').meta({ default: false }),
  showOwnershipDots: z.boolean().optional()
    .describe('Show established native Classifier ownership at selected binary Association ends.').meta({ default: false }),
  showAssociationEndModifiers: z.boolean().optional()
    .describe('Project derived, union, subsetting and redefinition captions on selected binary Association ends.').meta({ default: false }),
  showAssociationQualifiers: z.boolean().optional()
    .describe('Project ordered native qualifier Properties on selected binary Association ends.').meta({ default: false }),
  showAssociationClasses: z.boolean().optional()
    .describe('Project binary native AssociationClass boxes and paths. Use with showAssociations.').meta({ default: false }),
  showNaryAssociations: z.boolean().optional()
    .describe('Also select ordinary Associations with three or more ends. Use with showAssociations.').meta({ default: false }),
  maxAssociationSteps: z.number().int().min(1).max(Number.MAX_SAFE_INTEGER).optional()
    .describe('Shared bound for selected Associations, end selectors and captions.').meta({ default: 100000 }),
});

export function parseNativeAssociationViewOptions(input: unknown): {
  readonly showAssociations: boolean;
  readonly maxAssociationSteps: number;
  readonly showNaryAssociations?: true;
  readonly showAssociationClasses?: true;
  readonly showAssociationQualifiers?: true;
  readonly showAssociationEndModifiers?: true;
  readonly showOwnershipDots?: true;
} {
  const hint = 'Use showAssociations as a Boolean and maxAssociationSteps as a positive safe integer.';
  if (!input || typeof input !== 'object' || Array.isArray(input))
    throw new SemanticDataError([{
      severity: 'error', category: 'malformed-transport', code: 'native-association-view-options',
      path: '/options', message: 'Native Class view options must be an object.', hint,
    }]);
  const {
    showAssociations, maxAssociationSteps, showNaryAssociations, showAssociationClasses, showAssociationQualifiers,
    showAssociationEndModifiers, showOwnershipDots,
  } = input as Record<string, unknown>;
  const parsed = nativeAssociationViewOptionsSchema.safeParse({
    showAssociations, maxAssociationSteps, showNaryAssociations, showAssociationClasses, showAssociationQualifiers,
    showAssociationEndModifiers, showOwnershipDots,
  });
  if (!parsed.success)
    throw new SemanticDataError(parsed.error.issues.map(issue => ({
      severity: 'error', category: 'malformed-transport', code: 'native-association-view-options',
      path: '/options/' + issue.path.join('/'), message: issue.message, hint,
    })));
  return {
    showAssociations: parsed.data.showAssociations === true,
    maxAssociationSteps: parsed.data.maxAssociationSteps ?? 100000,
    ...(parsed.data.showNaryAssociations ? { showNaryAssociations: true as const } : {}),
    ...(parsed.data.showAssociationClasses ? { showAssociationClasses: true as const } : {}),
    ...(parsed.data.showAssociationQualifiers ? { showAssociationQualifiers: true as const } : {}),
    ...(parsed.data.showAssociationEndModifiers ? { showAssociationEndModifiers: true as const } : {}),
    ...(parsed.data.showOwnershipDots ? { showOwnershipDots: true as const } : {}),
  };
}

export interface NativeAssociationEndOwnershipBinding {
  readonly kind: 'classifier' | 'association';
  readonly owner: UmlModelIdentity;
  readonly dot: boolean;
}
export interface NativeAssociationEndBinding {
  readonly end: UmlModelIdentity;
  readonly type: UmlModelIdentity;
  readonly occurrenceId: string;
  readonly presentationId: string;
  readonly role?: string;
  readonly multiplicity: NativeMultiplicity;
  readonly multiplicityLabel: string;
  readonly label: { readonly primary: string; readonly secondary: string };
  readonly navigable: boolean;
  readonly navigationSource: 'classifier' | 'navigableOwnedEnd' | 'none';
  readonly aggregation: 'none' | 'shared' | 'composite';
  readonly qualifiers?: readonly NativeAssociationQualifierBinding[];
  readonly modifiers?: NativeAssociationEndModifierBinding;
  readonly ownership?: NativeAssociationEndOwnershipBinding;
}
export interface NativeAssociationBinding {
  readonly presentationId: string;
  readonly occurrenceId: string;
  readonly association: UmlModelIdentity;
  readonly label?: string;
  readonly ends: readonly NativeAssociationEndBinding[];
  /** Stable drawing orientation follows memberEnd order; no native direction. */
  readonly orientation: 'memberEnd-order';
  readonly navigationPolicy: 'all-arrows-and-crosses';
  readonly ownershipDots: boolean;
}
export interface NativeNaryAssociationBinding {
  readonly presentationId: string;
  readonly occurrenceId: string;
  readonly association: UmlModelIdentity;
  readonly label?: string;
  readonly ends: readonly NativeAssociationEndBinding[];
  readonly topology: 'nary-hub';
  readonly endOrder: 'native-array-presentation' | 'qualified-identity-presentation';
  readonly hub: {
    readonly presentationId: string;
    readonly nativeIdentity: UmlModelIdentity;
    readonly canonicalModelObject: false;
  };
  readonly legs: readonly {
    readonly presentationId: string;
    readonly end: UmlModelIdentity;
    readonly targetOccurrenceId: string;
    readonly targetPresentationId: string;
  }[];
  readonly navigationPolicy: 'all-arrows-and-crosses';
  readonly ownershipDots: false;
}
export interface NativeAssociationClassBinding {
  readonly presentationId: string;
  readonly occurrenceId: string;
  readonly associationClass: UmlModelIdentity;
  readonly relationshipPresentationId: string;
  readonly ends: readonly NativeAssociationEndBinding[];
  readonly attachment: {
    readonly fromRelationship: string;
    readonly toClassifier: string;
    readonly direction: 'undirected';
    readonly canonicalModelObject: false;
  };
}
const key = (id: UmlModelIdentity) => JSON.stringify([id.resource, id.ref]);
/** Native end semantics and literal labels only; routing/marks stay engine-owned. */
export class NativeAssociationCaptions {
  readonly bindings: NativeAssociationBinding[] = [];
  readonly naryBindings: NativeNaryAssociationBinding[] = [];
  readonly classBindings: NativeAssociationClassBinding[] = [];
  readonly representedEnds = new Set<string>();
  #references: SemanticReferenceIndex;
  #properties: NativePropertyIndex;
  #associations: NativeAssociationIndex;
  #bounds: NativeMultiplicityIndex;
  #qualifiers?: NativeAssociationQualifierCaptions;
  #endModifiers?: NativeAssociationEndModifiers;
  #steps = 0;
  #paths = new Map<string, string>();
  constructor(
    readonly bound: SemanticWorkspaceBindings,
    readonly viewId: string,
    readonly maxSteps: number,
    readonly profiles: NativeProfileCaptions,
    readonly endpointOptions: {
      readonly showInterfaces?: boolean;
      readonly showNaryAssociations?: boolean;
      readonly showAssociationClasses?: boolean;
      readonly showAssociationQualifiers?: boolean;
      readonly showAssociationEndModifiers?: boolean;
      readonly showOwnershipDots?: boolean;
      readonly showStructuralTypes?: boolean;
    } = {},
  ) {
    const model = bound.document.model,
      relations = bound.relations();
    // Reuse the native typed queries over the workspace's already validated graph.
    this.#references = new SemanticReferenceIndex(model);
    this.#properties = new NativePropertyIndex(relations);
    this.#associations = new NativeAssociationIndex(relations);
    this.#bounds = new NativeMultiplicityIndex(model);
    if (endpointOptions.showAssociationEndModifiers) {
      this.#endModifiers = new NativeAssociationEndModifiers(bound, maxSteps, {
        spend: amount => this.#spend(amount),
        node: id => this.#node(id),
      });
    }
    if (endpointOptions.showAssociationQualifiers) {
      this.#qualifiers = new NativeAssociationQualifierCaptions(bound, profiles, {
        spend: amount => this.#spend(amount),
        node: id => this.#node(id),
        multiplicity: id => this.#bounds.multiplicity(id),
      });
    }
    for (const [ri, r] of model.resources.entries())
      for (const [ei, e] of r.elements.entries())
        this.#paths.set(key({ resource: r.uri, ref: e.id }), `/model/resources/${ri}/elements/${ei}`);
  }
  #spend(amount = 1): void {
    this.#steps += amount;
    if (this.#steps > this.maxSteps)
      throw new SemanticDataError([
        {
          severity: 'error',
          category: 'inconclusive',
          code: 'native-association-view-budget',
          path: '/options/maxAssociationSteps',
          message: `Association projection exhausted its shared ${this.maxSteps}-step budget.`,
          hint: 'Increase maxAssociationSteps or select fewer/shorter associations; no partial artifact bundle is returned.',
        },
      ]);
  }
  #fail(
    identity: UmlModelIdentity,
    field: string,
    code: string,
    message: string,
    category: SemanticDiagnostic['category'] = 'unsupported-capability',
  ): never {
    throw new SemanticDataError([
      {
        severity: 'error',
        category,
        code,
        message,
        path: (this.#paths.get(key(identity)) ?? '/model') + (field ? '/properties/' + field : ''),
        resourceUri: identity.resource,
        elementId: identity.ref,
        hint:
          category === 'inconclusive'
            ? 'Supply explicit ordered memberEnds,literal bounds and unique visible endpoints or matching per-end selectors in this same view; no endpoint or fact is guessed.'
            : 'Use ordinary binary Associations with exact Class Types,or opt into Interface/DataType-family glyphs,and supported end notation;excluded facts remain preserved.',
      },
    ]);
  }
  #node(id: UmlModelIdentity): UmlModelElement {
    this.#spend();
    const r = this.#references.resolve(id);
    if (!r.ok) throw new SemanticDataError([r.diagnostic]);
    return r.element;
  }
  #label(value: string, id: UmlModelIdentity): string {
    this.#spend(value.length);
    if (value.length > 8000)
      this.#fail(
        id,
        'name',
        'native-association-character-limit',
        'An Association caption exceeds the existing8000character presentation bound.',
        'inconclusive',
      );
    return value;
  }
  #associationCaption(
    occurrence: UmlBindingProjection,
    id: string,
    nativeName: string | undefined,
    facet?: 'Association',
  ): string | undefined {
    const captions = this.profiles
      .captions(occurrence.element, id, occurrence.id, 'association-label', facet)
      .map((c) => c.label);
    if (!captions.length) return nativeName;
    return this.#label(
      [...captions, ...(nativeName === undefined ? [] : [nativeName])].join('\n'),
      occurrence.element,
    );
  }
  project(
    occurrence: UmlBindingProjection,
    nodes: readonly UmlBindingProjection[],
    id: string,
    presentation: (id: string) => string,
  ): { nodes: DiagramNode[]; edges: DiagramEdge[] } {
    if (this.endpointOptions.showAssociationClasses && occurrence.metaclass === 'AssociationClass') {
      // UML 2.5.1 §11.5.4 gives one AssociationClass two visible symbols.
      // The extra ID identifies its path in the view, sharing the source
      // element with the classifier box.
      const relationshipPresentationId = id + '_relation';
      const edge = this.edge(occurrence, nodes, relationshipPresentationId, presentation);
      this.classBindings.push({
        presentationId: id, occurrenceId: occurrence.id, associationClass: occurrence.element,
        relationshipPresentationId, ends: this.bindings.at(-1)!.ends,
        attachment: {
          fromRelationship: relationshipPresentationId, toClassifier: id,
          direction: 'undirected', canonicalModelObject: false,
        },
      });
      return { nodes: [], edges: [{ ...edge, associationClass: id }] };
    }
    if (this.endpointOptions.showNaryAssociations &&
      this.bound.relations().referenceSet(occurrence.element, 'memberEnd').length > 2) {
      return this.#nary(occurrence, nodes, id, presentation);
    }
    return { nodes: [], edges: [this.edge(occurrence, nodes, id, presentation)] };
  }

  #nary(
    occurrence: UmlBindingProjection,
    nodes: readonly UmlBindingProjection[],
    id: string,
    presentation: (id: string) => string,
  ): { nodes: DiagramNode[]; edges: DiagramEdge[] } {
    this.#spend();
    const association = this.#node(occurrence.element),
      relations = this.bound.relations();
    if (association.metaclass !== 'Association')
      this.#fail(
        occurrence.element,
        '',
        'native-association-kind-unsupported',
        'N-ary hubs require exact ordinary Association;AssociationClass is not flattened.',
      );
    if (occurrence.parent !== undefined)
      this.#fail(
        occurrence.element,
        '',
        'native-association-parent-unsupported',
        'Association occurrence visual parents are not projected.',
      );
    if (occurrence.associationEnds) {
      const vi = this.bound.document.views.findIndex((v) => v.id === this.viewId),
        oi = this.bound.view(this.viewId).occurrences.findIndex((o) => o.id === occurrence.id);
      throw new SemanticDataError([
        {
          severity: 'error',
          category: 'unsupported-capability',
          code: 'native-nary-selector-field',
          path: `/views/${vi}/occurrences/${oi}/associationEnds`,
          resourceUri: occurrence.element.resource,
          elementId: occurrence.element.ref,
          message:
            'associationEnds remains the exact binary tuple;use associationEndBindings for three or more ends.',
          hint: 'Bind each qualified native memberEnd once in associationEndBindings,or omit selectors only for unique visible Types.',
        },
      ]);
    }
    const members = relations.referenceSet(occurrence.element, 'memberEnd');
    this.#spend(members.length);
    if (members.length < 3)
      this.#fail(
        occurrence.element,
        'memberEnd',
        'native-association-arity-unsupported',
        'N-ary hubs require at least three native memberEnds.',
      );
    if (
      relations.referenceSet(occurrence.element, 'generalization').length ||
      relations.referenceSet(occurrence.element, 'ownedTemplateSignature').length ||
      relations.referenceSet(occurrence.element, 'templateBinding').length
    )
      this.#fail(
        occurrence.element,
        'generalization',
        'native-association-notation-unsupported',
        'Association specialization and template-dependent notation remain unsupported.',
      );
    // Native memberEnd order controls the report when present. Otherwise
    // sort qualified identities for drawing only. A leg ID never uses its index.
    const stored = association.properties.memberEnd,
      order = stored
        ? stored.map((atom) => {
            const a = atom as { resource?: string; ref: string };
            return { resource: a.resource ?? occurrence.element.resource, ref: a.ref };
          })
        : [...members].sort((a, b) => (key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0));
    const types = this.#associations.endTypes(occurrence.element);
    this.#spend(types.length);
    const navigableOwned = new Set(relations.referenceSet(occurrence.element, 'navigableOwnedEnd').map(key));
    this.#spend(navigableOwned.size);
    const legId = (end: UmlModelIdentity) =>
      'nary_' + presentation(occurrence.id) + '_end_' + presentation(key(end));
    const ends = order.map((end, index) =>
      this.#end(
        end,
        index,
        occurrence,
        nodes,
        legId(end),
        presentation,
        types,
        navigableOwned,
        occurrence.associationEndBindings,
      ),
    );
    const label = association.properties.name?.[0] as string | undefined;
    if (label !== undefined) this.#label(label, occurrence.element);
    const displayLabel = this.#associationCaption(occurrence, id, label);
    this.#spend();
    // UML 2.5.1 §11.5.4 draws an n-ary Association as one diamond and one
    // leg per memberEnd. The hub is a presentation of the same native identity.
    const hub = {
      id,
      kind: 'association' as const,
      ...(displayLabel === undefined ? {} : { label: displayLabel }),
      compactLabel: true,
    };
    const legs = ends.map((end) => {
      this.#spend();
      return {
        presentationId: legId(end.end),
        end: end.end,
        targetOccurrenceId: end.occurrenceId,
        targetPresentationId: end.presentationId,
      };
    });
    const edges = ends.map((end, index): DiagramEdge => ({
      id: legs[index]!.presentationId,
      from: id,
      to: end.presentationId,
      kind: 'association',
      targetRole: end.role,
      targetMultiplicity: end.multiplicityLabel,
      targetEndLabels: end.label,
      navigation: end.navigable ? 'target' : 'none',
      ...(end.navigable ? {} : { endNotation: { target: 'non-navigable' } }),
    }));
    this.naryBindings.push({
      presentationId: id,
      occurrenceId: occurrence.id,
      association: occurrence.element,
      ...(label === undefined ? {} : { label }),
      ends,
      topology: 'nary-hub',
      endOrder: stored ? 'native-array-presentation' : 'qualified-identity-presentation',
      hub: { presentationId: id, nativeIdentity: occurrence.element, canonicalModelObject: false },
      legs,
      navigationPolicy: 'all-arrows-and-crosses',
      ownershipDots: false,
    });
    // GraphSchema supplies the ordinary drawing defaults for this presentation node.
    return { nodes: [hub as DiagramNode], edges };
  }
  edge(
    occurrence: UmlBindingProjection,
    nodes: readonly UmlBindingProjection[],
    id: string,
    presentation: (id: string) => string,
  ): DiagramEdge {
    this.#spend();
    const association = this.#node(occurrence.element),
      relations = this.bound.relations();
    const associationClass = this.endpointOptions.showAssociationClasses && association.metaclass === 'AssociationClass';
    if (association.metaclass !== 'Association' && !associationClass)
      this.#fail(
        occurrence.element,
        '',
        'native-association-kind-unsupported',
        'Enable the matching binary Association or AssociationClass view.',
      );
    if (occurrence.parent !== undefined)
      this.#fail(
        occurrence.element,
        '',
        'native-association-parent-unsupported',
        'Association occurrence visual parents are not projected.',
      );
    const members = relations.referenceSet(occurrence.element, 'memberEnd');
    this.#spend(members.length);
    if (members.length !== 2)
      this.#fail(
        occurrence.element,
        'memberEnd',
        associationClass ? 'native-association-class-arity-unsupported' : 'native-association-arity-unsupported',
        'This projection requires a binary Association.',
      );
    if (
      relations.referenceSet(occurrence.element, 'generalization').length ||
      relations.referenceSet(occurrence.element, 'ownedTemplateSignature').length ||
      relations.referenceSet(occurrence.element, 'templateBinding').length
    )
      this.#fail(
        occurrence.element,
        'generalization',
        'native-association-notation-unsupported',
        'Association specialization and template-dependent notation are outside this view subset.',
      );
    const stored = association.properties.memberEnd;
    if (stored === undefined)
      this.#fail(
        occurrence.element,
        'memberEnd',
        'native-association-order-inconclusive',
        'Association orientation requires explicit ordered memberEnd references.',
        'inconclusive',
      );
    const order = stored.map((atom) => {
      const a = atom as { ref: string; resource?: string };
      return { resource: a.resource ?? occurrence.element.resource, ref: a.ref };
    });
    // Independent typing and Property queries retain real qualified end identities.
    const types = this.#associations.endTypes(occurrence.element);
    this.#spend(types.length);
    if (associationClass) {
      // UML 2.5.1 §11.8.2.4 checks both facets at the selected occurrence.
      const attributes = new Set(relations.referenceSet(occurrence.element, 'ownedAttribute').map(key));
      const ownedEnds = relations.referenceSet(occurrence.element, 'ownedEnd');
      this.#spend(attributes.size + ownedEnds.length);
      if (ownedEnds.some(end => attributes.has(key(end)))) {
        this.#fail(occurrence.element, 'ownedEnd', 'AssociationClass-disjoint_attributes_ends',
          'AssociationClass owned attributes and owned ends must be disjoint.', 'invalid-model');
      }
      for (const type of types) {
        const ancestors = this.#associations.classifiers.allParents(type, undefined, () => this.#spend());
        if ([type, ...ancestors].some(candidate => key(candidate) === key(occurrence.element))) {
          this.#fail(occurrence.element, 'memberEnd', 'AssociationClass-cannot_be_defined',
            'An AssociationClass cannot connect itself or a Classifier descended from itself.', 'invalid-model');
        }
      }
    }
    const navigableOwned = new Set(relations.referenceSet(occurrence.element, 'navigableOwnedEnd').map(key));
    this.#spend(navigableOwned.size);
    const ends = order.map((end, index) =>
      this.#end(
        end,
        index,
        occurrence,
        nodes,
        id,
        presentation,
        types,
        navigableOwned,
        occurrence.associationEnds,
        this.#qualifiers,
        this.#endModifiers,
        this.endpointOptions.showOwnershipDots === true,
      ),
    );
    const label = association.properties.name?.[0] as string | undefined;
    if (label !== undefined) this.#label(label, occurrence.element);
    const displayLabel = this.#associationCaption(occurrence, id, label, associationClass ? 'Association' : undefined);
    this.bindings.push({
      presentationId: id,
      occurrenceId: occurrence.id,
      association: occurrence.element,
      ...(label === undefined ? {} : { label }),
      ends,
      orientation: 'memberEnd-order',
      navigationPolicy: 'all-arrows-and-crosses',
      ownershipDots: this.endpointOptions.showOwnershipDots === true,
    });
    // UML 2.5.1 §11.5.4 places the diamond opposite the Property that
    // stores aggregation. Navigation is displayed at each Property's own end.
    const source = ends[0]!,
      target = ends[1]!,
      adornment = (own: NativeAssociationEndBinding, opposite: NativeAssociationEndBinding) => ({
        navigation: own.navigable ? ('navigable' as const) : ('non-navigable' as const),
        ...(own.ownership?.dot ? { ownershipDot: true as const } : {}),
        ...(opposite.aggregation === 'none'
          ? {}
          : {
              wholePart:
                opposite.aggregation === 'shared' ? ('aggregation' as const) : ('composition' as const),
            }),
      });
    return {
      id,
      from: source.presentationId,
      to: target.presentationId,
      kind: 'association',
      ...(displayLabel === undefined ? {} : { label: displayLabel }),
      sourceRole: source.role,
      targetRole: target.role,
      sourceMultiplicity: source.multiplicityLabel,
      targetMultiplicity: target.multiplicityLabel,
      sourceEndLabels: source.label,
      targetEndLabels: target.label,
      endAdornments: { source: adornment(source, target), target: adornment(target, source) },
      ...(source.qualifiers?.length ? { sourceQualifierLabel: this.#qualifierCaption(source) } : {}),
      ...(target.qualifiers?.length ? { targetQualifierLabel: this.#qualifierCaption(target) } : {}),
    };
  }

  #qualifierCaption(end: NativeAssociationEndBinding): string {
    return this.#label(end.qualifiers!.map(({ notation }) =>
      notation.name + (notation.type === undefined ? '' : ': ' + notation.type) + ' [' + notation.multiplicity + ']',
    ).join('\n'), end.end);
  }

  #end(
    end: UmlModelIdentity,
    index: number,
    occurrence: UmlBindingProjection,
    nodes: readonly UmlBindingProjection[],
    id: string,
    presentation: (id: string) => string,
    types: readonly UmlModelIdentity[],
    navigableOwned: ReadonlySet<string>,
    selectors: readonly UmlAssociationEndSelector[] | undefined,
    qualifiers?: NativeAssociationQualifierCaptions,
    endModifiers?: NativeAssociationEndModifiers,
    showOwnershipDots = false,
  ): NativeAssociationEndBinding {
    const relations = this.bound.relations();
    this.#spend();
    const property = this.#node(end),
      type = relations.referenceSet(end, 'type')[0];
    if (property.metaclass !== 'Property' || !type || !types.some((t) => key(t) === key(type)))
      this.#fail(
        end,
        'type',
        'native-association-end-invalid',
        'A selected memberEnd must be a typed Property.',
        'invalid-model',
      );
    const typeNode = this.#node(type);
    const supportedType =
      typeNode.metaclass === 'Class' ||
      (this.endpointOptions.showInterfaces && typeNode.metaclass === 'Interface') ||
      (this.endpointOptions.showStructuralTypes &&
        ['DataType', 'Enumeration', 'PrimitiveType'].includes(typeNode.metaclass));
    if (!supportedType)
      this.#fail(
        end,
        'type',
        'native-association-type-unsupported',
        `Endpoint glyph for exact '${typeNode.metaclass}' is unavailable without its supported Class-view opt-in.`,
      );
    if (
      relations.referenceSet(type, 'ownedTemplateSignature').length ||
      relations.referenceSet(type, 'templateBinding').length
    )
      this.#fail(
        end,
        'type',
        'native-association-notation-unsupported',
        'Template-dependent endpoint interpretation is outside this view subset.',
      );
    for (const field of [
      ...(qualifiers ? [] : ['qualifier']),
      ...(endModifiers ? [] : ['subsettedProperty', 'redefinedProperty']),
    ])
      if (relations.referenceSet(end, field).length)
        this.#fail(
          end,
          field,
          'native-association-end-unsupported',
          `Selected end ${field} notation is outside this view subset.`,
        );
    if (!endModifiers && (
      property.properties.isDerived?.[0] === true || property.properties.isDerivedUnion?.[0] === true
    ))
      this.#fail(
        end,
        'isDerived',
        'native-association-end-unsupported',
        'Derived-end notation is outside this view subset.',
      );
    let candidates: readonly UmlBindingProjection[];
    if (selectors) {
      this.#spend(selectors.length);
      const selector = selectors.find((s) => key(s.end) === key(end));
      candidates = nodes.filter((n) => n.id === selector?.occurrence);
      this.#spend(nodes.length);
    } else {
      candidates = nodes.filter((n) => key(n.element) === key(type));
      this.#spend(nodes.length);
    }
    if (candidates.length !== 1)
      this.#fail(
        end,
        'type',
        'native-association-endpoint-inconclusive',
        'Endpoint occurrence is missing,hidden or ambiguous; choose a unique visible occurrence with the appropriate per-end selector field.',
        'inconclusive',
      );
    const chosen = candidates[0]!,
      classifier = this.#properties.classifier(end),
      aggregation = (property.properties.aggregation?.[0] ??
        'none') as NativeAssociationEndBinding['aggregation'];
    // UML 2.5.1 §9.9.17.7 Property::isNavigable() admits a classifier
    // owner or membership in the Association's navigableOwnedEnd set.
    let ownership: NativeAssociationEndOwnershipBinding | undefined;
    if (showOwnershipDots) {
      this.#spend(2);
      const association = relations.referenceSet(end, 'owningAssociation')[0];
      if (Boolean(classifier) === Boolean(association)) {
        this.#fail(end, 'owner', 'native-association-ownership-inconclusive',
          'Selected dot notation requires one established Classifier-owned or Association-owned end role.', 'inconclusive');
      }
      // UML 2.5.1 §11.5.4 attaches the mark at the end's Type. The
      // Classifier owning that end is at the opposite point of the path.
      ownership = classifier
        ? { kind: 'classifier', owner: classifier, dot: true }
        : { kind: 'association', owner: association!, dot: false };
    }
    const navigationSource = classifier
      ? 'classifier'
      : navigableOwned.has(key(end))
        ? 'navigableOwnedEnd'
        : 'none';
    const multiplicity = this.#bounds.multiplicity(end),
      multiplicityLabel = this.#label(
        multiplicity.lower === multiplicity.upper
          ? multiplicity.lower
          : multiplicity.lower + '..' + multiplicity.upper,
        end,
      );
    const role = property.properties.name?.[0] as string | undefined,
      profile = this.profiles
        .captions(end, id, occurrence.id, 'ends.' + index)
        .map((c) => c.label)
        .join('\n');
    const modifiers = endModifiers?.notation(end, property);
    const roleCaption = modifiers ? modifiers.prefix + (role ?? '') + modifiers.suffix : role;
    const primary = this.#label([profile, roleCaption].filter((s) => !!s).join('\n'), end),
      label = {
        primary: primary || multiplicityLabel,
        secondary: primary ? multiplicityLabel : '',
      };
    this.representedEnds.add(key(end));
    return {
      end,
      type,
      occurrenceId: chosen.id,
      presentationId: presentation(chosen.id),
      ...(role === undefined ? {} : { role }),
      multiplicity,
      multiplicityLabel,
      label,
      navigable: navigationSource !== 'none',
      navigationSource,
      aggregation,
      ...(ownership ? { ownership } : {}),
      ...(modifiers ? { modifiers } : {}),
      ...(qualifiers ? { qualifiers: qualifiers.rows(end, property, id, occurrence.id, index, chosen.id, presentation) } : {}),
    };
  }
}
