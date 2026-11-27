import { getUmlMetamodelCatalog, type UmlMetamodelCatalog } from './catalog.js';
import { immutableData } from './immutable.js';
import { NativeReferenceRelations } from './relations.js';
import { NativeStoredPropertyIndex } from './properties.js';
import { NativeClassifierIndex } from './classifiers.js';
import { NativeMultiplicityIndex } from './multiplicity.js';
import { oclBoolean, oclInvalid, oclLogical, oclEqual, oclNull, type NativeOclScalar } from './ocl-values.js';
import {
  parseUmlModelJson,
  SemanticDataError,
  SemanticReferenceIndex,
  type SemanticDiagnostic,
  type UmlModelDocument,
  type UmlModelElement,
  type UmlModelReference,
} from './resources.js';
import type { UmlModelIdentity } from './ownership.js';
interface Node {
  identity: UmlModelIdentity;
  element: UmlModelElement;
  path: string;
}
type Work = (node: Node) => void;
export type NativeSubsettingContext = readonly (UmlModelIdentity | null)[];
export interface NativePropertySubsettingDecision {
  readonly property: UmlModelIdentity;
  readonly target: UmlModelIdentity;
  readonly sourceContext: NativeSubsettingContext;
  readonly targetContext: NativeSubsettingContext;
  readonly contextConformance: NativeOclScalar;
  readonly typeConformance: NativeOclScalar;
  readonly upperBoundConformance?: NativeOclScalar;
  readonly namesDiffer: NativeOclScalar;
}
export interface NativePropertySubsettingReport {
  readonly status: 'pass-facet' | 'invalid' | 'inconclusive';
  readonly properties: number;
  readonly checkedSubsettings: number;
  readonly decisions: readonly NativePropertySubsettingDecision[];
  readonly diagnostics: readonly SemanticDiagnostic[];
  readonly rules: readonly string[];
  readonly fullPropertySemantics: false;
  readonly fullDerivedUnionSemantics: false;
  readonly fullModelValidation: false;
}
const key = (id: UmlModelIdentity) => JSON.stringify([id.resource, id.ref]),
  satisfied = (v: NativeOclScalar) => v.kind === 'boolean' && v.value;
/** UML 2.5.1 §§9.9.17.7–9.9.17.8 define the Property subsetting queries and constraints. */
export class NativePropertySubsettingIndex {
  readonly document: UmlModelDocument;
  readonly relations: NativeReferenceRelations;
  readonly maxSteps: number;
  readonly capabilities = immutableData({
    contextQuery: true,
    nullableContexts: true,
    contextConformance: true,
    typeAndUpperContainment: true,
    nullableNameComparison: true,
    selectedInspection: true,
    sharedWorkBudget: true,
    fullPropertySemantics: false,
    fullDerivedUnionSemantics: false,
    fullModelValidation: false,
  } as const);
  #catalog: UmlMetamodelCatalog;
  #references: SemanticReferenceIndex;
  #nodes = new Map<string, Node>();
  #multiplicity: NativeMultiplicityIndex;
  #classifiers?: NativeClassifierIndex;
  #classifierSetupSteps = 0;
  #contextCache = new Map<string, NativeSubsettingContext>();
  #report?: NativePropertySubsettingReport;
  #consumeWork?: (id: UmlModelIdentity) => void;
  constructor(
    input: UmlModelDocument | NativeReferenceRelations,
    options: { readonly maxSteps?: number; readonly consumeWork?: (id: UmlModelIdentity) => void } = {},
  ) {
    this.maxSteps = options.maxSteps ?? 100000;
    if (!Number.isSafeInteger(this.maxSteps) || this.maxSteps < 1)
      throw new SemanticDataError([
        {
          severity: 'error',
          category: 'malformed-transport',
          code: 'invalid-subsetting-work-budget',
          path: '/options/maxSteps',
          message: 'Subsetting needs a positive safe-integer work budget.',
          hint: 'Use a finite positive maxSteps.',
        },
      ]);
    if (options.consumeWork !== undefined && typeof options.consumeWork !== 'function')
      throw new SemanticDataError([
        {
          severity: 'error',
          category: 'malformed-transport',
          code: 'invalid-subsetting-work-consumer',
          path: '/options/consumeWork',
          message: 'consumeWork must be a trusted host callback.',
          hint: 'Model JSON remains passive;host code supplies budget accounting.',
        },
      ]);
    this.#consumeWork = options.consumeWork;
    this.document = input instanceof NativeReferenceRelations ? input.document : parseUmlModelJson(input);
    if (!['2.5', '2.5.1'].includes(this.document.umlVersion))
      throw new SemanticDataError([
        {
          severity: 'error',
          category: 'unsupported-capability',
          code: 'native-subsetting-profile-unavailable',
          path: '/umlVersion',
          message: 'Native subsetting requires the pinned UML2.5or2.5.1policy.',
          hint: 'Preserve the actual native release;no fallback or migration is applied.',
        },
      ]);
    this.relations =
      input instanceof NativeReferenceRelations ? input : new NativeReferenceRelations(this.document);
    new NativeStoredPropertyIndex(this.document).assertStoredProperties();
    this.#catalog = getUmlMetamodelCatalog(this.document.umlVersion);
    this.#references = new SemanticReferenceIndex(this.document);
    this.#multiplicity = new NativeMultiplicityIndex(this.document);
    for (const [ri, r] of this.document.resources.entries())
      for (const [ei, e] of r.elements.entries()) {
        const identity = immutableData({ resource: r.uri, ref: e.id });
        this.#nodes.set(key(identity), {
          identity,
          element: e,
          path: '/resources/' + ri + '/elements/' + ei,
        });
      }
    Object.freeze(this);
  }
  #issue(
    n: Node,
    code: string,
    message: string,
    category: SemanticDiagnostic['category'] = 'invalid-model',
    target?: Node,
  ): SemanticDiagnostic {
    return {
      severity: 'error',
      category,
      code,
      path:
        n.path +
        (code === 'not-a-native-property'
          ? '/metaclass'
          : n.element.properties.subsettedProperty !== undefined
            ? '/properties/subsettedProperty'
            : ''),
      resourceUri: n.identity.resource,
      elementId: n.identity.ref,
      ...(target ? { relatedElements: [target.identity] } : {}),
      message,
      hint:
        category === 'inconclusive'
          ? 'Supply an evaluable native upper bound or increase the explicit work limit;no passing complete result is inferred.'
          : 'Repair the exact subset target,contexts,Type,upper bound or names;labels and geometry do not establish these facts.',
    };
  }
  #node(ref: UmlModelReference, from?: string): Node {
    const r = this.#references.resolve(ref, from);
    if (!r.ok) throw new SemanticDataError([r.diagnostic]);
    return this.#nodes.get(key(r.target))!;
  }
  #is(n: Node, type: string): boolean {
    return this.#catalog.isSubtypeOf(n.element.metaclass, type);
  }
  #property(ref: UmlModelReference, from?: string): Node {
    const n = this.#node(ref, from);
    if (!this.#is(n, 'Property'))
      throw new SemanticDataError([
        this.#issue(n, 'not-a-native-property', 'The subsetting receiver must be a native Property.'),
      ]);
    return n;
  }
  #work(): Work {
    let steps = 0;
    return (n) => {
      this.#consumeWork?.(n.identity);
      if (++steps > this.maxSteps)
        throw new SemanticDataError([
          this.#issue(
            n,
            'subsetting-work-budget-exhausted',
            'Native subsetting exceeded its ' + this.maxSteps + '-step limit.',
            'inconclusive',
          ),
        ]);
    };
  }
  #refs(n: Node, field: string, spend: Work): readonly Node[] {
    spend(n);
    return this.relations.referenceSet(n.identity, field).map((id) => {
      spend(n);
      return this.#node(id);
    });
  }
  // UML 2.5.1 §9.9.17.7 takes Types of all other Association ends.
  // Missing Types still contribute null to the set. A classifier-owned
  // Property uses the inverse Classifier::attribute role instead.
  #context(n: Node, spend: Work): NativeSubsettingContext {
    spend(n);
    const hit = this.#contextCache.get(key(n.identity));
    if (hit) {
      for (const _ of hit) spend(n);
      return hit;
    }
    const association = this.#refs(n, 'association', spend)[0],
      values: (UmlModelIdentity | null)[] = [];
    if (association) {
      for (const end of this.#refs(association, 'memberEnd', spend))
        if (key(end.identity) !== key(n.identity)) {
          const type = this.#refs(end, 'type', spend)[0];
          values.push(type?.identity ?? null);
        }
    } else {
      spend(n);
      values.push(...this.relations.associationEndSet(n.identity, 'A_attribute_classifier-classifier'));
    }
    const result = immutableData([
      ...new Map(values.map((id) => [id === null ? 'null' : key(id), id])).values(),
    ]);
    this.#contextCache.set(key(n.identity), result);
    return result;
  }
  subsettingContext(reference: UmlModelReference, from?: string): NativeSubsettingContext {
    return this.#context(this.#property(reference, from), this.#work());
  }
  #classifierIndex(n: Node, spend: Work): NativeClassifierIndex {
    if (!this.#classifiers) {
      let cost = 0;
      this.#classifiers = new NativeClassifierIndex(this.relations, {
        maxSteps: this.maxSteps,
        initializeWork: () => {
          spend(n);
          cost++;
        },
      });
      this.#classifierSetupSteps = cost;
    } else for (let i = 0; i < this.#classifierSetupSteps; i++) spend(n);
    return this.#classifiers;
  }
  #conforms(a: UmlModelIdentity | null, b: UmlModelIdentity | null, n: Node, spend: Work): NativeOclScalar {
    spend(n);
    if (a === null) return oclInvalid('Native conformsTo navigation on a null Type receiver is invalid.');
    const source = this.#node(a);
    // UML 2.5.1 §§7.8.21.7 and 9.9.4.7 define the default and override.
    // Type.conformsTo defaults to false. The Classifier override first checks
    // other.oclIsKindOf(Classifier),which is false for a null argument.
    if (!this.#is(source, 'Classifier') || b === null) return oclBoolean(false);
    const target = this.#node(b);
    if (!this.#is(target, 'Classifier')) return oclBoolean(false);
    return oclBoolean(this.#classifierIndex(source, spend).conformsTo(a, b, undefined, () => spend(source)));
  }
  #fold(operation: 'and' | 'or', values: readonly NativeOclScalar[], n: Node, spend: Work): NativeOclScalar {
    let value = oclBoolean(operation === 'and');
    for (const next of values) {
      spend(n);
      value = oclLogical(operation, value, next);
    }
    return value;
  }
  inspect(): NativePropertySubsettingReport {
    return (this.#report ??= this.#inspect());
  }
  inspectReferences(references: readonly UmlModelReference[]): NativePropertySubsettingReport {
    return this.#inspect(references);
  }
  #inspect(references?: readonly UmlModelReference[]): NativePropertySubsettingReport {
    const diagnostics: SemanticDiagnostic[] = [],
      decisions: NativePropertySubsettingDecision[] = [],
      spend = this.#work();
    let properties = 0,
      checkedSubsettings = 0;
    try {
      const subjects =
        references === undefined
          ? [...this.#nodes.values()].filter((n) => this.#is(n, 'Property'))
          : [
              ...new Map(
                references.map((ref) => {
                  const n = this.#property(ref);
                  spend(n);
                  return [key(n.identity), n] as const;
                }),
              ).values(),
            ];
      for (const n of subjects) {
        spend(n);
        properties++;
        const targets = this.#refs(n, 'subsettedProperty', spend);
        if (!targets.length) continue;
        const sourceContext = this.#context(n, spend);
        for (const target of targets) {
          checkedSubsettings++;
          const targetContext = this.#context(target, spend),
            contextConformance = sourceContext.length
              ? this.#fold(
                  'and',
                  sourceContext.map((sc) =>
                    this.#fold(
                      'or',
                      targetContext.map((c) => this.#conforms(sc, c, n, spend)),
                      n,
                      spend,
                    ),
                  ),
                  n,
                  spend,
                )
              : oclBoolean(false);
          if (!satisfied(contextConformance))
            diagnostics.push(
              this.#issue(
                n,
                'Property-subsetting_context_conforms',
                'Every subsetting context must find a conforming context for this target;the native expression is ' +
                  (contextConformance.kind === 'boolean'
                    ? String(contextConformance.value)
                    : contextConformance.kind) +
                  '.',
                'invalid-model',
                target,
              ),
            );
          const sourceType = this.#refs(n, 'type', spend)[0]?.identity ?? null,
            targetType = this.#refs(target, 'type', spend)[0]?.identity ?? null,
            typeConformance = this.#conforms(sourceType, targetType, n, spend);
          let upperBoundConformance: NativeOclScalar | undefined;
          if (!satisfied(typeConformance))
            diagnostics.push(
              this.#issue(
                n,
                'Property-subsetting_rules',
                'The native Type-conformance branch is not true;no upper bound can make the conjunction true.',
                'invalid-model',
                target,
              ),
            );
          else
            try {
              spend(n);
              const a = this.#multiplicity.upperBound(n.identity),
                b = this.#multiplicity.upperBound(target.identity);
              upperBoundConformance = oclBoolean(b === '*' || (a !== '*' && BigInt(a) <= BigInt(b)));
              if (!satisfied(upperBoundConformance))
                diagnostics.push(
                  this.#issue(
                    n,
                    'Property-subsetting_rules',
                    'The subsetting Property upper bound exceeds its target upper bound.',
                    'invalid-model',
                    target,
                  ),
                );
            } catch (error) {
              if (!(error instanceof SemanticDataError)) throw error;
              if (
                error.diagnostics.some(
                  (d) =>
                    d.code === 'subsetting-work-budget-exhausted' ||
                    d.code === 'property-work-budget-exhausted',
                )
              )
                throw error;
              diagnostics.push(
                ...error.diagnostics.map((d) => ({
                  ...d,
                  relatedElements: [...(d.relatedElements ?? []), n.identity, target.identity],
                })),
              );
            }
          const name = (p: Node): NativeOclScalar => {
              const value = p.element.properties.name?.[0];
              return typeof value === 'string' ? { kind: 'string', value } : oclNull;
            },
            namesDiffer = oclLogical('not', oclEqual(name(target), name(n)));
          spend(n);
          if (!satisfied(namesDiffer))
            diagnostics.push(
              this.#issue(
                n,
                'Property-subsetted_property_names',
                'Subsetted Property names must differ under native nullable-name equality.',
                'invalid-model',
                target,
              ),
            );
          decisions.push({
            property: n.identity,
            target: target.identity,
            sourceContext,
            targetContext,
            contextConformance,
            typeConformance,
            ...(upperBoundConformance === undefined ? {} : { upperBoundConformance }),
            namesDiffer,
          });
        }
      }
    } catch (error) {
      if (!(error instanceof SemanticDataError)) throw error;
      diagnostics.push(...error.diagnostics);
    }
    return immutableData({
      status: diagnostics.some((d) => d.category === 'invalid-model')
        ? 'invalid'
        : diagnostics.length
          ? 'inconclusive'
          : 'pass-facet',
      properties,
      checkedSubsettings,
      decisions,
      diagnostics,
      rules: [
        'Property-subsetting_context_conforms',
        'Property-subsetting_rules',
        'Property-subsetted_property_names',
      ],
      fullPropertySemantics: false,
      fullDerivedUnionSemantics: false,
      fullModelValidation: false,
    });
  }
  assertSubsettings(): void {
    const report = this.inspect();
    if (report.diagnostics.length) throw new SemanticDataError(report.diagnostics);
  }
}
