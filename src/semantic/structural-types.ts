import { z } from 'zod';
import { SemanticDataError, SemanticReferenceIndex, type SemanticDiagnostic } from './resources.js';
import { orderedNativeSubset } from './ordered.js';
import type { UmlModelIdentity } from './ownership.js';
import type { SemanticWorkspaceBindings, UmlBindingProjection } from './workspace.js';
import type { DiagramNode, Member, MemberPresentation } from '../model.js';

export const nativeStructuralTypeOptionsSchema = z.strictObject({
  showStructuralTypes: z
    .boolean()
    .optional()
    .describe(
      'Opt-in exact native251 Enumeration/DataType/PrimitiveType glyphs and direct members;default false.',
    )
    .meta({ default: false }),
  maxStructuralSteps: z
    .number()
    .int()
    .min(1)
    .max(Number.MAX_SAFE_INTEGER)
    .optional()
    .describe('Shared structural type/literal/member/binding/relationship work;default100000.')
    .meta({ default: 100000 }),
});
export function parseNativeStructuralTypeOptions(input: unknown) {
  if (!input || typeof input !== 'object' || Array.isArray(input))
    throw new SemanticDataError([
      {
        severity: 'error',
        category: 'malformed-transport',
        code: 'native-structural-type-options',
        path: '/options',
        message: 'Structural view options must be an object.',
        hint: 'Supply showStructuralTypes:boolean and a positive safe-integer maxStructuralSteps.',
      },
    ]);
  const options = input as Record<string, unknown>;
  const parsed = nativeStructuralTypeOptionsSchema.safeParse({
    showStructuralTypes: options?.showStructuralTypes,
    maxStructuralSteps: options?.maxStructuralSteps,
  });
  if (!parsed.success)
    throw new SemanticDataError(
      parsed.error.issues.map((issue) => ({
        severity: 'error',
        category: 'malformed-transport',
        code: 'native-structural-type-options',
        path: '/options/' + issue.path.join('/'),
        message: issue.message,
        hint: 'Use showStructuralTypes:boolean and a positive safe-integer maxStructuralSteps(default100000).',
      })),
    );
  return {
    showStructuralTypes: parsed.data.showStructuralTypes === true,
    maxStructuralSteps: parsed.data.maxStructuralSteps ?? 100000,
  };
}
export const structuralTypeKinds = ['Enumeration', 'DataType', 'PrimitiveType'] as const;
export type NativeStructuralTypeKind = (typeof structuralTypeKinds)[number];
export interface NativeStructuralTypeBinding {
  readonly presentationId: string;
  readonly occurrenceId: string;
  readonly element: UmlModelIdentity;
  readonly metaclass: NativeStructuralTypeKind;
  readonly keyword: 'enumeration' | 'dataType' | 'primitive';
  readonly keywordIsProfileApplication: false;
  readonly literals: readonly {
    readonly element: UmlModelIdentity;
    readonly memberKey: string;
    readonly text: string;
  }[];
}
const key = (id: UmlModelIdentity) => JSON.stringify([id.resource, id.ref]);

/** Native facts to the established classifier drawing vocabulary. */
export class NativeStructuralTypes {
  readonly bindings: NativeStructuralTypeBinding[] = [];
  #references: SemanticReferenceIndex;
  #paths = new Map<string, string>();
  #steps = 0;
  constructor(
    readonly bound: SemanticWorkspaceBindings,
    readonly maxSteps: number,
  ) {
    this.#references = new SemanticReferenceIndex(bound.document.model);
    for (const [ri, r] of bound.document.model.resources.entries())
      for (const [ei, e] of r.elements.entries())
        this.#paths.set(
          key({ resource: r.uri, ref: e.id }),
          `/model/resources/${ri}/elements/${ei}`,
        );
  }
  supports(kind: string): kind is NativeStructuralTypeKind {
    return structuralTypeKinds.some((k) => k === kind);
  }
  spend(amount = 1): void {
    this.#steps += amount;
    if (this.#steps > this.maxSteps)
      throw new SemanticDataError([
        {
          severity: 'error',
          category: 'inconclusive',
          code: 'native-structural-type-budget',
          path: '/options/maxStructuralSteps',
          message: `Structural projection exhausted its shared ${this.maxSteps}-step budget.`,
          hint: 'Increase maxStructuralSteps or select fewer types/literals/member rows/relationships;no partial bundle is returned.',
        },
      ]);
  }
  fail(
    id: UmlModelIdentity,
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
        path: (this.#paths.get(key(id)) ?? '/model') + (field ? '/properties/' + field : ''),
        resourceUri: id.resource,
        elementId: id.ref,
        hint:
          category === 'inconclusive'
            ? 'Supply complete native ordered/literal facts or increase the shared work limit;no order or missing fact is guessed.'
            : 'Use the explicitly selected native251 structural subset;unsupported facts remain preserved.',
      },
    ]);
  }
  #node(id: UmlModelIdentity) {
    this.spend();
    const found = this.#references.resolve(id);
    if (!found.ok) throw new SemanticDataError([found.diagnostic]);
    return found.element;
  }
  #referencesFor(id: UmlModelIdentity, field: string) {
    this.spend();
    const values = this.bound.relations().referenceSet(id, field);
    this.spend(values.length);
    return values;
  }
  #text(id: UmlModelIdentity, value: string, field = 'name') {
    this.spend(value.length + 1);
    if (value.length > 8000)
      this.fail(
        id,
        field,
        'native-structural-character-limit',
        'A structural classifier/literal caption exceeds8000characters.',
        'inconclusive',
      );
    return value;
  }
  bind(
    occurrence: UmlBindingProjection,
    presentationId: string,
    templates = false,
  ): {
    kind: DiagramNode['kind'];
    keyword: NativeStructuralTypeBinding['keyword'];
    body: string[];
    bodyPresentations: Record<string, MemberPresentation>;
    literals: NativeStructuralTypeBinding['literals'];
  } {
    const id = occurrence.element,
      element = this.#node(id);
    if (!this.supports(element.metaclass))
      this.fail(
        id,
        '',
        'native-structural-kind-unsupported',
        'Expected exact Enumeration,DataType or PrimitiveType.',
      );
    for (const field of ['ownedTemplateSignature', 'templateBinding'])
      if (!templates && this.#referencesFor(id, field).length)
        this.fail(
          id,
          field,
          'native-structural-template-unsupported',
          'Template header notation needs the separately selected richer template mode.',
        );
    this.#text(id, String(element.properties.name?.[0] ?? ''));
    // UML 2.5.1 §10.2.4 uses these keywords as classifiers' notation.
    // Applications with the same names may still exist independently.
    const kind = element.metaclass === 'Enumeration' ? 'enumeration' : 'datatype';
    const keyword =
      element.metaclass === 'Enumeration'
        ? 'enumeration'
        : element.metaclass === 'PrimitiveType'
          ? 'primitive'
          : 'dataType';
    const body: string[] = [],
      bodyPresentations: Record<string, MemberPresentation> = {},
      literals: NativeStructuralTypeBinding['literals'][number][] = [];
    if (element.metaclass === 'Enumeration') {
      // UML 2.5.1 §§10.2.4 and 10.5.3.4 display one literal per row.
      // An inverse membership set can establish the items but supplies no order.
      const members = this.#referencesFor(id, 'ownedLiteral');
      const order = orderedNativeSubset({
        members,
        stored: element.properties.ownedLiteral,
        spend: () => this.spend(),
        resolve: (atom) => {
          const ref = atom as { ref: string; resource?: string };
          return { resource: ref.resource ?? id.resource, ref: ref.ref };
        },
        missingOrder: () =>
          new SemanticDataError([
            {
              severity: 'error',
              category: 'inconclusive',
              code: 'native-enumeration-order-inconclusive',
              path: this.#paths.get(key(id)) + '/properties/ownedLiteral',
              resourceUri: id.resource,
              elementId: id.ref,
              message: 'Multiple EnumerationLiterals have no established native order.',
              hint: 'Supply the native ordered ownedLiteral array;record storage order is not semantic order.',
            },
          ]),
      });
      for (const literal of order) {
        const entry = this.#node(literal);
        if (entry.metaclass !== 'EnumerationLiteral')
          this.fail(
            literal,
            '',
            'native-enumeration-literal-kind',
            'An owned literal must be an exact EnumerationLiteral.',
            'invalid-model',
          );
        const text = this.#text(literal, String(entry.properties.name?.[0] ?? '')),
          index = body.length;
        body.push(text);
        bodyPresentations[index] = { display: text, literalPrefix: true, displayKind: 'field' };
        literals.push({ element: literal, memberKey: `body.${index}`, text });
      }
    }
    this.bindings.push({
      presentationId,
      occurrenceId: occurrence.id,
      element: id,
      metaclass: element.metaclass,
      keyword,
      keywordIsProfileApplication: false,
      literals,
    });
    return { kind, keyword, body, bodyPresentations, literals };
  }
  members(rows: readonly Member[]): void {
    for (const row of rows)
      this.spend(
        1 + (typeof row === 'string' ? row.length : (row.display?.length ?? row.name.length)),
      );
  }
  relationship(
    occurrence: UmlBindingProjection,
    kinds: readonly string[],
    nodeCount: number,
  ): void {
    this.spend(4 + 2 * nodeCount);
    if (occurrence.metaclass === 'Generalization' && !kinds.every((kind) => this.supports(kind)))
      this.fail(
        occurrence.element,
        'general',
        'native-structural-generalization-kind',
        'Only compatible native DataType-family Generalization is included;no cross-kind interpretation is supplied.',
      );
  }
}
