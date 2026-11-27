import { getUmlMetamodelCatalog, type UmlMetamodelCatalog } from './catalog.js';
import { immutableData } from './immutable.js';
import { nativeWorkConsumer } from './native-work.js';
import { SemanticResourceRepository } from './repository.js';
import {
  SemanticDataError, SemanticReferenceIndex,
  type SemanticDiagnostic, type UmlModelDocument, type UmlModelReference,
} from './resources.js';
import { getNativeStructuralPolicy } from './structural-policy.js';

export interface NativeMultiplicity {
  readonly lower: string;
  readonly upper: string | '*';
  readonly isOrdered: boolean;
  readonly isUnique: boolean;
  readonly collectionKind: 'Set' | 'OrderedSet' | 'Bag' | 'Sequence';
}

export type NativeMultiplicityResult =
  | { readonly status: 'computed'; readonly multiplicity: NativeMultiplicity; readonly diagnostics: readonly SemanticDiagnostic[] }
  | { readonly status: 'invalid' | 'inconclusive'; readonly diagnostics: readonly SemanticDiagnostic[] };

type Resolved = Extract<ReturnType<SemanticReferenceIndex['resolve']>, { ok: true }>;
type BoundProperty = 'lowerValue' | 'upperValue';
type Bound = bigint | '*';

const collectionKinds = {
  unordered: { unique: 'Set', repeated: 'Bag' },
  ordered: { unique: 'OrderedSet', repeated: 'Sequence' },
} as const;

function identityKey(resource: string, id: string): string {
  return JSON.stringify([resource, id]);
}

/**
 * Literal and absent-bound queries for UML 2.5 and 2.5.1 MultiplicityElement.
 * UML 2.5.1 §§7.5.3.2 and 7.8.8 and the normative UML XMI
 * (https://www.omg.org/spec/UML/20161101/UML.xmi) define the bounds and flags.
 */
export class NativeMultiplicityIndex {
  readonly document: UmlModelDocument;
  readonly capabilities = immutableData({
    literalMultiplicity: true, intervalQueries: true, collectionKind: true,
    arbitraryExpressionEvaluation: false, collectionContents: false, fullModelValidation: false,
  } as const);

  #catalog: UmlMetamodelCatalog;
  #references: SemanticReferenceIndex;
  #paths = new Map<string, string>();
  #consumeWork?: () => void;

  constructor(document: UmlModelDocument, options: { readonly consumeWork?: () => void } = {}) {
    this.#consumeWork = nativeWorkConsumer(options.consumeWork);
    getNativeStructuralPolicy(document.umlVersion, 'multiplicity-policy-unavailable');
    this.document = new SemanticResourceRepository(document).snapshot();
    this.#catalog = getUmlMetamodelCatalog(this.document.umlVersion);
    this.#references = new SemanticReferenceIndex(this.document);
    for (const [ri, resource] of this.document.resources.entries()) {
      for (const [ei, element] of resource.elements.entries()) {
        this.#consumeWork?.();
        this.#paths.set(identityKey(resource.uri, element.id), `/resources/${ri}/elements/${ei}`);
      }
    }
    Object.freeze(this);
  }

  #resolve(reference: UmlModelReference, fromResourceUri?: string): Resolved {
    this.#consumeWork?.();
    const result = this.#references.resolve(reference, fromResourceUri);
    if (!result.ok) throw new SemanticDataError([result.diagnostic]);
    return result;
  }

  #issue(
    subject: Resolved, field: string, code: string, message: string,
    category: SemanticDiagnostic['category'] = 'invalid-model',
  ): SemanticDiagnostic {
    const resourceUri = subject.target.resource;
    const elementId = subject.element.id;
    const path = this.#paths.get(identityKey(resourceUri, elementId))! + (field ? '/properties/' + field : '/metaclass');
    const hint = category === 'inconclusive'
      ? 'Supply an evaluable native bound or use an implemented evaluator;no valid multiplicity is inferred.'
      : 'Repair the native value or bound expression;diagram captions do not supply missing facts.';
    return { severity: 'error', category, code, message, path, resourceUri, elementId, hint };
  }

  #checkSubject(subject: Resolved): SemanticDiagnostic | undefined {
    const type = subject.element.metaclass;
    if (this.#catalog.isSubtypeOf(type, 'MultiplicityElement')) return undefined;
    return this.#issue(subject, '', 'not-a-multiplicity-element', `'${type}' is not a MultiplicityElement.`);
  }

  #bound(subject: Resolved, field: BoundProperty, diagnostics: SemanticDiagnostic[]): Bound | undefined {
    this.#consumeWork?.();
    const values = subject.element.properties[field] ?? [];
    const lower = field === 'lowerValue';
    // UML 2.5.1 §12.4.2, ExtensionEnd::lowerBound() redefines the
    // general absent-expression default. Its XMI ID is ExtensionEnd-lowerBound.
    if (values.length === 0) return lower && this.#catalog.isSubtypeOf(subject.element.metaclass, 'ExtensionEnd') ? 0n : 1n;
    if (values.length !== 1) {
      diagnostics.push(this.#issue(subject, field, 'native-property-cardinality', `MultiplicityElement-${field} has upper bound1.`));
      return;
    }
    const atom = values[0];
    if (!atom || typeof atom !== 'object' || !('ref' in atom)) {
      diagnostics.push(this.#issue(subject, field, 'native-property-type', `MultiplicityElement-${field} requires a ValueSpecification reference.`));
      return;
    }
    const target = this.#resolve(atom, subject.target.resource);
    const type = target.element.metaclass;
    if (!this.#catalog.isSubtypeOf(type, 'ValueSpecification')) {
      diagnostics.push(this.#issue(subject, field, 'native-property-type', `'${type}' is not a ValueSpecification.`));
      return;
    }
    const expected = lower ? 'LiteralInteger' : 'LiteralUnlimitedNatural';
    if (type !== expected) {
      // The UML 2.5.1 lower_is_integer and upper_is_unlimitedNatural
      // constraints depend on query results. Unknown expressions remain
      // passive and leave the bound inconclusive.
      if (this.#catalog.isSubtypeOf(type, 'LiteralSpecification')) {
        const constraint = lower ? 'MultiplicityElement-lower_is_integer' : 'MultiplicityElement-upper_is_unlimitedNatural';
        const query = lower ? 'integerValue' : 'unlimitedValue';
        diagnostics.push(this.#issue(subject, field, constraint, `'${type}' does not provide the required ${query} query result.`));
      } else {
        diagnostics.push(this.#issue(subject, field, 'multiplicity-bound-inconclusive', `Evaluation of '${type}' as a bound is not implemented.`, 'inconclusive'));
      }
      return;
    }
    const scalar = target.element.properties.value;
    // UML 2.5.1 §§8.6.9 and 8.6.14 define the default for an omitted literal
    // scalar. An explicitly empty scalar array fails its cardinality check.
    if (scalar === undefined) return 0n;
    if (scalar.length !== 1) {
      diagnostics.push(this.#issue(target, 'value', 'native-property-cardinality', `${type}-value requires one scalar value.`));
      return;
    }
    const value = scalar[0];
    if (!lower && value && typeof value === 'object' && 'unlimited' in value) return '*';
    if (!value || typeof value !== 'object' || !('integer' in value)) {
      const domain = lower ? 'integer' : 'nonnegative integer or unlimited';
      diagnostics.push(this.#issue(target, 'value', 'native-property-type', `${type}-value requires an exact ${domain} atom.`));
      return;
    }
    const integer = BigInt(value.integer);
    if (!lower && integer < 0n) {
      diagnostics.push(this.#issue(target, 'value', 'native-unlimited-natural-domain', 'UnlimitedNatural finite values must be nonnegative.'));
      return;
    }
    return integer;
  }

  #flag(subject: Resolved, name: 'isOrdered' | 'isUnique', diagnostics: SemanticDiagnostic[]): boolean | undefined {
    this.#consumeWork?.();
    const stored = subject.element.properties[name];
    if (stored === undefined) {
      const declared = this.#catalog.property(subject.element.metaclass, name).declaredDefault;
      if (declared?.kind !== 'LiteralBoolean') throw new Error('Pinned multiplicity Boolean default is unavailable.');
      return declared.value === 'true';
    }
    if (stored.length !== 1) {
      diagnostics.push(this.#issue(subject, name, 'native-property-cardinality', `MultiplicityElement-${name} requires one Boolean value.`));
      return;
    }
    if (typeof stored[0] !== 'boolean') {
      diagnostics.push(this.#issue(subject, name, 'native-property-type', `MultiplicityElement-${name} requires a Boolean.`));
      return;
    }
    return stored[0];
  }

  inspect(reference: UmlModelReference, fromResourceUri?: string): NativeMultiplicityResult {
    const subject = this.#resolve(reference, fromResourceUri);
    const issue = this.#checkSubject(subject);
    if (issue) return immutableData({ status: 'invalid', diagnostics: [issue] });
    const diagnostics: SemanticDiagnostic[] = [];
    const lower = this.#bound(subject, 'lowerValue', diagnostics);
    const upper = this.#bound(subject, 'upperValue', diagnostics);
    const isOrdered = this.#flag(subject, 'isOrdered', diagnostics);
    const isUnique = this.#flag(subject, 'isUnique', diagnostics);
    if (typeof lower === 'bigint' && lower < 0n) {
      diagnostics.push(this.#issue(subject, 'lowerValue', 'MultiplicityElement-lower_ge_0', 'The lower bound must be nonnegative.'));
    }
    if (typeof lower === 'bigint' && typeof upper === 'bigint' && upper < lower) {
      diagnostics.push(this.#issue(subject, 'upperValue', 'MultiplicityElement-upper_ge_lower', 'The upper bound must be at least the lower bound.'));
    }
    // UML 2.5.1 §7.5.3.2 derives lower and upper from the ValueSpecifications.
    // A serialized value for either derived property is checked as an assertion.
    for (const [field, bound] of [['lower', lower], ['upper', upper]] as const) {
      const stored = subject.element.properties[field];
      if (stored === undefined || bound === undefined) continue;
      const atom = stored[0];
      let actual: string | undefined;
      if (atom && typeof atom === 'object') {
        if ('integer' in atom) actual = atom.integer;
        else if ('unlimited' in atom) actual = '*';
      }
      if (stored.length !== 1 || actual !== bound.toString()) {
        diagnostics.push(this.#issue(subject, field, 'derived-multiplicity-mismatch', `Serialized MultiplicityElement-${field} disagrees with its native bound expression.`));
      }
    }
    if (diagnostics.length) {
      return immutableData({ status: diagnostics.some(diagnostic => diagnostic.category === 'invalid-model') ? 'invalid' : 'inconclusive', diagnostics });
    }
    const collectionKind = collectionKinds[isOrdered ? 'ordered' : 'unordered'][isUnique ? 'unique' : 'repeated'];
    return immutableData({
      status: 'computed',
      multiplicity: { lower: lower!.toString(), upper: upper!.toString(), isOrdered: isOrdered!, isUnique: isUnique!, collectionKind },
      diagnostics: [],
    });
  }

  multiplicity(reference: UmlModelReference, fromResourceUri?: string): NativeMultiplicity {
    const result = this.inspect(reference, fromResourceUri);
    if (result.status !== 'computed') throw new SemanticDataError(result.diagnostics);
    return result.multiplicity;
  }

  #queryBound(field: BoundProperty, reference: UmlModelReference, fromResourceUri?: string): string {
    const subject = this.#resolve(reference, fromResourceUri);
    const issue = this.#checkSubject(subject);
    if (issue) throw new SemanticDataError([issue]);
    const diagnostics: SemanticDiagnostic[] = [];
    const value = this.#bound(subject, field, diagnostics);
    if (diagnostics.length || value === undefined) throw new SemanticDataError(diagnostics);
    return value.toString();
  }

  /** Evaluate the lower query independently of the upper expression. */
  lowerBound(reference: UmlModelReference, fromResourceUri?: string): string {
    return this.#queryBound('lowerValue', reference, fromResourceUri);
  }

  /** Evaluate the upper query independently of the lower expression. */
  upperBound(reference: UmlModelReference, fromResourceUri?: string): string | '*' {
    return this.#queryBound('upperValue', reference, fromResourceUri);
  }

  isMultivalued(reference: UmlModelReference, fromResourceUri?: string): boolean {
    const { upper } = this.multiplicity(reference, fromResourceUri);
    return upper === '*' || BigInt(upper) > 1n;
  }

  includesMultiplicity(reference: UmlModelReference, other: UmlModelReference, fromResourceUri?: string): boolean {
    const a = this.multiplicity(reference, fromResourceUri);
    const b = this.multiplicity(other, fromResourceUri);
    return BigInt(a.lower) <= BigInt(b.lower) && (a.upper === '*' || (b.upper !== '*' && BigInt(a.upper) >= BigInt(b.upper)));
  }

  compatibleWith(reference: UmlModelReference, other: UmlModelReference, fromResourceUri?: string): boolean {
    // UML 2.5.1 MultiplicityElement-compatibleWith asks whether the argument
    // includes the receiver's interval, so the inclusion query reverses them.
    return this.includesMultiplicity(other, reference, fromResourceUri);
  }

  is(reference: UmlModelReference, lower: string, upper: string | '*', fromResourceUri?: string): boolean {
    if (typeof lower !== 'string' || !/^[+-]?\d+$/.test(lower)) {
      throw new SemanticDataError([{
        severity: 'error', category: 'malformed-transport', code: 'integer-bound-argument-required', path: '',
        message: 'The lower query argument requires an exact integer string.',
        hint: 'Use a signed decimal string for the native Integer parameter.',
      }]);
    }
    const expectedLower = BigInt(lower).toString();
    const expectedUpper = upper === '*' ? '*' : this.#count(upper);
    const bound = this.multiplicity(reference, fromResourceUri);
    return bound.lower === expectedLower && bound.upper === expectedUpper;
  }

  allowsCount(reference: UmlModelReference, count: string, fromResourceUri?: string): boolean {
    const bound = this.multiplicity(reference, fromResourceUri);
    const n = BigInt(this.#count(count));
    return BigInt(bound.lower) <= n && (bound.upper === '*' || n <= BigInt(bound.upper));
  }

  #count(value: string): string {
    this.#consumeWork?.();
    if (typeof value !== 'string' || !/^\+?\d+$/.test(value)) {
      throw new SemanticDataError([{
        severity: 'error', category: 'malformed-transport', code: 'nonnegative-count-required', path: '',
        message: 'A count requires an exact nonnegative decimal string.',
        hint: 'Use a decimal string rather than a JavaScript number or negative/unlimited count.',
      }]);
    }
    return BigInt(value).toString();
  }
}
