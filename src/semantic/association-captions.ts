import { z } from 'zod';
import type { DiagramEdge } from '../model.js';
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
import type { NativeProfileCaptions } from './profile-captions.js';

export const nativeAssociationViewOptionsSchema = z.strictObject({
  showAssociations: z.boolean().optional().describe('Project explicitly selected binary native UML 2.5.1 Associations.').meta({ default: false }),
  maxAssociationSteps: z.number().int().min(1).max(Number.MAX_SAFE_INTEGER).optional()
    .describe('Shared bound for selected Associations, end selectors and captions.').meta({ default: 100000 }),
});

export function parseNativeAssociationViewOptions(input: unknown): {
  readonly showAssociations: boolean;
  readonly maxAssociationSteps: number;
} {
  const hint = 'Use showAssociations as a Boolean and maxAssociationSteps as a positive safe integer.';
  if (!input || typeof input !== 'object' || Array.isArray(input))
    throw new SemanticDataError([{
      severity: 'error', category: 'malformed-transport', code: 'native-association-view-options',
      path: '/options', message: 'Native Class view options must be an object.', hint,
    }]);
  const { showAssociations, maxAssociationSteps } = input as Record<string, unknown>;
  const parsed = nativeAssociationViewOptionsSchema.safeParse({ showAssociations, maxAssociationSteps });
  if (!parsed.success)
    throw new SemanticDataError(parsed.error.issues.map(issue => ({
      severity: 'error', category: 'malformed-transport', code: 'native-association-view-options',
      path: '/options/' + issue.path.join('/'), message: issue.message, hint,
    })));
  return {
    showAssociations: parsed.data.showAssociations === true,
    maxAssociationSteps: parsed.data.maxAssociationSteps ?? 100000,
  };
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
const key = (id: UmlModelIdentity) => JSON.stringify([id.resource, id.ref]);
/** Native end semantics and literal labels only; routing/marks stay engine-owned. */
export class NativeAssociationCaptions {
  readonly bindings: NativeAssociationBinding[] = [];
  readonly representedEnds = new Set<string>();
  #references: SemanticReferenceIndex;
  #properties: NativePropertyIndex;
  #associations: NativeAssociationIndex;
  #bounds: NativeMultiplicityIndex;
  #steps = 0;
  #paths = new Map<string, string>();
  constructor(
    readonly bound: SemanticWorkspaceBindings,
    readonly maxSteps: number,
    readonly profiles: NativeProfileCaptions,
    readonly endpointOptions: {
      readonly showInterfaces?: boolean;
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
  ): string | undefined {
    const captions = this.profiles
      .captions(occurrence.element, id, occurrence.id, 'association-label')
      .map((c) => c.label);
    if (!captions.length) return nativeName;
    return this.#label(
      [...captions, ...(nativeName === undefined ? [] : [nativeName])].join('\n'),
      occurrence.element,
    );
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
    if (association.metaclass !== 'Association')
      this.#fail(
        occurrence.element,
        '',
        'native-association-kind-unsupported',
        'Only exact ordinary Association has a binary Class-view projection.',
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
        'native-association-arity-unsupported',
        'Only binary Associations are projected; n-ary facts are not flattened.',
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
      ),
    );
    const label = association.properties.name?.[0] as string | undefined;
    if (label !== undefined) this.#label(label, occurrence.element);
    const displayLabel = this.#associationCaption(occurrence, id, label);
    this.bindings.push({
      presentationId: id,
      occurrenceId: occurrence.id,
      association: occurrence.element,
      ...(label === undefined ? {} : { label }),
      ends,
      orientation: 'memberEnd-order',
      navigationPolicy: 'all-arrows-and-crosses',
      ownershipDots: false,
    });
    // UML 2.5.1 §11.5.4 places the diamond opposite the Property that
    // stores aggregation. Navigation is displayed at each Property's own end.
    const source = ends[0]!,
      target = ends[1]!,
      adornment = (own: NativeAssociationEndBinding, opposite: NativeAssociationEndBinding) => ({
        navigation: own.navigable ? ('navigable' as const) : ('non-navigable' as const),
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
    };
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
    for (const field of ['qualifier', 'subsettedProperty', 'redefinedProperty'])
      if (relations.referenceSet(end, field).length)
        this.#fail(
          end,
          field,
          'native-association-end-unsupported',
          `Selected end ${field} notation is outside this view subset.`,
        );
    if (
      property.properties.isDerived?.[0] === true || property.properties.isDerivedUnion?.[0] === true
    )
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
    const primary = this.#label([profile, role].filter((s) => !!s).join('\n'), end),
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
    };
  }
}
