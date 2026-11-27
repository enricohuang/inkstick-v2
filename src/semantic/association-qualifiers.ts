import type { Qualifier } from '../model.js';
import { orderedNativeSubset } from './ordered.js';
import type { NativeMultiplicity } from './multiplicity.js';
import type { UmlModelIdentity } from './ownership.js';
import type { NativeProfileCaptions } from './profile-captions.js';
import { SemanticDataError, type SemanticDiagnostic, type UmlModelElement } from './resources.js';
import type { SemanticWorkspaceBindings } from './workspace.js';

export interface NativeAssociationQualifierBinding {
  readonly presentationId: string;
  readonly relationshipPresentationId: string;
  readonly occurrenceId: string;
  readonly end: UmlModelIdentity;
  readonly qualifier: UmlModelIdentity;
  readonly rowIndex: number;
  readonly memberKey: string;
  readonly name: string;
  readonly type?: UmlModelIdentity;
  readonly multiplicity: NativeMultiplicity;
  readonly notation: Qualifier;
  readonly endpointOccurrenceId: string;
  readonly endpointPresentationId: string;
}
const key = (id: UmlModelIdentity) => JSON.stringify([id.resource, id.ref]);

/**
 * UML 2.5.1 §11.5.4 lists the owning end's qualifier attributes in
 * native order and excludes initial value expressions. Keep the native
 * Property and Type identities available alongside their visible rows.
 */
export class NativeAssociationQualifierCaptions {
  #paths = new Map<string, string>();
  constructor(
    readonly bound: SemanticWorkspaceBindings,
    readonly profiles: NativeProfileCaptions,
    readonly work: {
      spend(amount?: number): void;
      node(id: UmlModelIdentity): UmlModelElement;
      multiplicity(id: UmlModelIdentity): NativeMultiplicity;
    },
  ) {
    for (const [ri, r] of bound.document.model.resources.entries())
      for (const [ei, e] of r.elements.entries())
        this.#paths.set(
          key({ resource: r.uri, ref: e.id }),
          `/model/resources/${ri}/elements/${ei}`,
        );
  }
  #error(
    id: UmlModelIdentity,
    field: string,
    code: string,
    message: string,
    category: SemanticDiagnostic['category'] = 'unsupported-capability',
  ) {
    return new SemanticDataError([
      {
        severity: 'error',
        category,
        code,
        message,
        path: (this.#paths.get(key(id)) ?? '/model') + '/properties/' + field,
        resourceUri: id.resource,
        elementId: id.ref,
        hint:
          category === 'inconclusive'
            ? 'Supply the native ordered qualifier array,literal bounds or a larger shared maxAssociationSteps limit;no row is guessed.'
            : 'Use named exact Property qualifiers with optional native Types and literal bounds;excluded expressions remain passive and unchanged.',
      },
    ]);
  }
  #text(value: string, id: UmlModelIdentity, field: string): string {
    this.work.spend(value.length);
    if (value.length > 8000)
      throw this.#error(
        id,
        field,
        'native-qualifier-character-limit',
        'A qualifier caption exceeds the existing 8000-character presentation bound.',
        'inconclusive',
      );
    return value;
  }
  rows(
    end: UmlModelIdentity,
    property: UmlModelElement,
    relationshipPresentationId: string,
    occurrenceId: string,
    endIndex: number,
    endpointOccurrenceId: string,
    presentation: (id: string) => string,
  ): NativeAssociationQualifierBinding[] {
    const relations = this.bound.relations(),
      members = relations.referenceSet(end, 'qualifier');
    this.work.spend(1 + members.length);
    const ordered = orderedNativeSubset({
      members,
      stored: property.properties.qualifier,
      spend: () => this.work.spend(),
      resolve: (atom) => {
        const r = atom as { resource?: string; ref: string };
        return { resource: r.resource ?? end.resource, ref: r.ref };
      },
      missingOrder: () =>
        this.#error(
          end,
          'qualifier',
          'native-qualifier-order-inconclusive',
          'Several qualifier Properties have no explicit native sequence.',
          'inconclusive',
        ),
    });
    if (ordered.length !== members.length)
      throw this.#error(
        end,
        'qualifier',
        'native-qualifier-order-inconclusive',
        'The explicit qualifier sequence does not order every known native qualifier Property.',
        'inconclusive',
      );
    return ordered.map((identity, rowIndex) => {
      this.work.spend();
      const element = this.work.node(identity);
      if (element.metaclass !== 'Property')
        throw this.#error(
          identity,
          'associationEnd',
          'native-qualifier-kind-unsupported',
          `Qualifier row notation for exact native '${element.metaclass}' is not implemented.`,
        );
      const name = element.properties.name?.[0];
      if (typeof name !== 'string' || !name.length)
        throw this.#error(
          identity,
          'name',
          'native-qualifier-name-unsupported',
          'An unnamed qualifier has no supported named-row notation;no name is invented.',
        );
      for (const field of ['qualifier', 'defaultValue', 'subsettedProperty', 'redefinedProperty'])
        if (relations.referenceSet(identity, field).length)
          throw this.#error(
            identity,
            field,
            'native-qualifier-notation-unsupported',
            `Qualifier ${field} notation is outside this selected row subset;initial expressions are not meaningful qualifier notation.`,
          );
      if (
        element.properties.isDerived?.[0] === true ||
        element.properties.isDerivedUnion?.[0] === true
      )
        throw this.#error(
          identity,
          'isDerived',
          'native-qualifier-notation-unsupported',
          'Derived qualifier row notation is outside this selected subset.',
        );
      const type = relations.referenceSet(identity, 'type')[0];
      const typeName = type
        ? this.work.node(type).properties.name?.[0] || type.resource + '#' + type.ref
        : undefined;
      let multiplicity: NativeMultiplicity;
      try {
        multiplicity = this.work.multiplicity(identity);
      } catch (error) {
        if (!(error instanceof SemanticDataError)) throw error;
        throw new SemanticDataError(
          error.diagnostics.map((d) => ({
            ...d,
            path: d.path.startsWith('/model') ? d.path : '/model' + d.path,
          })),
        );
      }
      const range =
        multiplicity.lower === multiplicity.upper
          ? multiplicity.lower
          : multiplicity.lower + '..' + multiplicity.upper;
      const memberKey = `ends.${endIndex}.qualifiers.${rowIndex}`;
      const captions = this.profiles
        .captions(identity, relationshipPresentationId, occurrenceId, memberKey)
        .map((c) => c.label.replaceAll('\n', ' '));
      const notation: Qualifier = {
        name: this.#text([...captions, name].join(' '), identity, 'name'),
        ...(typeName === undefined ? {} : { type: this.#text(String(typeName), identity, 'type') }),
        multiplicity: this.#text(range, identity, 'upperValue'),
      };
      const rowLength =
        notation.name.length +
        (notation.type?.length ?? 0) +
        (notation.multiplicity?.length ?? 0) +
        6;
      if (rowLength > 8000)
        throw this.#error(
          identity,
          'name',
          'native-qualifier-character-limit',
          'A combined qualifier row exceeds the existing 8000-character presentation bound.',
          'inconclusive',
        );
      // Qualified native IDs keep a row selectable when its storage order changes.
      const rowId =
        presentation(
          JSON.stringify([occurrenceId, end.resource, end.ref, identity.resource, identity.ref]),
        ) + '_qualifier';
      this.work.spend();
      return {
        presentationId: rowId,
        relationshipPresentationId,
        occurrenceId,
        end,
        qualifier: identity,
        rowIndex,
        memberKey,
        name,
        ...(type ? { type } : {}),
        multiplicity,
        notation,
        endpointOccurrenceId,
        endpointPresentationId: presentation(endpointOccurrenceId),
      };
    });
  }
}
