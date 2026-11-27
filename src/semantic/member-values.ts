import { z } from 'zod';
import { getUmlMetamodelCatalog } from './catalog.js';
import { nativeDefault } from './defaults.js';
import { formatLiteralCaption, literalCaptionQueries } from './literal-notation.js';
import { NativePrimitiveTypeIndex } from './primitive-types.js';
import { NativeValueSpecificationIndex, type NativeValueQueryValue } from './value-specifications.js';
import {
  SemanticDataError,
  SemanticReferenceIndex,
  type SemanticDiagnostic,
  type UmlModelElement,
} from './resources.js';
import type { UmlModelIdentity } from './ownership.js';
import type { SemanticWorkspaceBindings } from './workspace.js';

export const nativeMemberValueOptionsSchema = z.strictObject({
  showMemberValues: z
    .boolean()
    .optional()
    .describe(
      'Opt-in native251 literal Property/Parameter defaults and Parameter stream/exception/effect notation;default false.',
    )
    .meta({ default: false }),
  maxValueSteps: z
    .number()
    .int()
    .min(1)
    .max(Number.MAX_SAFE_INTEGER)
    .optional()
    .describe(
      'Shared selected member-value facts,queries,compatibility and literal text work;default100000. Native query limits also apply.',
    )
    .meta({ default: 100000 }),
});
export function parseNativeMemberValueOptions(input: unknown) {
  const fields = input as Record<string, unknown>;
  const parsed = nativeMemberValueOptionsSchema.safeParse({
    showMemberValues: fields?.showMemberValues,
    maxValueSteps: fields?.maxValueSteps,
  });
  if (!input || typeof input !== 'object' || Array.isArray(input) || !parsed.success) {
    throw new SemanticDataError([
      {
        severity: 'error',
        category: 'malformed-transport',
        code: 'native-member-value-options',
        path: '/options',
        message:
          'Member values need a boolean display flag and a positive safe-integer shared work limit.',
        hint: 'Use showMemberValues(default false) and maxValueSteps(default100000).',
      },
    ]);
  }
  return {
    showMemberValues: parsed.data.showMemberValues === true,
    maxValueSteps: parsed.data.maxValueSteps ?? 100000,
  };
}
export interface NativeMemberValueContext {
  readonly presentationId: string;
  readonly occurrenceId: string;
  readonly memberKey: string;
  readonly viewClassifier: UmlModelIdentity;
  readonly operation?: UmlModelIdentity;
  readonly direction?: 'in' | 'out' | 'inout' | 'return';
}
export interface NativeMemberDefaultBinding {
  readonly element: UmlModelIdentity;
  readonly metaclass: string;
  readonly scalarStored: boolean;
  readonly value: NativeValueQueryValue;
  readonly text: string;
  readonly valueType?: UmlModelIdentity;
  readonly declaredValueType?: UmlModelIdentity;
  readonly cardinality: '0' | '1';
}
export interface NativeMemberValueBinding extends NativeMemberValueContext {
  readonly member: UmlModelIdentity;
  readonly kind: 'property' | 'parameter';
  readonly declaredType?: UmlModelIdentity;
  readonly effectiveType?: UmlModelIdentity;
  readonly hasDefault: boolean;
  readonly defaultValue?: NativeMemberDefaultBinding;
  readonly parameterFlags?: {
    readonly isStream: boolean;
    readonly isException: boolean;
    readonly effect?: string;
    readonly stored: readonly string[];
  };
}
const key = (id: UmlModelIdentity) => JSON.stringify([id.resource, id.ref]);
const numeric = (kind: string) => ['integer', 'real', 'unlimitedNatural'].includes(kind);

/**
 * UML 2.5.1 §§9.4.4 and 9.5.4 place Parameter and Property defaults
 * in their member rows. §8.2.4 defines scalar literal notation. The
 * projection records its value and Type while retaining the source reference.
 */
export class NativeMemberValues {
  readonly bindings: NativeMemberValueBinding[] = [];
  #references: SemanticReferenceIndex;
  #catalog = getUmlMetamodelCatalog('2.5.1');
  #values: NativeValueSpecificationIndex;
  #primitives: NativePrimitiveTypeIndex;
  #paths = new Map<string, string>();
  #steps = 0;
  constructor(
    readonly bound: SemanticWorkspaceBindings,
    readonly maxSteps: number,
  ) {
    const document = bound.document.model;
    this.#references = new SemanticReferenceIndex(document);
    this.#values = new NativeValueSpecificationIndex(bound.relations(), {
      maxSteps,
      maxStringLength: 8000,
      consumeWork: () => this.#spend(),
    });
    this.#primitives = new NativePrimitiveTypeIndex(bound.relations());
    for (const [ri, resource] of document.resources.entries()) {
      for (const [ei, element] of resource.elements.entries()) {
        this.#paths.set(
          key({ resource: resource.uri, ref: element.id }),
          `/model/resources/${ri}/elements/${ei}`,
        );
      }
    }
  }
  #fail(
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
        path: (this.#paths.get(key(id)) ?? '/model') + (field ? '/properties/' + field : ''),
        resourceUri: id.resource,
        elementId: id.ref,
        relatedElements,
        message,
        hint:
          category === 'invalid-model'
            ? 'Repair the native scalar,known default Type or stored default cardinality;no partial workspace/bundle was published.'
            : category === 'inconclusive'
              ? 'Supply a known standard primitive domain,an evaluable literal value or a larger maxValueSteps limit;no conversion or missing value is guessed.'
              : 'Use one of the six supported native literal defaults;opaque/executable values remain preserved without evaluation.',
      },
    ]);
  }
  #spend(amount = 1): void {
    this.#steps += amount;
    if (this.#steps > this.maxSteps) {
      throw new SemanticDataError([
        {
          severity: 'error',
          category: 'inconclusive',
          code: 'native-member-value-budget',
          path: '/options/maxValueSteps',
          message: `Member-value projection exhausted its shared ${this.maxSteps}-step budget.`,
          hint: 'Increase maxValueSteps or select fewer/shorter default/modifier rows;no partial bundle is returned.',
        },
      ]);
    }
  }
  occurrence(): void {
    this.#spend();
  }
  #node(id: UmlModelIdentity): UmlModelElement {
    const result = this.#references.resolve(id);
    if (!result.ok) throw new SemanticDataError([result.diagnostic]);
    return result.element;
  }
  #scalar(node: UmlModelElement, field: string) {
    return (
      node.properties[field]?.[0] ??
      nativeDefault(this.#catalog.property(node.metaclass, field), this.#catalog)
    );
  }
  #domain(
    member: UmlModelIdentity,
    literal: UmlModelIdentity,
    value: NativeValueQueryValue,
    required: UmlModelIdentity,
    field: string,
    declaredTypeAvailable = false,
  ): void {
    this.#spend();
    if (value.kind === 'null') return;
    const binding = this.#primitives.lookup(required);
    if (!binding) {
      // An explicit ValueSpecification Type can establish native conformance
      // without deriving a custom domain from a label or interpreting its body.
      if (declaredTypeAvailable) return;
      this.#fail(
        member,
        field,
        'native-default-type-inconclusive',
        'A custom default target needs an explicit native ValueSpecification Type;no domain is inferred from its name.',
        'inconclusive',
        [literal, required],
      );
    }
    if (binding.kind === value.kind) return;
    if (numeric(binding.kind) && numeric(value.kind)) {
      const impossible =
        (binding.kind === 'unlimitedNatural' && value.kind === 'integer' && BigInt(value.value) < 0n) ||
        (value.kind === 'unlimitedNatural' && value.value === '*');
      if (!impossible)
        this.#fail(
          member,
          field,
          'native-default-type-inconclusive',
          'Cross-numeric default assignment requires a conversion interpretation outside this selected view.',
          'inconclusive',
          [literal, required],
        );
    }
    this.#fail(
      member,
      field,
      'native-default-type-incompatible',
      'A known literal value is outside the required disjoint standard primitive domain.',
      'invalid-model',
      [literal, required],
    );
  }
  #default(
    member: UmlModelIdentity,
    literal: UmlModelIdentity,
    effectiveType: UmlModelIdentity | undefined,
    resolveValueType?: (literal: UmlModelIdentity) => UmlModelIdentity | undefined,
  ): NativeMemberDefaultBinding {
    this.#spend();
    const node = this.#node(literal),
      query = literalCaptionQueries[node.metaclass];
    if (!query)
      this.#fail(
        literal,
        '',
        'native-default-notation-unsupported',
        `Default '${node.metaclass}' is preserved but is not a supported literal caption.`,
      );
    const result = this.#values.query(literal, query);
    const value: NativeValueQueryValue =
      node.metaclass === 'LiteralNull' ? { kind: 'null' } : result.value;
    if (value.kind === 'null' && node.metaclass !== 'LiteralNull') {
      this.#fail(
        literal,
        'value',
        'native-default-scalar-inconclusive',
        'This non-null literal has no scalar denotation;OCL null is not an empty String or a numeric zero.',
        'inconclusive',
      );
    }
    const declaredValueType = this.bound.relations().referenceSet(literal, 'type')[0];
    const valueType = resolveValueType ? resolveValueType(literal) : declaredValueType;
    if (value.kind !== 'null') {
      for (const type of [valueType, effectiveType]) {
        if (type && this.bound.relations().referenceSet(type, 'templateParameter').length) {
          this.#fail(
            member,
            'defaultValue',
            'native-default-type-inconclusive',
            'Default assignment still refers to an unbound classifier formal;select a supported effective binding context.',
            'inconclusive',
            [literal, type],
          );
        }
      }
    }
    if (valueType) this.#domain(literal, literal, value, valueType, 'type', true);
    if (effectiveType)
      this.#domain(member, literal, value, effectiveType, 'defaultValue', valueType !== undefined);
    if (valueType && effectiveType && value.kind !== 'null') {
      this.#spend();
      if (
        !this.bound.classifiers().conformsTo(valueType, effectiveType, undefined, () => this.#spend())
      ) {
        this.#fail(
          member,
          'defaultValue',
          'native-default-type-incompatible',
          'The explicit native ValueSpecification Type does not conform to the selected effective member Type.',
          'invalid-model',
          [literal, valueType, effectiveType],
        );
      }
    }
    // UML 2.5.1 §8.2.3 describes the empty value of LiteralNull. This
    // cardinality describes the literal denotation. Model admission checks
    // the stored default reference and the member's bounds independently.
    const cardinality = value.kind === 'null' ? '0' : '1';
    const text = formatLiteralCaption(value);
    this.#spend(text.length + 3);
    if (text.length > 8000)
      this.#fail(
        literal,
        'value',
        'native-member-value-character-limit',
        'Escaped literal default text exceeds the existing 8000-character row bound.',
        'inconclusive',
      );
    return {
      element: literal,
      metaclass: node.metaclass,
      scalarStored: Object.hasOwn(node.properties, 'value'),
      value,
      text,
      ...(valueType ? { valueType } : {}),
      ...(declaredValueType ? { declaredValueType } : {}),
      cardinality,
    };
  }
  caption(
    member: UmlModelIdentity,
    effectiveType: UmlModelIdentity | undefined,
    context: NativeMemberValueContext,
    resolveValueType?: (literal: UmlModelIdentity) => UmlModelIdentity | undefined,
  ): { defaultText: string; modifiers: readonly string[] } {
    this.#spend();
    const node = this.#node(member),
      declaredType = this.bound.relations().referenceSet(member, 'type')[0];
    const defaults = this.bound.relations().referenceSet(member, 'defaultValue');
    const defaultValue = defaults[0]
      ? this.#default(member, defaults[0], effectiveType, resolveValueType)
      : undefined;
    const modifiers: string[] = [];
    let parameterFlags: NativeMemberValueBinding['parameterFlags'];
    if (node.metaclass === 'Parameter') {
      this.#spend(3);
      const isStream = this.#scalar(node, 'isStream') === true,
        isException = this.#scalar(node, 'isException') === true,
        effect = this.#scalar(node, 'effect') as string | undefined;
      parameterFlags = {
        isStream,
        isException,
        ...(effect === undefined ? {} : { effect }),
        stored: ['isStream', 'isException', 'effect'].filter((field) =>
          Object.hasOwn(node.properties, field),
        ),
      };
      if (isStream) modifiers.push('stream');
      if (isException) modifiers.push('exception');
      if (effect !== undefined) modifiers.push('effect=' + effect);
    }
    this.#spend(modifiers.join(', ').length);
    this.bindings.push({
      ...context,
      member,
      kind: node.metaclass === 'Parameter' ? 'parameter' : 'property',
      ...(declaredType ? { declaredType } : {}),
      ...(effectiveType ? { effectiveType } : {}),
      hasDefault: defaults.length > 0,
      ...(defaultValue ? { defaultValue } : {}),
      ...(parameterFlags ? { parameterFlags } : {}),
    });
    return { defaultText: defaultValue ? ' = ' + defaultValue.text : '', modifiers };
  }
}
