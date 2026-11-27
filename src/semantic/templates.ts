import {
  buildNativeClassifierComposition,
  classifierCompositionCycleBindings,
  type NativeClassifierComposition,
} from './template-composition.js';
import {
  templateEffectiveCandidate,
  validateTemplateCandidateFacets,
  type NativeTemplateEffectiveReport,
  type NativeTemplateEffectiveViolation,
} from './template-effective.js';
import {
  buildNativeTemplateTransfer, templateTransferFragments,
  type NativeTemplateTransfer, type TemplateTransferProjection,
} from './template-transfer.js';
import { nativeOrdinaryTemplateUsePropertyIds, ordinaryTemplateUseRole } from './template-use-policy.js';
import {
  exposedParameterScope,
  isTemplateSpecification,
  templateOwnershipContext,
  type TemplateScopeGraph,
} from './template-scopes.js';
import { nativeWorkConsumer } from './native-work.js';
import { nativeDefault } from './defaults.js';
import { getUmlMetamodelCatalog, type UmlMetamodelCatalog } from './catalog.js';
import { NativeClassifierIndex } from './classifiers.js';
import { immutableData } from './immutable.js';
import { NativeOwnershipIndex, type UmlModelIdentity } from './ownership.js';
import {
  SemanticDataError,
  SemanticReferenceIndex,
  type SemanticDiagnostic,
  type UmlModelDocument,
  type UmlModelElement,
  type UmlModelReference,
} from './resources.js';
interface Node {
  readonly identity: UmlModelIdentity;
  readonly element: UmlModelElement;
  readonly path: string;
}
type Work = () => void;
const key = (r: UmlModelIdentity) => JSON.stringify([r.resource, r.ref]);
export interface NativeTemplateBinding {
  readonly binding: UmlModelIdentity;
  readonly signature: UmlModelIdentity;
  /** Membership projection;only explicit/owned-only orders establish sequence. */
  readonly formalOrder: 'explicit' | 'owned-only' | 'unspecified';
  readonly parameters: readonly {
    readonly formal: UmlModelIdentity;
    readonly parameteredElement: UmlModelIdentity;
    readonly actual?: UmlModelIdentity;
    readonly origin: 'explicit' | 'default' | 'unbound';
  }[];
  readonly complete: boolean;
}
export interface NativeTemplateStatus {
  readonly nativeIsTemplate: boolean;
  readonly effectiveTemplate: boolean;
  readonly bindingStatus: 'none' | 'complete' | 'partial';
  readonly bindings: readonly NativeTemplateBinding[];
}
export interface NativeTemplateScopeReport {
  readonly status: 'pass-facet' | 'invalid' | 'inconclusive';
  readonly typedReferences: number;
  readonly ordinaryReferences: number;
  readonly exposedReferences: number;
  readonly diagnostics: readonly SemanticDiagnostic[];
  readonly fullOrdinaryTemplateUseSemantics: false;
  readonly fullTemplateAccessSemantics: false;
  readonly fullModelValidation: false;
}
export interface NativeTemplateReport {
  readonly status: 'pass-facet' | 'invalid' | 'inconclusive';
  readonly signatures: number;
  readonly parameters: number;
  readonly bindings: number;
  readonly diagnostics: readonly SemanticDiagnostic[];
  readonly fullTemplateSemantics: false;
  readonly fullModelValidation: false;
}
/** Query native template declarations, scopes and binding roles from UML 2.5.1 §7.3. */
export class NativeTemplateIndex {
  readonly classifiers: NativeClassifierIndex;
  readonly document: UmlModelDocument;
  readonly maxSteps: number;
  readonly maxTemplateBindings: number;
  readonly capabilities = immutableData({
    statusQueries: true,
    inheritedClassifierTemplateStatus: true,
    parameterExposureQueries: true,
    bindingDefaults: true,
    genericTemplateConstraints: true,
    inheritedParameterMembership: true,
    classifierTemplateChecks: true,
    signatureAncestorCoverage: true,
    effectiveClassifierDefaultChecks: true,
    typedTemplateUseChecks: true,
    ordinaryTemplateUseChecks: true,
    ordinaryUsePropertyIds: nativeOrdinaryTemplateUsePropertyIds,
    fullOrdinaryTemplateUseSemantics: false,
    ownershipAndClassifierExposureChecks: true,
    effectiveDefaultExposureChecks: true,
    copySubstitutionTransfer: true,
    classifierComposition: true,
    knownEffectiveTransferChecks: true,
    fullEffectiveTemplateValidation: false,
    fullTemplateExpansionSemantics: false,
    fullTemplateAccessSemantics: false,
    fullTemplateSemantics: false,
    fullModelValidation: false,
  } as const);
  #consumeWork?: () => void;
  #catalog: UmlMetamodelCatalog;
  #references: SemanticReferenceIndex;
  #ownership: NativeOwnershipIndex;
  #nodes = new Map<string, Node>();
  #coreReport?: NativeTemplateReport;
  #report?: NativeTemplateReport;
  #effectiveReport?: NativeTemplateEffectiveReport;
  #compositions = new Map<string, NativeClassifierComposition>();
  #scopeReport?: NativeTemplateScopeReport;
  #scopeKinds = new Map<string, boolean>();
  constructor(
    input: UmlModelDocument | NativeClassifierIndex,
    options: {
      readonly maxSteps?: number;
      readonly maxTemplateBindings?: number;
      readonly consumeWork?: () => void;
    } = {},
  ) {
    this.#consumeWork = nativeWorkConsumer(options.consumeWork);
    this.maxSteps = options.maxSteps ?? 100000;
    this.maxTemplateBindings = options.maxTemplateBindings ?? 64;
    if (!Number.isSafeInteger(this.maxTemplateBindings) || this.maxTemplateBindings < 1)
      throw new SemanticDataError([
        {
          severity: 'error',
          category: 'malformed-transport',
          code: 'invalid-template-binding-budget',
          path: '/options/maxTemplateBindings',
          message: 'Effective template validation needs a positive safe-integer binding-count budget.',
          hint: 'Supply maxTemplateBindings as an explicit positive limit.',
        },
      ]);
    if (!Number.isSafeInteger(this.maxSteps) || this.maxSteps < 1)
      throw new SemanticDataError([
        {
          severity: 'error',
          category: 'malformed-transport',
          code: 'invalid-template-work-budget',
          path: '',
          message: 'Template work budget must be a positive safe integer.',
          hint: 'Supply a positive finite maxSteps.',
        },
      ]);
    this.classifiers =
      input instanceof NativeClassifierIndex
        ? input
        : new NativeClassifierIndex(input, { maxSteps: this.maxSteps, consumeWork: this.#consumeWork });
    this.document = this.classifiers.document;
    this.#catalog = getUmlMetamodelCatalog(this.document.umlVersion);
    this.#references = new SemanticReferenceIndex(this.document);
    this.#ownership = new NativeOwnershipIndex(this.document, { consumeWork: this.#consumeWork });
    for (const [ri, r] of this.document.resources.entries())
      for (const [ei, e] of r.elements.entries()) {
        this.#consumeWork?.();
        const identity = immutableData({ resource: r.uri, ref: e.id });
        this.#nodes.set(key(identity), {
          identity,
          element: e,
          path: '/resources/' + ri + '/elements/' + ei,
        });
      }
    Object.freeze(this);
  }
  #node(reference: UmlModelReference, fromResourceUri?: string): Node {
    this.#consumeWork?.();
    const r = this.#references.resolve(reference, fromResourceUri);
    if (!r.ok) throw new SemanticDataError([r.diagnostic]);
    return this.#nodes.get(key(r.target))!;
  }
  #is(n: Node, type: string): boolean {
    this.#consumeWork?.();
    return this.#catalog.isSubtypeOf(n.element.metaclass, type);
  }
  #error(
    n: Node,
    field: string,
    code: string,
    message: string,
    category: SemanticDiagnostic['category'] = 'invalid-model',
  ): SemanticDataError {
    return new SemanticDataError([
      {
        severity: 'error',
        category,
        code,
        message,
        path: n.path + (field ? '/properties/' + field : ''),
        resourceUri: n.identity.resource,
        elementId: n.identity.ref,
        hint:
          category === 'inconclusive'
            ? 'Increase the explicit work limit or resolve the reported recursive/ordering dependency;no partial query result was published.'
            : category === 'unsupported-capability'
              ? 'Keep the native model and source issue intact;this query has no silently substituted compatibility interpretation.'
              : 'Repair actual signature/formal/default/actual identities and ownership;names do not imply parameter correspondence.',
      },
    ]);
  }
  #require(n: Node, type: string): Node {
    if (!this.#is(n, type))
      throw this.#error(n, '', 'not-a-native-' + type, 'This query requires a native ' + type + '.');
    return n;
  }
  #work(n: Node): Work {
    let steps = 0;
    return () => {
      this.#consumeWork?.();
      if (++steps > this.maxSteps)
        throw this.#error(
          n,
          '',
          'template-work-budget-exhausted',
          'Template query exceeded its ' + this.maxSteps + '-step work budget.',
          'inconclusive',
        );
    };
  }
  #refs(n: Node, field: string, spend: Work): readonly UmlModelIdentity[] {
    spend();
    const nativeField =
      field === 'template' && this.#is(n, 'RedefinableTemplateSignature') ? 'classifier' : field;
    const rs = this.classifiers.relations.referenceSet(n.identity, nativeField);
    for (const _ of rs) spend();
    return rs;
  }
  #one(n: Node, field: string, spend: Work, required = true): UmlModelIdentity | undefined {
    const rs = this.#refs(n, field, spend);
    if (rs.length > 1 || (required && !rs.length))
      throw this.#error(
        n,
        field,
        'template-required-reference',
        'Native template query requires ' +
          (required ? 'exactly one' : 'at most one') +
          ' ' +
          field +
          ' identity.',
      );
    return rs[0];
  }
  #raw(n: Node, field: string, spend: Work): readonly UmlModelIdentity[] {
    return (n.element.properties[field] ?? []).map((a) => {
      spend();
      return this.#node(a as UmlModelReference, n.identity.resource).identity;
    });
  }
  #parameters(root: Node, spend: Work): readonly UmlModelIdentity[] {
    interface Frame {
      node: Node;
      initialized: boolean;
      at: number;
      children: readonly UmlModelIdentity[];
      direct: Map<string, UmlModelIdentity>;
      inherited: Map<string, UmlModelIdentity>;
    }
    const frame = (node: Node): Frame => ({
        node,
        initialized: false,
        at: 0,
        children: [],
        direct: new Map(),
        inherited: new Map(),
      }),
      stack = [frame(root)],
      active = new Set<string>(),
      results = new Map<string, readonly UmlModelIdentity[]>();
    while (stack.length) {
      const f = stack[stack.length - 1]!,
        n = f.node;
      spend();
      if (!f.initialized) {
        this.#require(n, 'TemplateSignature');
        active.add(key(n.identity));
        for (const r of [...this.#raw(n, 'parameter', spend), ...this.#refs(n, 'ownedParameter', spend)])
          f.direct.set(key(r), r);
        f.children = this.#is(n, 'RedefinableTemplateSignature')
          ? this.#refs(n, 'extendedSignature', spend)
          : [];
        f.initialized = true;
      }
      if (f.at < f.children.length) {
        const child = f.children[f.at]!,
          id = key(child);
        if (active.has(id))
          throw this.#error(
            n,
            'extendedSignature',
            'template-signature-cycle',
            'Recursive signature inheritance requires an unresolved cyclic derivation interpretation.',
            'inconclusive',
          );
        const ready = results.get(id);
        if (!ready) {
          stack.push(frame(this.#node(child)));
          continue;
        }
        for (const p of ready) {
          spend();
          f.inherited.set(key(p), p);
        }
        f.at++;
        continue;
      }
      if (
        this.#is(n, 'RedefinableTemplateSignature') &&
        n.element.properties.inheritedParameter !== undefined
      ) {
        const actual = new Set(this.#raw(n, 'inheritedParameter', spend).map(key));
        if (actual.size !== f.inherited.size || [...f.inherited.keys()].some((k) => !actual.has(k)))
          throw this.#error(
            n,
            'inheritedParameter',
            'RedefinableTemplateSignature-inheritedParameter.1-spec',
            'Stored inheritedParameter assertions contradict the native derivation.',
          );
      }
      for (const [id, r] of f.inherited) f.direct.set(id, r);
      if (!f.direct.size)
        throw this.#error(
          n,
          'parameter',
          'template-required-reference',
          'A native TemplateSignature requires at least one formal parameter.',
        );
      results.set(key(n.identity), immutableData([...f.direct.values()]));
      active.delete(key(n.identity));
      stack.pop();
    }
    return results.get(key(root.identity))!;
  }
  parameterSet(reference: UmlModelReference, fromResourceUri?: string): readonly UmlModelIdentity[] {
    const n = this.#node(reference, fromResourceUri);
    return this.#parameters(n, this.#work(n));
  }
  #templateAncestors(n: Node, spend: Work): readonly Node[] {
    return this.#is(n, 'Classifier')
      ? this.classifiers.allParents(n.identity, undefined, spend).map((r) => this.#node(r))
      : [];
  }
  #nativeIsTemplate(n: Node, spend: Work): boolean {
    if (this.#one(n, 'ownedTemplateSignature', spend, false)) return true;
    return this.#templateAncestors(n, spend).some(
      (parent) => !!this.#one(parent, 'ownedTemplateSignature', spend, false),
    );
  }
  isTemplate(reference: UmlModelReference, fromResourceUri?: string): boolean {
    const n = this.#require(this.#node(reference, fromResourceUri), 'TemplateableElement');
    return this.#nativeIsTemplate(n, this.#work(n));
  }
  isTemplateParameter(reference: UmlModelReference, fromResourceUri?: string): boolean {
    const n = this.#require(this.#node(reference, fromResourceUri), 'ParameterableElement');
    return !!this.#one(n, 'templateParameter', this.#work(n), false);
  }
  parameterableElements(reference: UmlModelReference, fromResourceUri?: string): readonly UmlModelIdentity[] {
    const n = this.#require(this.#node(reference, fromResourceUri), 'TemplateableElement'),
      spend = this.#work(n),
      queue = [n.identity],
      seen = new Map<string, UmlModelIdentity>();
    for (let at = 0; at < queue.length; at++) {
      spend();
      for (const child of this.#ownership.ownedElements(queue[at]!)) {
        spend();
        if (!seen.has(key(child))) {
          seen.set(key(child), child);
          queue.push(child);
        }
      }
    }
    return immutableData([...seen.values()].filter((r) => this.#is(this.#node(r), 'ParameterableElement')));
  }
  #compatible(actual: Node, formal: Node, spend: Work): boolean {
    this.#require(actual, 'ParameterableElement');
    this.#require(formal, 'ParameterableElement');
    spend();
    if (this.#is(actual, 'Property'))
      throw this.#error(
        actual,
        'type',
        'Property-isCompatibleWith-spec',
        'The published Property compatibility formula references unresolved TypeElement;its native disposition is still required.',
        'unsupported-capability',
      );
    if (!this.#catalog.isSubtypeOf(actual.element.metaclass, formal.element.metaclass)) return false;
    // UML 2.5.1 §8.6.22.5 tests both the runtime metaclass and Type.
    // An explicitly typed value formal can receive a literal default.
    if (this.#is(actual, 'ValueSpecification')) {
      const type = this.#one(actual, 'type', spend, false),
        target = this.#one(formal, 'type', spend, false);
      if (!type || !target)
        throw this.#error(
          actual,
          'type',
          'ValueSpecification-isCompatibleWith-spec',
          'Native-null Type makes the ValueSpecification compatibility receiver invalid.',
        );
      const ancestors = this.classifiers.allParents(type);
      for (const _ of ancestors) spend();
      return key(type) === key(target) || ancestors.some((p) => key(p) === key(target));
    }
    return true;
  }
  isCompatibleWith(actual: UmlModelReference, formal: UmlModelReference, fromResourceUri?: string): boolean {
    const a = this.#node(actual, fromResourceUri),
      p = this.#node(formal, fromResourceUri);
    return this.#compatible(a, p, this.#work(a));
  }
  #boolean(n: Node, field: string): boolean {
    this.#consumeWork?.();
    const value =
      n.element.properties[field]?.[0] ??
      nativeDefault(this.#catalog.property(n.element.metaclass, field), this.#catalog);
    if (typeof value !== 'boolean')
      throw this.#error(
        n,
        field,
        'template-boolean-default-unavailable',
        'The selected native Boolean/default binding is unavailable.',
        'unsupported-capability',
      );
    return value;
  }
  #classifierParameter(
    n: Node,
    spend: Work,
    effectiveActuals?: readonly Node[],
  ): readonly SemanticDiagnostic[] {
    const diagnostics: SemanticDiagnostic[] = [],
      attempt = (f: () => void) => {
        try {
          f();
        } catch (e) {
          if (!(e instanceof SemanticDataError)) throw e;
          diagnostics.push(...e.diagnostics);
        }
      },
      cc = this.#refs(n, 'constrainingClassifier', spend),
      p = this.#node(this.#one(n, 'parameteredElement', spend)!),
      allow = this.#boolean(n, 'allowSubstitutable'),
      actuals: Node[] = effectiveActuals ? [...effectiveActuals] : [];
    spend();
    if (!effectiveActuals)
      for (const r of this.classifiers.relations.associationEndSet(
        n.identity,
        'A_formal_templateParameterSubstitution-templateParameterSubstitution',
      )) {
        spend();
        for (const a of this.#refs(this.#node(r), 'actual', spend)) actuals.push(this.#node(a));
      }
    const code = (name: string) => 'ClassifierTemplateParameter-' + name;
    attempt(() => {
      if (allow && !cc.length)
        throw this.#error(
          n,
          'constrainingClassifier',
          code('has_constraining_classifier'),
          'allowSubstitutable requires at least one actual constraining Classifier.',
        );
    });
    attempt(() => {
      if (
        this.#refs(p, 'feature', spend).length ||
        (!cc.length && this.classifiers.allParents(p.identity, undefined, spend).length)
      )
        throw this.#error(
          n,
          'parameteredElement',
          code('parametered_element_no_features'),
          'The parametered Classifier must have no direct Features,and without constraints it must have no model parents.',
        );
    });
    attempt(() => {
      if (actuals.some((a) => !this.#is(a, 'Classifier')))
        throw this.#error(
          n,
          'parameteredElement',
          code('actual_is_classifier'),
          'Every explicit substitution actual for this ClassifierTemplateParameter must be a Classifier.',
        );
    });
    attempt(() => {
      if (
        !this.#boolean(p, 'isAbstract') &&
        actuals.some((a) => {
          spend();
          return !this.#is(a, 'Classifier') || this.#boolean(a, 'isAbstract');
        })
      )
        throw this.#error(
          n,
          'parameteredElement',
          code('matching_abstract'),
          'A nonabstract parametered Classifier requires nonabstract Classifier actuals.',
        );
    });
    const accepts = (candidate: Node, contract: UmlModelIdentity): boolean => {
      spend();
      return (
        this.#is(candidate, 'Classifier') &&
        (key(candidate.identity) === key(contract) ||
          this.classifiers.conformsTo(candidate.identity, contract, undefined, spend) ||
          (allow && this.classifiers.isSubstitutableFor(candidate.identity, contract, undefined, spend)))
      );
    };
    attempt(() => {
      for (const actual of actuals)
        for (const contract of cc)
          if (!accepts(actual, contract))
            throw this.#error(
              n,
              'constrainingClassifier',
              code('constraining_classifiers_constrain_args'),
              'Every actual must equal,conform to,or be an allowed explicit substitute for every constraining Classifier.',
            );
    });
    attempt(() => {
      for (const contract of cc)
        if (!accepts(p, contract))
          throw this.#error(
            n,
            'constrainingClassifier',
            code('constraining_classifiers_constrain_parametered_element'),
            'The parametered Classifier must satisfy every constraining Classifier by identity,conformance or allowed explicit substitution.',
          );
    });
    return immutableData(diagnostics);
  }
  #signatureParents(n: Node, spend: Work): void {
    const classifier = this.#one(n, 'classifier', spend)!,
      needed = this.classifiers.allParents(classifier, undefined, spend).flatMap((r) => {
        const sig = this.#one(this.#node(r), 'ownedTemplateSignature', spend, false);
        return sig ? [sig] : [];
      });
    if (!needed.length) return;
    const seen = new Set<string>(),
      queue = [...this.#refs(n, 'extendedSignature', spend)];
    for (let at = 0; at < queue.length; at++) {
      spend();
      const r = queue[at]!,
        id = key(r);
      if (seen.has(id)) continue;
      seen.add(id);
      queue.push(...this.#refs(this.#node(r), 'extendedSignature', spend));
    }
    if (needed.some((r) => !seen.has(key(r))))
      throw this.#error(
        n,
        'extendedSignature',
        'RedefinableTemplateSignature-redefines_parents',
        'Extended signature closure must include the signature of every template-bearing model ancestor.',
      );
  }
  #binding(n: Node, spend: Work): NativeTemplateBinding {
    this.#require(n, 'TemplateBinding');
    const signature = this.#one(n, 'signature', spend)!,
      sig = this.#node(signature),
      parameters = this.#parameters(sig, spend),
      formals = new Set(parameters.map(key)),
      substitutions = new Map<string, UmlModelIdentity>();
    for (const r of this.#refs(n, 'parameterSubstitution', spend)) {
      const sub = this.#node(r),
        formal = this.#one(sub, 'formal', spend)!,
        actual = this.#one(sub, 'actual', spend)!;
      if (!formals.has(key(formal)))
        throw this.#error(
          sub,
          'formal',
          'TemplateBinding-parameter_substitution_formal',
          'Substitution formal is not a parameter of this binding signature.',
        );
      if (substitutions.has(key(formal)))
        throw this.#error(
          n,
          'parameterSubstitution',
          'TemplateBinding-one_parameter_substitution',
          'A signature formal has more than one substitution in this binding.',
        );
      const exposed = this.#one(this.#node(formal), 'parameteredElement', spend)!;
      if (!this.#compatible(this.#node(actual), this.#node(exposed), spend))
        throw this.#error(
          sub,
          'actual',
          'TemplateParameterSubstitution-must_be_compatible',
          'Actual is incompatible with its formal parameteredElement.',
        );
      substitutions.set(key(formal), actual);
    }
    for (const formal of parameters) {
      const f = this.#node(formal);
      if (this.#is(f, 'ClassifierTemplateParameter')) {
        const ds = this.#classifierParameter(f, spend);
        if (ds.length) throw new SemanticDataError(ds);
      }
    }
    // UML 2.5.1 §7.3.3.3 uses the default when the binding omits an
    // explicit substitution. The authored model still has no substitution record.
    const entries = parameters.map((formal) => {
      spend();
      const f = this.#node(formal),
        parameteredElement = this.#one(f, 'parameteredElement', spend)!,
        explicit = substitutions.get(key(formal)),
        fallback = this.#one(f, 'default', spend, false),
        actual = explicit ?? fallback;
      if (fallback && !this.#compatible(this.#node(fallback), this.#node(parameteredElement), spend))
        throw this.#error(
          f,
          'default',
          'TemplateParameter-must_be_compatible',
          'Formal default is incompatible with its parameteredElement.',
        );
      if (!explicit && fallback && this.#is(f, 'ClassifierTemplateParameter')) {
        const ds = this.#classifierParameter(f, spend, [this.#node(fallback)]);
        if (ds.length)
          throw new SemanticDataError(
            ds.map((d) =>
              d.category === 'invalid-model'
                ? {
                    ...d,
                    path: f.path + '/properties/default',
                    message: 'Implicit default actual in binding ' + n.identity.ref + ': ' + d.message,
                    hint: 'Supply a compatible explicit actual or repair the formal default;UML7.3.3.3uses the default as this binding actual. No synthetic substitution was stored.',
                  }
                : d,
            ),
          );
      }
      return {
        formal,
        parameteredElement,
        ...(actual ? { actual } : {}),
        origin: explicit ? ('explicit' as const) : fallback ? ('default' as const) : ('unbound' as const),
      };
    });
    const explicit = this.#raw(sig, 'parameter', spend),
      owned = this.#raw(sig, 'ownedParameter', spend),
      same = (a: readonly UmlModelIdentity[]) =>
        a.length === parameters.length &&
        new Set(a.map(key)).size === parameters.length &&
        a.every((r) => formals.has(key(r)));
    return immutableData({
      binding: n.identity,
      signature,
      formalOrder: same(explicit) ? 'explicit' : same(owned) ? 'owned-only' : 'unspecified',
      parameters: entries,
      complete: entries.every((p) => p.origin !== 'unbound'),
    });
  }
  binding(reference: UmlModelReference, fromResourceUri?: string): NativeTemplateBinding {
    const n = this.#node(reference, fromResourceUri);
    return this.#binding(n, this.#work(n));
  }
  status(reference: UmlModelReference, fromResourceUri?: string): NativeTemplateStatus {
    const n = this.#require(this.#node(reference, fromResourceUri), 'TemplateableElement'),
      spend = this.#work(n),
      nativeIsTemplate = this.#nativeIsTemplate(n, spend),
      bindings = this.#refs(n, 'templateBinding', spend).map((r) => this.#binding(this.#node(r), spend)),
      bindingStatus = bindings.length ? (bindings.every((b) => b.complete) ? 'complete' : 'partial') : 'none';
    return immutableData({
      nativeIsTemplate,
      effectiveTemplate: this.#templateForScope(key(n.identity), () => spend()),
      bindingStatus,
      bindings,
    });
  }
  transfer(
    reference: UmlModelReference,
    fromResourceUri?: string,
    options: { readonly maxSteps?: number } = {},
  ): NativeTemplateTransfer {
    const n = this.#node(reference, fromResourceUri);
    if (!this.#is(n, 'TemplateBinding'))
      throw new SemanticDataError([
        {
          severity: 'error',
          category: 'malformed-transport',
          code: 'template-transfer-binding-required',
          path: '/options/templateTransfers',
          resourceUri: n.identity.resource,
          elementId: n.identity.ref,
          message: 'A transfer request must identify a TemplateBinding.',
          hint: 'Use the binding identity;template and bound-element names are not binding references.',
        },
      ]);
    const maxSteps = options.maxSteps ?? this.maxSteps;
    if (!Number.isSafeInteger(maxSteps) || maxSteps < 1)
      throw new SemanticDataError([
        {
          severity: 'error',
          category: 'malformed-transport',
          code: 'invalid-template-transfer-work-budget',
          path: '/options/maxSteps',
          message: 'Template transfer needs a positive safe-integer work budget.',
          hint: 'Supply an explicit positive maxSteps;no model was edited.',
        },
      ]);
    this.assertTemplates();
    let steps = 0;
    const spend = () => {
      this.#consumeWork?.();
      if (++steps > maxSteps)
        throw this.#error(
          n,
          '',
          'template-transfer-work-budget-exhausted',
          'Template transfer exceeded its ' + maxSteps + '-step budget;no partial graph was published.',
          'inconclusive',
        );
    };
    const binding = this.#binding(n, spend);
    return this.#buildTransfer(binding, spend);
  }
  #buildTransfer(
    binding: NativeTemplateBinding,
    spend: Work,
    classifierIntermediate = false,
  ): NativeTemplateTransfer {
    return buildNativeTemplateTransfer(
      this.document,
      binding,
      {
        node: (id) => this.#node(id),
        resolve: (atom, from) => this.#node(atom, from).identity,
        owned: (id) => {
          spend();
          return this.#ownership.ownedElements(id);
        },
        refs: (id, field) => this.#refs(this.#node(id), field, spend),
        is: (id, type) => this.#is(this.#node(id), type),
        template: (id) => this.#templateForScope(key(id), () => spend()),
        spend,
        project: (id, environment) => this.#projectGeneral(id, environment, spend),
        projectMethod: (id, environment) => this.#projectMethod(id, environment, spend),
        maxContexts: this.maxTemplateBindings,
        limit: (id, message) =>
          this.#error(
            this.#node(id),
            '',
            'template-equivalent-context-budget-exhausted',
            message,
            'inconclusive',
          ),
        unsupported: (id, field, code, message) =>
          this.#error(this.#node(id), field, code, message, 'unsupported-capability'),
      },
      { classifierIntermediate },
    );
  }
  #projectGeneral(
    reference: UmlModelIdentity,
    binding: TemplateTransferProjection,
    spend: Work,
  ): TemplateTransferProjection {
    const n = this.#require(this.#node(reference), 'Classifier'),
      signature = this.#one(n, 'ownedTemplateSignature', spend, false),
      signatures = signature
        ? [signature]
        : this.classifiers.allParents(n.identity, undefined, spend).flatMap((r) => {
            const s = this.#one(this.#node(r), 'ownedTemplateSignature', spend, false);
            return s ? [s] : [];
          }),
      formals = new Map<string, UmlModelIdentity>();
    for (const sig of signatures)
      for (const formal of this.#parameters(this.#node(sig), spend)) formals.set(key(formal), formal);
    const actuals = new Map(binding.parameters.map((e) => [key(e.formal), e])),
      parameters = [...formals.values()].map((formal) => {
        spend();
        const value = actuals.get(key(formal));
        if (!value)
          throw this.#error(
            n,
            'ownedTemplateSignature',
            'template-transfer-general-parameter-correspondence-required',
            'A parent formal has no identity correspondence in the original binding.',
            'unsupported-capability',
          );
        return value;
      });
    if (!signature)
      parameters.sort((a, b) =>
        key(a.formal) < key(b.formal) ? -1 : key(a.formal) > key(b.formal) ? 1 : 0,
      );
    const same = (rs: readonly UmlModelIdentity[]) =>
        rs.length === parameters.length &&
        new Set(rs.map(key)).size === parameters.length &&
        rs.every((r) => formals.has(key(r))),
      sig = signature ? this.#node(signature) : undefined;
    return {
      signature,
      parameters,
      formalOrder:
        sig && same(this.#raw(sig, 'parameter', spend))
          ? 'explicit'
          : sig && same(this.#raw(sig, 'ownedParameter', spend))
            ? 'owned-only'
            : 'unspecified',
    };
  }
  #projectMethod(reference: UmlModelIdentity, environment: TemplateTransferProjection, spend: Work) {
    const n = this.#require(this.#node(reference), 'Behavior'),
      signature = this.#one(n, 'ownedTemplateSignature', spend, false);
    if (!signature)
      throw this.#error(
        n,
        'ownedTemplateSignature',
        'template-transfer-method-signature-required',
        'The declared method correspondence policy needs an own method signature;inherited-only method templates require an additional native correspondence interpretation.',
        'unsupported-capability',
      );
    const sig = this.#node(signature),
      formals = this.#parameters(sig, spend),
      ids = new Set(formals.map(key)),
      same = (rs: readonly UmlModelIdentity[]) =>
        rs.length === formals.length &&
        new Set(rs.map(key)).size === formals.length &&
        rs.every((r) => ids.has(key(r))),
      explicit = this.#raw(sig, 'parameter', spend),
      owned = this.#raw(sig, 'ownedParameter', spend),
      order = same(explicit) ? explicit : same(owned) ? owned : undefined;
    if (!order || environment.formalOrder === 'unspecified')
      throw this.#error(
        n,
        'ownedTemplateSignature',
        'template-transfer-method-order-required',
        'Operation/method formal correspondence requires complete explicit or owned-only formal order;unordered membership cannot establish positional correspondence.',
        'unsupported-capability',
      );
    if (order.length !== environment.parameters.length)
      throw this.#error(
        n,
        'ownedTemplateSignature',
        'template-transfer-method-correspondence-required',
        'The ordered Operation and method formal lists have different sizes;their native correspondence is not implied by labels.',
        'unsupported-capability',
      );
    // UML 2.5.1 §7.3.3.4 step 2 requires an equivalent method. With a
    // complete order on both signatures, positions pair the native formals.
    const parameters = order.map((formal, i) => {
      spend();
      const original = environment.parameters[i]!,
        f = this.#node(formal),
        parameteredElement = this.#one(f, 'parameteredElement', spend)!,
        actual = original.actual;
      if (!actual && this.#one(f, 'default', spend, false))
        throw this.#error(
          f,
          'default',
          'template-transfer-method-default-context-required',
          'An unbound Operation argument and a method-only default need an explicit default/correspondence interpretation.',
          'unsupported-capability',
        );
      if (actual && !this.#compatible(this.#node(actual), this.#node(parameteredElement), spend))
        throw this.#error(
          f,
          'parameteredElement',
          'TemplateParameterSubstitution-must_be_compatible',
          'The corresponding Operation actual is incompatible with the method formal parameteredElement.',
        );
      if (this.#is(f, 'ClassifierTemplateParameter')) {
        const diagnostics = this.#classifierParameter(f, spend, actual ? [this.#node(actual)] : []);
        if (diagnostics.length) throw new SemanticDataError(diagnostics);
      }
      return { formal, parameteredElement, ...(actual ? { actual } : {}), origin: original.origin };
    });
    return {
      signature,
      parameters,
      formalOrder: same(explicit) ? ('explicit' as const) : ('owned-only' as const),
      correspondence: order.map((formal, i) => ({
        operationFormal: environment.parameters[i]!.formal,
        methodFormal: formal,
      })),
    };
  }
  classifierComposition(
    reference: UmlModelReference,
    fromResourceUri?: string,
    options: { readonly maxSteps?: number } = {},
  ): NativeClassifierComposition {
    const n = this.#node(reference, fromResourceUri);
    if (!this.#is(n, 'Classifier'))
      throw this.#error(
        n,
        '',
        'classifier-composition-classifier-required',
        'A composition request must identify a native bound Classifier.',
        'malformed-transport',
      );
    const maxSteps = options.maxSteps ?? this.maxSteps;
    if (!Number.isSafeInteger(maxSteps) || maxSteps < 1)
      throw this.#error(
        n,
        '',
        'invalid-classifier-composition-work-budget',
        'Classifier composition needs a positive safe-integer work budget.',
        'malformed-transport',
      );
    this.assertTemplates();
    const cached = this.#compositions.get(key(n.identity));
    if (cached && options.maxSteps === undefined) return cached;
    let steps = 0;
    const spend = () => {
      this.#consumeWork?.();
      if (++steps > maxSteps)
        throw this.#error(
          n,
          '',
          'classifier-composition-work-budget-exhausted',
          'Classifier composition exceeded its ' +
            maxSteps +
            '-step budget;no partial composition was published.',
          'inconclusive',
        );
    };
    const composition = this.#buildComposition(n, spend),
      raw = validateTemplateCandidateFacets(
        composition.evaluationModel,
        {
          maxSteps: this.maxSteps,
          maxReferenceFacts: this.classifiers.relations.maxFacts,
          consumeWork: this.#consumeWork,
        },
        (classifiers) =>
          new NativeTemplateIndex(classifiers, {
            maxSteps: this.maxSteps,
            maxTemplateBindings: this.maxTemplateBindings,
            consumeWork: this.#consumeWork,
          }).#inspectCore().diagnostics,
      );
    const resources = new Set(
        composition.intermediates.flatMap((i) =>
          templateTransferFragments(i.transfer).map((f) => f.resource.uri),
        ),
      ),
      cycles = raw.some((d) => d.code === 'Classifier-no_cycles_in_generalization')
        ? classifierCompositionCycleBindings(composition, spend)
        : [];
    const relevant = raw.filter(
      (d) =>
        resources.has(d.resourceUri ?? '') ||
        (d.category === 'inconclusive' && /budget|work-limit/u.test(d.code)) ||
        (d.code === 'Classifier-no_cycles_in_generalization' && cycles.length),
    );
    if (relevant.length)
      throw new SemanticDataError(
        relevant.map((d) =>
          d.category === 'unsupported-capability'
            ? d
            : this.#error(
                n,
                'templateBinding',
                d.category === 'invalid-model'
                  ? 'UML-7.3.3.4-invalid-effective-expansion'
                  : 'template-effective-validation-inconclusive',
                'Constructed Classifier composition failed ' + d.code + ': ' + d.message,
                d.category === 'invalid-model' ? 'invalid-model' : 'inconclusive',
              ).diagnostics[0]!,
        ),
      );
    if (options.maxSteps === undefined) this.#compositions.set(key(n.identity), composition);
    return composition;
  }
  #buildComposition(n: Node, spend: Work): NativeClassifierComposition {
    const refs = [...this.#refs(n, 'templateBinding', spend)].sort((a, b) =>
      key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0,
    );
    if (!refs.length)
      throw this.#error(
        n,
        'templateBinding',
        'classifier-composition-binding-required',
        'A composition requires at least one native TemplateBinding.',
      );
    if (refs.length > this.maxTemplateBindings)
      throw this.#error(
        n,
        'templateBinding',
        'template-effective-binding-budget-exhausted',
        'Composition exceeds its explicit binding-count limit.',
        'inconclusive',
      );
    const transfers = refs.map((r) => {
      const binding = this.#binding(this.#node(r), spend),
        template = this.#one(this.#node(binding.signature), 'template', spend)!;
      if (!this.#is(this.#node(template), 'Classifier'))
        throw this.#error(
          n,
          'templateBinding',
          'classifier-composition-template-kind-unavailable',
          'Classifier combination needs a Classifier template.',
          'unsupported-capability',
        );
      if (!this.classifiers.maySpecializeType(n.identity, template))
        throw this.#error(
          n,
          'templateBinding',
          'Classifier-specialize_type',
          'The bound Classifier cannot specialize the native metaclass kind of this binding intermediate.',
        );
      return this.#buildTransfer(binding, spend, true);
    });
    return buildNativeClassifierComposition(this.document, n.identity, transfers, spend, {
      consumeWork: this.#consumeWork,
    });
  }
  #templateForScope(id: string, spend: (id: string) => void): boolean {
    const cached = this.#scopeKinds.get(id);
    if (cached !== undefined) return cached;
    const n = this.#nodes.get(id)!;
    if (!this.#is(n, 'TemplateableElement')) {
      this.#scopeKinds.set(id, false);
      return false;
    }
    const work = () => spend(id),
      candidates = [n, ...this.#templateAncestors(n, work)];
    let result = candidates.some(
      (candidate) => !!this.#one(candidate, 'ownedTemplateSignature', work, false),
    );
    if (!result) {
      let failure: SemanticDataError | undefined;
      outer: for (const candidate of candidates)
        for (const r of this.#refs(candidate, 'templateBinding', work)) {
          try {
            if (!this.#binding(this.#node(r), work).complete) {
              result = true;
              break outer;
            }
          } catch (e) {
            if (!(e instanceof SemanticDataError)) throw e;
            failure = e;
          }
        }
      if (!result && failure) throw failure;
    }
    this.#scopeKinds.set(id, result);
    return result;
  }
  #referenceScopes(consume: (node: Node) => void): NativeTemplateScopeReport {
    let typedReferences = 0,
      ordinaryReferences = 0,
      exposedReferences = 0,
      origin: Node | undefined;
    const diagnostics: SemanticDiagnostic[] = [],
      exposed = new Map<string, Node[]>(),
      contexts = new Map<string, readonly string[]>();
    const spend = (id: string) => consume(origin ?? this.#nodes.get(id)!);
    const graph: TemplateScopeGraph = {
      owner: (id) => {
        const r = this.#ownership.ownerOf(this.#nodes.get(id)!.identity);
        return r ? key(r) : undefined;
      },
      template: (id, work) => this.#templateForScope(id, work),
      classifier: (id) => this.#is(this.#nodes.get(id)!, 'Classifier'),
      ancestors: (id, work) =>
        this.classifiers.allParents(this.#nodes.get(id)!.identity, undefined, () => work(id)).map(key),
      deferredNamespaceAccess: (id, work) => {
        const n = this.#nodes.get(id)!,
          w = () => work(id);
        if (
          this.#is(n, 'Namespace') &&
          (this.#refs(n, 'elementImport', w).length || this.#refs(n, 'packageImport', w).length)
        )
          return true;
        return this.#is(n, 'Package') && !!this.#refs(n, 'packageMerge', w).length;
      },
      ownershipCycle: (id) =>
        this.#error(
          this.#nodes.get(id)!,
          '',
          'Element-not_own_self',
          'Cyclic semantic ownership cannot establish template scope.',
        ),
    };
    const context = (n: Node) => {
      let value = contexts.get(key(n.identity));
      if (!value) {
        value = templateOwnershipContext(key(n.identity), graph, spend);
        contexts.set(key(n.identity), value);
      }
      return value;
    };
    const budget = (e: SemanticDataError) =>
      e.diagnostics.some((d) => d.code.endsWith('work-budget-exhausted'));
    try {
      for (const n of this.#nodes.values())
        if (this.#is(n, 'TemplateParameter')) {
          origin = n;
          consume(n);
          const target = this.#one(n, 'parameteredElement', () => consume(n))!,
            signature = this.#node(this.#one(n, 'signature', () => consume(n))!),
            owner = this.#node(this.#one(signature, 'template', () => consume(n))!),
            id = key(target),
            owners = exposed.get(id) ?? [];
          if (!owners.some((o) => key(o.identity) === key(owner.identity))) owners.push(owner);
          exposed.set(id, owners);
        }
      for (const use of this.#references.references()) {
        // Classifier-instance carrier links have their own profile/tag validator;
        // they do not assert a native UML property named "profileData".
        if (use.origin === 'profile-data') continue;
        const n = this.#node({ resource: use.resourceUri, ref: use.elementId });
        origin = n;
        consume(n);
        const property = this.#catalog.property(n.element.metaclass, use.property);
        // Native containment and its opposite establish declarations/ownership.
        if (property.composite || property.opposites.some((id) => this.#catalog.propertyById(id).composite))
          continue;
        const target = this.#node(use.reference, use.resourceUri),
          typeUse = this.#is(n, 'TypedElement') && property.name === 'type',
          ordinaryRole = ordinaryTemplateUseRole(property, this.#catalog, () => consume(n)),
          owners = exposed.get(key(target.identity));
        if (!typeUse && !ordinaryRole && !owners) continue;
        const issue = (
          code: string,
          message: string,
          category: SemanticDiagnostic['category'] = 'invalid-model',
        ): SemanticDiagnostic => ({
          severity: 'error',
          category,
          code,
          message,
          path: use.path,
          resourceUri: use.resourceUri,
          elementId: use.elementId,
          hint:
            category === 'unsupported-capability'
              ? 'Keep this reference and the required native namespace/context access gap explicit;no scope permission is inferred from names or imports.'
              : 'Use a complete bound type or keep exposed formal references within their owning/specializing template context. Ownership is semantic,not a drawing container.',
        });
        try {
          if (typeUse) {
            typedReferences++;
            if (
              this.#templateForScope(key(target.identity), spend) &&
              !isTemplateSpecification(context(n), graph, spend)
            )
              diagnostics.push(
                issue(
                  'UML-7.3.3.1-template-type-use',
                  'A template cannot be an ordinary external TypedElement type;complete its binding or use it within a template specification.',
                ),
              );
          }
          if (ordinaryRole) {
            ordinaryReferences++;
            if (
              this.#templateForScope(key(target.identity), spend) &&
              !isTemplateSpecification(context(n), graph, spend)
            )
              diagnostics.push(
                issue(
                  'UML-7.3.3.1-template-ordinary-use',
                  'A template cannot be used as an ordinary target of ' +
                    ordinaryRole +
                    ' outside a template specification;use a complete bound element.',
                ),
              );
          }
          if (owners) {
            exposedReferences++;
            for (const owner of owners) {
              const decision = exposedParameterScope(context(n), key(owner.identity), graph, spend);
              if (decision === 'forbidden')
                diagnostics.push(
                  issue(
                    'UML-7.3.3.2-parameter-scope',
                    'An exposed parametered element cannot be referenced outside its owning template or an established specializing template context.',
                  ),
                );
              else if (decision === 'unsupported')
                diagnostics.push(
                  issue(
                    'template-access-context-unavailable',
                    'This cross-template reference requires a native namespace/non-Classifier access query that is not implemented.',
                    'unsupported-capability',
                  ),
                );
            }
          }
        } catch (e) {
          if (!(e instanceof SemanticDataError)) throw e;
          if (budget(e)) throw e;
          diagnostics.push(...e.diagnostics);
        }
      }
      // A default supplies a semantic actual even without an authored actual edge.
      for (const n of this.#nodes.values())
        if (this.#is(n, 'TemplateBinding')) {
          origin = n;
          consume(n);
          try {
            const binding = this.#binding(n, () => consume(n));
            for (const entry of binding.parameters) {
              if (entry.origin !== 'default' || !entry.actual) continue;
              const owners = exposed.get(key(entry.actual));
              if (!owners) continue;
              exposedReferences++;
              const formal = this.#node(entry.formal),
                field = formal.element.properties.default !== undefined ? 'default' : 'ownedDefault';
              for (const owner of owners) {
                const decision = exposedParameterScope(context(n), key(owner.identity), graph, spend);
                if (decision === 'allowed') continue;
                diagnostics.push({
                  severity: 'error',
                  category: decision === 'unsupported' ? 'unsupported-capability' : 'invalid-model',
                  code:
                    decision === 'unsupported'
                      ? 'template-access-context-unavailable'
                      : 'UML-7.3.3.2-parameter-scope',
                  message:
                    'The default supplied as an actual in binding ' +
                    n.identity.ref +
                    ' requires ' +
                    (decision === 'unsupported'
                      ? 'unimplemented cross-template access.'
                      : 'access to an exposed parametered element outside its permitted template context.'),
                  path: formal.path + '/properties/' + field + '/0',
                  resourceUri: formal.identity.resource,
                  elementId: formal.identity.ref,
                  hint:
                    decision === 'unsupported'
                      ? 'Keep the required native access query gap explicit;no permission is inferred from the declared default.'
                      : 'Supply an accessible explicit actual or keep the bound element within an established template context. The default is an effective actual,not a synthetic stored substitution.',
                });
              }
            }
          } catch (e) {
            if (!(e instanceof SemanticDataError)) throw e;
            if (budget(e)) throw e;
            diagnostics.push(...e.diagnostics);
          }
        }
    } catch (e) {
      if (!(e instanceof SemanticDataError)) throw e;
      diagnostics.push(...e.diagnostics);
    }
    const ds = [...new Map(diagnostics.map((d) => [JSON.stringify(d), d])).values()];
    return immutableData({
      status: ds.some((d) => d.category === 'invalid-model')
        ? 'invalid'
        : ds.length
          ? 'inconclusive'
          : 'pass-facet',
      typedReferences,
      ordinaryReferences,
      exposedReferences,
      diagnostics: ds,
      fullOrdinaryTemplateUseSemantics: false,
      fullTemplateAccessSemantics: false,
      fullModelValidation: false,
    });
  }
  inspectScopes(): NativeTemplateScopeReport {
    if (this.#scopeReport) return this.#scopeReport;
    let steps = 0;
    return (this.#scopeReport = this.#referenceScopes((n) => {
      this.#consumeWork?.();
      if (++steps > this.maxSteps)
        throw this.#error(
          n,
          '',
          'template-scope-work-budget-exhausted',
          'Template reference scope analysis exceeded its ' + this.maxSteps + '-step budget.',
          'inconclusive',
        );
    }));
  }
  #inspectCore(): NativeTemplateReport {
    if (this.#coreReport) return this.#coreReport;
    let signatures = 0,
      parameters = 0,
      bindings = 0,
      active: Node | undefined,
      steps = 0;
    const diagnostics: SemanticDiagnostic[] = [],
      spend = () => {
        this.#consumeWork?.();
        if (++steps > this.maxSteps)
          throw this.#error(
            active!,
            '',
            'template-work-budget-exhausted',
            'Template inspection exhausted its work budget.',
            'inconclusive',
          );
      },
      attempt = (f: () => void) => {
        try {
          f();
        } catch (e) {
          if (!(e instanceof SemanticDataError)) throw e;
          diagnostics.push(...e.diagnostics);
        }
      };
    try {
      for (const n of this.#nodes.values()) {
        active = n;
        spend();
        if (this.#is(n, 'TemplateSignature')) {
          signatures++;
          attempt(() => {
            const ps = this.#parameters(n, spend),
              template = this.#one(n, 'template', spend)!,
              owned = new Set(this.#refs(this.#node(template), 'ownedElement', spend).map(key)),
              parameterOwned = new Set<string>(),
              exposed: UmlModelIdentity[] = [],
              names = new Map<unknown, string>();
            for (const p of ps) {
              const pn = this.#node(p);
              for (const r of this.#refs(pn, 'ownedParameteredElement', spend)) parameterOwned.add(key(r));
              const e = this.#one(pn, 'parameteredElement', spend)!;
              exposed.push(e);
              const en = this.#node(e);
              if (this.#is(en, 'NamedElement')) {
                const name = en.element.properties.name?.[0],
                  previous = names.get(name);
                if (previous !== undefined && previous !== key(p))
                  diagnostics.push(
                    ...this.#error(
                      n,
                      'parameter',
                      'TemplateSignature-unique_parameters',
                      'Distinct formal parameteredElements have equal native names,including equal absent names.',
                    ).diagnostics,
                  );
                names.set(name, key(p));
              }
            }
            if (exposed.some((r) => !parameterOwned.has(key(r)) && !owned.has(key(r))))
              throw this.#error(
                n,
                'parameter',
                'TemplateSignature-own_elements',
                'A parameteredElement is owned by neither a signature parameter nor the actual template.',
              );
          });
        }
        if (this.#is(n, 'RedefinableTemplateSignature')) attempt(() => this.#signatureParents(n, spend));
        if (this.#is(n, 'ClassifierTemplateParameter'))
          attempt(() => {
            diagnostics.push(...this.#classifierParameter(n, spend));
          });
        if (this.#is(n, 'TemplateParameter')) {
          parameters++;
          attempt(() => {
            const fallback = this.#one(n, 'default', spend, false);
            if (fallback) {
              const p = this.#one(n, 'parameteredElement', spend)!;
              if (!this.#compatible(this.#node(fallback), this.#node(p), spend))
                throw this.#error(
                  n,
                  'default',
                  'TemplateParameter-must_be_compatible',
                  'Template default is not compatible with its parameteredElement.',
                );
            }
          });
        }
        if (this.#is(n, 'TemplateBinding')) {
          bindings++;
          attempt(() => {
            this.#binding(n, spend);
          });
        }
        if (this.#is(n, 'TemplateParameterSubstitution'))
          attempt(() => {
            const actual = this.#one(n, 'actual', spend)!,
              formal = this.#one(n, 'formal', spend)!,
              p = this.#one(this.#node(formal), 'parameteredElement', spend)!;
            if (!this.#compatible(this.#node(actual), this.#node(p), spend))
              throw this.#error(
                n,
                'actual',
                'TemplateParameterSubstitution-must_be_compatible',
                'Substitution actual is not compatible with its formal parameteredElement.',
              );
          });
      }
      const scopes = this.#referenceScopes((n) => {
        active = n;
        spend();
      });
      diagnostics.push(...scopes.diagnostics);
    } catch (e) {
      if (!(e instanceof SemanticDataError)) throw e;
      diagnostics.push(...e.diagnostics);
    }
    const ds = [...new Map(diagnostics.map((d) => [JSON.stringify(d), d])).values()];
    return (this.#coreReport = immutableData({
      status: ds.some((d) => d.category === 'invalid-model')
        ? 'invalid'
        : ds.length
          ? 'inconclusive'
          : 'pass-facet',
      signatures,
      parameters,
      bindings,
      diagnostics: ds,
      fullTemplateSemantics: false,
      fullModelValidation: false,
    }));
  }
  inspectEffectiveTransfers(): NativeTemplateEffectiveReport {
    if (this.#effectiveReport) return this.#effectiveReport;
    const core = this.#inspectCore(),
      bindings = [...this.#nodes.values()].filter((n) => this.#is(n, 'TemplateBinding')),
      unavailable: { binding: UmlModelIdentity; diagnostics: readonly SemanticDiagnostic[] }[] = [],
      violations: NativeTemplateEffectiveViolation[] = [],
      diagnostics: SemanticDiagnostic[] = [],
      boundaryRewrites: { binding: UmlModelIdentity; copy: UmlModelIdentity; property: string }[] = [];
    let checked = 0;
    const report = (
      status: NativeTemplateEffectiveReport['status'],
      blockedBy: readonly SemanticDiagnostic[] = [],
    ) =>
      (this.#effectiveReport = immutableData({
        status,
        bindings: bindings.length,
        checked,
        unavailable,
        violations,
        diagnostics,
        blockedBy,
        boundaryRewrites,
        fullEffectiveTemplateValidation: false,
        fullTemplateExpansionSemantics: false,
        fullModelValidation: false,
      }));
    if (core.status !== 'pass-facet') return report('not-run', core.diagnostics);
    if (bindings.length > this.maxTemplateBindings) {
      diagnostics.push(
        ...this.#error(
          bindings[0]!,
          '',
          'template-effective-binding-budget-exhausted',
          'Effective validation has ' +
            bindings.length +
            ' bindings but its explicit limit is ' +
            this.maxTemplateBindings +
            '.',
          'inconclusive',
        ).diagnostics,
      );
      return report('inconclusive');
    }
    const visited = new Set<string>();
    for (const n of bindings) {
      if (visited.has(key(n.identity))) continue;
      // One bound Classifier can combine several transfers. Review that
      // effective graph once and attribute its diagnostics to each binding.
      let group = [n];
      try {
        const spend = this.#work(n),
          bound = this.#node(this.#one(n, 'boundElement', spend)!),
          boundBindings = this.#refs(bound, 'templateBinding', spend);
        const combine = this.#is(bound, 'Classifier');
        let composition: NativeClassifierComposition | undefined,
          transfers: readonly NativeTemplateTransfer[],
          model: UmlModelDocument;
        if (combine) {
          group = boundBindings.map((r) => this.#node(r));
          for (const member of group) visited.add(key(member.identity));
          composition = this.#buildComposition(bound, spend);
          transfers = composition.intermediates.map((i) => i.transfer);
          model = composition.evaluationModel;
          boundaryRewrites.push(...composition.boundaryRewrites);
        } else {
          visited.add(key(n.identity));
          const transfer = this.#buildTransfer(this.#binding(n, spend), spend),
            candidate = templateEffectiveCandidate(this.document, transfer, {
              consumeWork: this.#consumeWork,
            });
          transfers = [transfer];
          model = candidate.model;
          for (const property of candidate.boundaryRewrites)
            boundaryRewrites.push({ binding: n.identity, copy: transfer.root, property });
        }
        const raw = validateTemplateCandidateFacets(
          model,
          {
            maxSteps: this.maxSteps,
            maxReferenceFacts: this.classifiers.relations.maxFacts,
            consumeWork: this.#consumeWork,
          },
          (classifiers) =>
            new NativeTemplateIndex(classifiers, {
              maxSteps: this.maxSteps,
              maxTemplateBindings: this.maxTemplateBindings,
              consumeWork: this.#consumeWork,
            }).#inspectCore().diagnostics,
        );
        const cycleBindings =
          composition && raw.some((d) => d.code === 'Classifier-no_cycles_in_generalization')
            ? new Set(classifierCompositionCycleBindings(composition, spend).map(key))
            : undefined;
        for (const transfer of transfers) {
          const fragments = templateTransferFragments(transfer),
            resources = new Set(fragments.map((f) => f.resource.uri));
          const relevant = raw.filter(
            (d) =>
              resources.has(d.resourceUri ?? '') ||
              (d.category === 'inconclusive' && /budget|work-limit/u.test(d.code)) ||
              (d.code === 'Classifier-no_cycles_in_generalization' &&
                cycleBindings?.has(key(transfer.binding))) ||
              (composition &&
                d.resourceUri === bound.identity.resource &&
                d.elementId === bound.identity.ref &&
                ['Classifier-specialize_type', 'Classifier-non_final_parents'].includes(d.code) &&
                d.relatedElements?.some((parent) => key(parent) === key(transfer.root))),
          );
          const supported = relevant.filter((d) => d.category !== 'unsupported-capability');
          if (relevant.some((d) => d.category === 'unsupported-capability'))
            unavailable.push({
              binding: transfer.binding,
              diagnostics: relevant.filter((d) => d.category === 'unsupported-capability'),
            });
          else checked++;
          const bindingPosition = (bound.element.properties.templateBinding ?? []).findIndex(
            (a) =>
              a &&
              typeof a === 'object' &&
              'ref' in a &&
              key(this.#node(a, bound.identity.resource).identity) === key(transfer.binding),
          );
          for (const d of supported) {
            const correspondence = d.elementId
                ? fragments
                    .find((f) => f.resource.uri === d.resourceUri)
                    ?.copies.find((c) => c.copy.ref === d.elementId)
                : undefined,
              invalid = d.category === 'invalid-model' || d.category === 'malformed-transport';
            const diagnostic: SemanticDiagnostic = {
              severity: 'error',
              category: invalid ? 'invalid-model' : 'inconclusive',
              code: invalid
                ? 'UML-7.3.3.4-invalid-effective-expansion'
                : 'template-effective-validation-inconclusive',
              path: bound.path + '/properties/templateBinding/' + Math.max(0, bindingPosition),
              resourceUri: bound.identity.resource,
              elementId: bound.identity.ref,
              message:
                'Bound ' +
                bound.identity.ref +
                ' via ' +
                transfer.binding.ref +
                ' has ' +
                (invalid ? 'an invalid' : 'an inconclusive') +
                ' effective ' +
                (correspondence?.source.ref ?? 'candidate') +
                ' check: ' +
                d.code +
                '. ' +
                d.message,
              hint:
                'Repair the actual or template;7.3.3.4applies effective constraints even without stored copies. Effective path ' +
                d.path +
                '. ' +
                d.hint,
            };
            diagnostics.push(diagnostic);
            violations.push({
              binding: transfer.binding,
              boundElement: bound.identity,
              ...(correspondence ? { source: correspondence.source, copy: correspondence.copy } : {}),
              effectiveDiagnostic: d,
              diagnostic,
            });
          }
        }
        if (
          composition &&
          !diagnostics.length &&
          !unavailable.some((u) => group.some((g) => key(g.identity) === key(u.binding)))
        )
          this.#compositions.set(key(bound.identity), composition);
      } catch (e) {
        if (!(e instanceof SemanticDataError)) throw e;
        if (e.diagnostics.every((d) => d.category === 'unsupported-capability'))
          for (const member of group)
            unavailable.push({ binding: member.identity, diagnostics: e.diagnostics });
        else diagnostics.push(...e.diagnostics);
      }
    }
    return report(
      diagnostics.some((d) => d.category === 'invalid-model')
        ? 'invalid'
        : diagnostics.length
          ? 'inconclusive'
          : unavailable.length
            ? 'partial'
            : 'pass-facet',
    );
  }
  inspect(): NativeTemplateReport {
    if (this.#report) return this.#report;
    const core = this.#inspectCore();
    if (core.status !== 'pass-facet') return (this.#report = core);
    const effective = this.inspectEffectiveTransfers(),
      diagnostics = [...core.diagnostics, ...effective.diagnostics];
    return (this.#report = immutableData({
      ...core,
      status:
        effective.status === 'invalid'
          ? 'invalid'
          : effective.status === 'inconclusive'
            ? 'inconclusive'
            : 'pass-facet',
      diagnostics,
    }));
  }
  assertTemplates(): void {
    const r = this.inspect();
    if (r.diagnostics.length) throw new SemanticDataError(r.diagnostics);
  }
}
