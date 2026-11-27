import { nativeWorkConsumer } from './native-work.js';
import {
  getUmlMetamodelCatalog,
  MetamodelCatalogError,
  type UmlMetamodelCatalog,
  type MetamodelProperty,
} from './catalog.js';
import { nativeDefault } from './defaults.js';
import { immutableData } from './immutable.js';
import { orderedNativeSubset } from './ordered.js';
import { NativeReferenceRelations } from './relations.js';
import {
  SemanticDataError,
  SemanticReferenceIndex,
  type SemanticDiagnostic,
  type UmlModelDocument,
  type UmlModelReference,
  type UmlModelElement,
  type UmlModelAtom,
} from './resources.js';
import type { UmlModelIdentity } from './ownership.js';
import { NativeClassifierIndex } from './classifiers.js';
import { NativeUseCaseIndex } from './use-cases.js';
import { nativeOclPrograms, nativeClassBehaviorPrograms } from './ocl-programs.js';
import { nativeOclTypeOperation, standardOclTypeNames, type NativeOclTypeHost } from './ocl-types.js';
import {
  parseNativeOclExpression,
  type NativeOclExpressionDocument,
  type NativeOclExpressionNode,
} from './ocl-expression.js';
import {
  oclNull,
  oclBoolean,
  oclInteger,
  oclInvalid,
  oclCollection,
  oclEqual,
  oclLogical,
  oclCollectionSource,
  oclOrderComplete,
  oclCollect,
  oclUnsupported,
  type NativeOclValue,
  type NativeOclScalar,
  type NativeOclType,
} from './ocl-values.js';
interface Node {
  identity: UmlModelIdentity;
  element: UmlModelElement;
  path: string;
}
export interface NativeOclEvaluation {
  readonly status: 'evaluated' | 'rejected' | 'inconclusive';
  readonly oclVersion: '2.3.1';
  readonly value?: NativeOclValue;
  readonly diagnostics: readonly SemanticDiagnostic[];
  readonly steps: number;
  readonly staticTypeChecked: false;
  readonly fullOclConformance: false;
  readonly fullModelValidation: false;
}
export interface NativeOclRuleReport {
  readonly status: 'pass-facet' | 'invalid' | 'inconclusive';
  readonly elements: number;
  readonly checkedRules: number;
  readonly diagnostics: readonly SemanticDiagnostic[];
  readonly fullOclConformance: false;
  readonly fullNativeSemantics: false;
  readonly fullModelValidation: false;
}
const key = (id: UmlModelIdentity) => JSON.stringify([id.resource, id.ref]);
/** Interpret the supported OCL 2.3.1 expressions on a loaded, immutable UML snapshot. */
export class NativeOclIndex {
  readonly relations: NativeReferenceRelations;
  readonly document: UmlModelDocument;
  readonly maxSteps: number;
  readonly maxExpressionNodes: number;
  readonly maxExpressionDepth: number;
  readonly capabilities = immutableData({
    oclVersion: '2.3.1',
    passiveExpressionIr: true,
    booleanNullInvalid: true,
    nativePropertyBindings: true,
    orderedMembershipProjection: true,
    ifLetIterators: true,
    passiveClassRule: true,
    classBehaviorSpecificationRule: true,
    nativeTypeQueries: true,
    castPropertyViews: true,
    snapshotExtents: true,
    implicitCollect: true,
    integerComparisons: true,
    structuralRuleInspection: true,
    nativeUseCaseQueries: true,
    nativeClassifierAncestryQueries: true,
    textFrontend: false,
    staticTypeChecking: false,
    completeLibrary: false,
    fullOclConformance: false,
    fullNativeSemantics: false,
    fullModelValidation: false,
  } as const);
  #consumeWork?: () => void;
  #catalog: UmlMetamodelCatalog;
  #references: SemanticReferenceIndex;
  #nodes = new Map<string, Node>();
  #report?: NativeOclRuleReport;
  #classReport?: NativeOclRuleReport;
  #useCases?: NativeUseCaseIndex;
  #classifiers?: NativeClassifierIndex;
  #classifierSetupSteps = 0;
  constructor(
    input: UmlModelDocument | NativeReferenceRelations,
    options: {
      readonly maxSteps?: number;
      readonly maxExpressionNodes?: number;
      readonly maxExpressionDepth?: number;
      readonly consumeWork?: () => void;
    } = {},
  ) {
    this.#consumeWork = nativeWorkConsumer(options.consumeWork);
    this.maxSteps = options.maxSteps ?? 100000;
    this.maxExpressionNodes = options.maxExpressionNodes ?? 10000;
    this.maxExpressionDepth = options.maxExpressionDepth ?? 64;
    if (
      !Number.isSafeInteger(this.maxSteps) ||
      this.maxSteps < 1 ||
      !Number.isSafeInteger(this.maxExpressionNodes) ||
      this.maxExpressionNodes < 1 ||
      !Number.isSafeInteger(this.maxExpressionDepth) ||
      this.maxExpressionDepth < 1 ||
      this.maxExpressionDepth > 128
    )
      throw new SemanticDataError([
        {
          severity: 'error',
          category: 'malformed-transport',
          code: 'invalid-ocl-work-budget',
          path: '/options',
          message: 'Native OCL needs positive safe-integer work/node/depth limits;depth cannot exceed128.',
          hint: 'Use finite positive limits.',
        },
      ]);
    this.relations =
      input instanceof NativeReferenceRelations
        ? input
        : new NativeReferenceRelations(input, { consumeWork: this.#consumeWork });
    this.document = this.relations.document;
    if (!['2.5', '2.5.1'].includes(this.document.umlVersion))
      throw oclUnsupported(
        'native-ocl-profile-unavailable',
        'Native OCL rule bindings require the pinned UML2.5or2.5.1profile.',
        '/umlVersion',
      );
    this.#catalog = getUmlMetamodelCatalog(this.document.umlVersion);
    this.#references = new SemanticReferenceIndex(this.document);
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
  #node(r: UmlModelReference, from?: string): Node {
    this.#consumeWork?.();
    const target = this.#references.resolve(r, from);
    if (!target.ok) throw new SemanticDataError([target.diagnostic]);
    return this.#nodes.get(key(target.target))!;
  }
  useCases(): NativeUseCaseIndex {
    return (this.#useCases ??= new NativeUseCaseIndex(this.relations, {
      maxSteps: this.maxSteps,
      consumeWork: this.#consumeWork,
    }));
  }
  // Charge the same preparation work for a cold or warm classifier index.
  // This keeps evaluation step counts and exact budget cutoffs deterministic.
  #classifierQueryIndex(spend: () => void): NativeClassifierIndex {
    if (!this.#classifiers) {
      let cost = 0;
      const index = new NativeClassifierIndex(this.relations, {
        maxSteps: this.maxSteps,
        consumeWork: this.#consumeWork,
        initializeWork: () => {
          spend();
          cost++;
        },
      });
      this.#classifiers = index;
      this.#classifierSetupSteps = cost;
    } else for (let i = 0; i < this.#classifierSetupSteps; i++) spend();
    return this.#classifiers;
  }
  #nativeQuery(value: NativeOclValue, operation: string, spend: () => void): NativeOclValue {
    if (value.kind === 'invalid') return value;
    if (value.kind !== 'element') return oclInvalid(operation + ' requires a native model Element.');
    spend();
    const node = this.#node(value.identity),
      context = operation === 'allParents' ? 'Classifier' : 'UseCase';
    if (
      !this.#catalog.isSubtypeOf(node.element.metaclass, context) ||
      (value.view &&
        (value.view.domain !== 'metamodel' || !this.#catalog.isSubtypeOf(value.view.name, context)))
    )
      return oclInvalid(operation + ' is not visible on this native receiver/projection.');
    const members =
      operation === 'allParents'
        ? this.#classifierQueryIndex(spend).allParents(node.identity, undefined, spend)
        : this.useCases().allIncludedUseCases(node.identity, undefined, spend);
    return oclCollection(
      'Set',
      members.map((identity) => ({ kind: 'element', identity })),
      true,
      spend,
    );
  }
  #validateType(type: NativeOclType, path: string): void {
    if (type.domain === 'ocl') {
      if (!(standardOclTypeNames as readonly string[]).includes(type.name))
        throw oclUnsupported(
          'ocl-type-unavailable',
          'This standard/generic OCL type is not implemented.',
          path,
        );
      return;
    }
    try {
      const d = this.#catalog.definition(type.name, 'UML');
      if (d.kind !== 'Class' && d.kind !== 'Enumeration')
        throw oclUnsupported(
          'ocl-native-type-unavailable',
          'A metamodel type literal needs a native metaclass or Enumeration.',
          path,
        );
    } catch (e) {
      if (!(e instanceof MetamodelCatalogError)) throw e;
      throw oclUnsupported('ocl-native-type-unavailable', e.message, path);
    }
  }
  #enumValues(type: NativeOclType): readonly NativeOclValue[] {
    const d = this.#catalog.definition(type.name, 'UML');
    if (d.kind !== 'Enumeration')
      throw oclUnsupported('ocl-enumeration-type-unavailable', 'The native type is not an Enumeration.');
    return this.#catalog
      .definitions(undefined, 'UML')
      .filter((d) => d.kind === 'EnumerationLiteral' && d.owner === type.name)
      .map((d) =>
        immutableData({ kind: 'enumeration', type: type.name, literal: d.facts?.name ?? d.id } as const),
      );
  }
  #typeHost(path: string): NativeOclTypeHost {
    return {
      metaclass: (id) => this.#node(id).element.metaclass,
      validate: (type) => this.#validateType(type, path),
      subtype: (actual, expected) => {
        const a = this.#catalog.definition(actual, 'UML'),
          b = this.#catalog.definition(expected, 'UML');
        return a.kind === 'Class' && b.kind === 'Class' && this.#catalog.isSubtypeOf(actual, expected);
      },
    };
  }
  #extent(value: NativeOclValue, spend: () => void, path: string): NativeOclValue {
    if (value.kind === 'invalid') return value;
    if (value.kind !== 'type') return oclInvalid('allInstances requires an explicit type literal.');
    this.#validateType(value, path);
    if (value.domain === 'ocl') {
      if (value.name === 'Boolean')
        return oclCollection('Set', [oclBoolean(true), oclBoolean(false)], true, spend);
      throw oclUnsupported(
        'ocl-extent-unavailable',
        'This infinite/generic/standard type extent is not implemented.',
        path,
      );
    }
    if (this.#catalog.definition(value.name, 'UML').kind === 'Enumeration')
      return oclCollection('Set', this.#enumValues(value), true, spend);
    const elements: NativeOclValue[] = [];
    for (const n of this.#nodes.values()) {
      spend();
      if (this.#catalog.isSubtypeOf(n.element.metaclass, value.name))
        elements.push({ kind: 'element', identity: n.identity });
    }
    return oclCollection('Set', elements, true, spend);
  }
  #redefines(actual: string, visible: string, spend: () => void): boolean {
    const queue = [actual],
      seen = new Set<string>();
    for (let at = 0; at < queue.length; at++) {
      spend();
      const id = queue[at]!;
      if (id === visible) return true;
      if (seen.has(id)) continue;
      seen.add(id);
      queue.push(...this.#catalog.propertyById(id).redefines);
    }
    return false;
  }
  #box(atom: UmlModelAtom, property: MetamodelProperty): NativeOclValue {
    if (typeof atom === 'boolean') return oclBoolean(atom);
    if (typeof atom === 'string') {
      const enumeration =
        property.typeReference &&
        this.#catalog.definitions(property.typeReference).some((d) => d.kind === 'Enumeration');
      return immutableData(
        enumeration
          ? { kind: 'enumeration', type: property.typeReference!, literal: atom }
          : { kind: 'string', value: atom },
      );
    }
    if ('integer' in atom) return oclInteger(atom.integer);
    if ('ref' in atom) return immutableData({ kind: 'element', identity: this.#node(atom).identity });
    throw oclUnsupported(
      'ocl-numeric-type-unavailable',
      'Real and unlimited numeric evaluation remain required outside this core.',
    );
  }
  #property(value: NativeOclValue, name: string, spend: () => void, path: string): NativeOclValue {
    if (value.kind === 'invalid') return value;
    if (value.kind === 'null') return oclInvalid('Property navigation on null is invalid.');
    if (value.kind === 'collection')
      return oclCollect(
        value,
        value.elements.map((v) => {
          spend();
          return this.#property(v, name, spend, path);
        }),
        spend,
      );
    if (value.kind !== 'element') return oclInvalid('Native property navigation requires a model Element.');
    const n = this.#node(value.identity);
    let p: MetamodelProperty;
    try {
      if (value.view) {
        if (value.view.domain !== 'metamodel')
          return oclInvalid('Native properties are not visible through this OCL cast projection.');
        const visible = this.#catalog.property(value.view.name, name),
          candidates = this.#catalog
            .properties(n.element.metaclass)
            .filter((actual) => this.#redefines(actual.definition.id, visible.definition.id, spend));
        if (candidates.length !== 1)
          throw oclUnsupported(
            'ocl-cast-property-unavailable',
            'An effective cast property is ambiguous or unavailable.',
            path,
          );
        p = candidates[0]!;
      } else p = this.#catalog.property(n.element.metaclass, name);
    } catch (e) {
      if (value.view && e instanceof MetamodelCatalogError && e.code === 'unknown-definition')
        return oclInvalid('The property is not visible through this cast projection.');
      if (!(e instanceof MetamodelCatalogError)) throw e;
      throw new SemanticDataError([
        {
          severity: 'error',
          category: 'unsupported-capability',
          code: 'ocl-native-property-unavailable',
          resourceUri: n.identity.resource,
          elementId: n.identity.ref,
          path: n.path + '/properties/' + name.replaceAll('~', '~0').replaceAll('/', '~1'),
          message: e.message,
          hint:
            'Use an actual native property;expression ' +
            path +
            ' has no guessed field or executable fallback.',
        },
      ]);
    }
    spend();
    const reference =
      !!p.typeReference && this.#catalog.definitions(p.typeReference).some((d) => d.kind === 'Class');
    let values: NativeOclValue[],
      orderKnown = true;
    if (reference) {
      let members = this.relations.referencePropertySet(n.identity, p.definition.id);
      for (const _ of members) spend();
      if (p.ordered && members.length > 1) {
        const stored = n.element.properties[p.name];
        if (stored === undefined) {
          orderKnown = false;
          members = [...members].sort((a, b) => (key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0));
        } else
          members = orderedNativeSubset({
            members,
            stored,
            spend,
            resolve: (a) => this.#node(a as UmlModelReference, n.identity.resource).identity,
            missingOrder: () =>
              oclUnsupported(
                'ocl-native-order-inconclusive',
                'Native parameter sequence is not available.',
                path,
              ),
          });
      }
      values = members.map((identity) => ({ kind: 'element', identity }));
    } else {
      const stored = n.element.properties[p.name],
        fallback = stored === undefined ? nativeDefault(p, this.#catalog) : undefined;
      values = (stored ?? (fallback === undefined ? [] : [fallback])).map((a) => {
        spend();
        return this.#box(a, p);
      });
    }
    // OCL 2.3.1 §11.6 distinguishes ordering from uniqueness. Native UML
    // descriptors determine both flags and whether a property is scalar.
    if (p.upper === 1) return values[0] ?? oclNull;
    return oclCollection(
      p.ordered ? (p.unique ? 'OrderedSet' : 'Sequence') : p.unique ? 'Set' : 'Bag',
      values,
      orderKnown,
      spend,
    );
  }
  #evaluate(
    document: NativeOclExpressionDocument,
    context: UmlModelReference | undefined,
    from: string | undefined,
    limit: number,
  ): NativeOclEvaluation {
    let steps = 0;
    const report = (
      status: NativeOclEvaluation['status'],
      value?: NativeOclValue,
      diagnostics: readonly SemanticDiagnostic[] = [],
    ): NativeOclEvaluation =>
      immutableData({
        status,
        oclVersion: '2.3.1',
        ...(value === undefined ? {} : { value }),
        diagnostics,
        steps,
        staticTypeChecked: false,
        fullOclConformance: false,
        fullModelValidation: false,
      });
    const spend = (path = '/expression') => {
      this.#consumeWork?.();
      if (++steps > limit)
        throw new SemanticDataError([
          {
            severity: 'error',
            category: 'inconclusive',
            code: 'ocl-work-budget-exhausted',
            path,
            message:
              'Native OCL evaluation exceeded its ' +
              limit +
              '-step budget;no partial final value was published.',
            hint: 'Increase the explicit work limit;unknown is never valid.',
          },
        ]);
    };
    try {
      const receiver: NativeOclValue = context
        ? { kind: 'element', identity: this.#node(context, from).identity }
        : oclInvalid('No self context was supplied.');
      const evaluate = (
        n: NativeOclExpressionNode,
        env: ReadonlyMap<string, NativeOclValue>,
        path: string,
      ): NativeOclValue => {
        spend(path);
        switch (n.kind) {
          case 'literal': {
            if (n.value.kind === 'type') {
              this.#validateType(n.value, path);
              return n.value;
            }
            if (n.value.kind === 'element') {
              const v: NativeOclValue = { kind: 'element', identity: this.#node(n.value.identity).identity };
              return n.value.view
                ? nativeOclTypeOperation('oclAsType', v, [n.value.view], this.#typeHost(path))
                : immutableData(v);
            }
            if (n.value.kind === 'enumeration') {
              const literal = n.value,
                type: NativeOclType = { kind: 'type', domain: 'metamodel', name: literal.type };
              this.#validateType(type, path);
              if (
                !this.#enumValues(type).some((v) => v.kind === 'enumeration' && v.literal === literal.literal)
              )
                throw oclUnsupported(
                  'ocl-enumeration-literal-unavailable',
                  'The literal is not defined in the selected native Enumeration.',
                  path,
                );
            }
            return n.value;
          }
          case 'self':
            return receiver;
          case 'variable':
            return env.get(n.name) ?? oclInvalid('The lexical variable ' + n.name + ' is not bound.');
          case 'property':
            return this.#property(
              evaluate(n.source, env, path + '/source'),
              n.property,
              () => spend(path),
              path,
            );
          case 'collection':
            return oclCollection(
              n.collectionKind,
              n.items.map((item, i) => evaluate(item, env, path + '/items/' + i)),
              true,
              () => spend(path),
            );
          case 'if': {
            const condition = evaluate(n.condition, env, path + '/condition');
            return condition.kind === 'boolean'
              ? evaluate(condition.value ? n.then : n.else, env, path + (condition.value ? '/then' : '/else'))
              : oclInvalid('An if condition must evaluate to a Boolean.');
          }
          case 'let': {
            const local = new Map(env);
            local.set(n.name, evaluate(n.value, env, path + '/value'));
            return evaluate(n.in, local, path + '/in');
          }
          case 'iterator': {
            if (!['forAll', 'exists', 'select', 'collect'].includes(n.operation))
              throw oclUnsupported(
                'ocl-iterator-unavailable',
                'Iterator ' + n.operation + ' is not implemented.',
                path,
              );
            const source = oclCollectionSource(evaluate(n.source, env, path + '/source'), true);
            if (source.kind !== 'collection') return source;
            let folded: NativeOclValue = oclBoolean(n.operation === 'forAll');
            const selected: NativeOclValue[] = [];
            for (const item of source.elements) {
              spend(path);
              const local = new Map(env);
              local.set(n.variable, item);
              const result = evaluate(n.body, local, path + '/body');
              if (n.operation === 'collect') {
                selected.push(result);
                continue;
              }
              if (!['boolean', 'null', 'invalid'].includes(result.kind))
                return oclInvalid('An iterator body must have Boolean type.');
              if (n.operation === 'select') {
                if (result.kind !== 'boolean') return oclInvalid('select has a null or invalid condition.');
                if (result.value) selected.push(item);
              } else folded = oclLogical(n.operation === 'forAll' ? 'and' : 'or', folded, result);
            }
            if (n.operation === 'collect') return oclCollect(source, selected, () => spend(path));
            return n.operation === 'select'
              ? oclCollection(source.collectionKind, selected, source.orderKnown, () => spend(path))
              : folded;
          }
          case 'call': {
            const known = [
              'not',
              'and',
              'or',
              'implies',
              '=',
              '<>',
              'oclIsUndefined',
              'oclIsInvalid',
              'size',
              'isEmpty',
              'notEmpty',
              'includes',
              'excludes',
              'asSet',
              '<',
              '<=',
              '>',
              '>=',
              'oclType',
              'oclIsKindOf',
              'oclIsTypeOf',
              'oclAsType',
              'allInstances',
              'allIncludedUseCases',
              'allParents',
            ];
            if (!known.includes(n.operation))
              throw oclUnsupported(
                'ocl-operation-unavailable',
                'Operation ' + n.operation + ' is not implemented;model bodies are never executed.',
                path,
              );
            const a = evaluate(n.source, env, path + '/source'),
              args = n.arguments.map((arg, i) => evaluate(arg, env, path + '/arguments/' + i)),
              arity = [
                'and',
                'or',
                'implies',
                '=',
                '<>',
                'includes',
                'excludes',
                '<',
                '<=',
                '>',
                '>=',
                'oclIsKindOf',
                'oclIsTypeOf',
                'oclAsType',
              ].includes(n.operation)
                ? 1
                : 0;
            if (args.length !== arity) return oclInvalid(n.operation + ' has the wrong argument count.');
            const b = args[0];
            if (['oclType', 'oclIsKindOf', 'oclIsTypeOf', 'oclAsType'].includes(n.operation))
              return nativeOclTypeOperation(n.operation, a, args, this.#typeHost(path));
            if (n.operation === 'allInstances') return this.#extent(a, () => spend(path), path);
            if (['<', '<=', '>', '>='].includes(n.operation)) {
              if (a.kind !== 'integer' || b?.kind !== 'integer')
                return oclInvalid('The selected comparison requires Integer operands.');
              const left = BigInt(a.value),
                right = BigInt(b.value);
              return oclBoolean(
                n.operation === '<'
                  ? left < right
                  : n.operation === '<='
                    ? left <= right
                    : n.operation === '>'
                      ? left > right
                      : left >= right,
              );
            }
            if (n.operation === 'allIncludedUseCases' || n.operation === 'allParents')
              return this.#nativeQuery(a, n.operation, () => spend(path));
            if (n.operation === 'oclIsUndefined')
              return oclBoolean(a.kind === 'null' || a.kind === 'invalid');
            if (n.operation === 'oclIsInvalid') return oclBoolean(a.kind === 'invalid');
            if (
              n.operation === 'not' ||
              n.operation === 'and' ||
              n.operation === 'or' ||
              n.operation === 'implies'
            )
              return oclLogical(n.operation, a, b);
            if (n.operation === '=' || n.operation === '<>') {
              const same = oclEqual(a, b!);
              return same.kind !== 'boolean' ? same : n.operation === '=' ? same : oclBoolean(!same.value);
            }
            if (a.kind === 'string' && n.navigation === 'dot' && n.operation === 'size')
              throw oclUnsupported(
                'ocl-string-operation-unavailable',
                'String library size is not the selected Collection size operation.',
                path,
              );
            const source = oclCollectionSource(a, n.navigation === 'arrow');
            if (source.kind !== 'collection') return source;
            if (n.operation === 'asSet')
              return oclCollection('Set', source.elements, true, () => spend(path));
            if (n.operation === 'size') return oclInteger(source.elements.length);
            if (n.operation === 'isEmpty' || n.operation === 'notEmpty')
              return oclBoolean(
                n.operation === 'isEmpty' ? source.elements.length === 0 : source.elements.length !== 0,
              );
            if (b!.kind === 'invalid') return b!;
            let found = false;
            for (const item of source.elements) {
              spend(path);
              const same = oclEqual(item, b!);
              if (same.kind === 'invalid') return same;
              if (same.kind === 'boolean' && same.value) {
                found = true;
                break;
              }
            }
            return oclBoolean(n.operation === 'includes' ? found : !found);
          }
        }
      };
      const value = evaluate(document.expression, new Map(), '/expression');
      if (!oclOrderComplete(value))
        throw new SemanticDataError([
          {
            severity: 'error',
            category: 'inconclusive',
            code: 'ocl-native-order-inconclusive',
            path: '/expression',
            message: 'The final ordered collection has known membership but no established native sequence.',
            hint: 'Supply actual native ordering or consume membership through an order-insensitive operation.',
          },
        ]);
      return report('evaluated', value);
    } catch (e) {
      if (!(e instanceof SemanticDataError)) throw e;
      return report(
        e.diagnostics.some((d) => d.category === 'malformed-transport') ? 'rejected' : 'inconclusive',
        undefined,
        e.diagnostics,
      );
    }
  }
  evaluate(input: unknown, context?: UmlModelReference, fromResourceUri?: string): NativeOclEvaluation {
    try {
      return this.#evaluate(
        parseNativeOclExpression(input, {
          maxNodes: this.maxExpressionNodes,
          maxDepth: this.maxExpressionDepth,
          consumeWork: this.#consumeWork,
        }),
        context,
        fromResourceUri,
        this.maxSteps,
      );
    } catch (e) {
      if (!(e instanceof SemanticDataError)) throw e;
      return immutableData({
        status: e.diagnostics.some((d) => d.category === 'malformed-transport') ? 'rejected' : 'inconclusive',
        oclVersion: '2.3.1',
        diagnostics: e.diagnostics,
        steps: 0,
        staticTypeChecked: false,
        fullOclConformance: false,
        fullModelValidation: false,
      });
    }
  }
  #inspect(programs: typeof nativeOclPrograms): NativeOclRuleReport {
    let elements = 0,
      checkedRules = 0,
      steps = 0;
    const diagnostics: SemanticDiagnostic[] = [];
    outer: for (const n of this.#nodes.values()) {
      this.#consumeWork?.();
      let counted = false;
      for (const program of programs) {
        if (!this.#catalog.isSubtypeOf(n.element.metaclass, program.context)) continue;
        if (!counted) {
          elements++;
          counted = true;
        }
        const result = this.#evaluate(
          program.document,
          n.identity,
          undefined,
          Math.max(0, this.maxSteps - steps),
        );
        steps += result.steps;
        checkedRules++;
        if (result.status !== 'evaluated') {
          diagnostics.push(
            ...result.diagnostics.map((d) => ({
              ...d,
              resourceUri: n.identity.resource,
              elementId: n.identity.ref,
              path: n.path,
              message: program.id + ': ' + d.message,
            })),
          );
          if (steps >= this.maxSteps) break outer;
        } else if (result.value?.kind !== 'boolean' || !result.value.value)
          diagnostics.push({
            severity: 'error',
            category: 'invalid-model',
            code: program.id,
            path: n.path,
            resourceUri: n.identity.resource,
            elementId: n.identity.ref,
            message: 'Native ' + program.id + ' did not evaluate to true.',
            hint: 'Repair the named rule: check Include paths,Extend points,names,association/subject/generalization membership or Class behavior roles.',
          });
      }
    }
    return immutableData({
      status: diagnostics.some((d) => d.category === 'invalid-model')
        ? 'invalid'
        : diagnostics.length
          ? 'inconclusive'
          : 'pass-facet',
      elements,
      checkedRules,
      diagnostics,
      fullOclConformance: false,
      fullNativeSemantics: false,
      fullModelValidation: false,
    });
  }
  inspectClassBehaviors(): NativeOclRuleReport {
    return (this.#classReport ??= this.#inspect(nativeClassBehaviorPrograms));
  }
  inspectRules(): NativeOclRuleReport {
    return (this.#report ??= this.#inspect(nativeOclPrograms));
  }
}
