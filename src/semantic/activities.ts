import { getUmlMetamodelCatalog, type MetamodelDefinition, type UmlMetamodelCatalog } from './catalog.js';
import { nativeDefault } from './defaults.js';
import { immutableData } from './immutable.js';
import { NativeReferenceRelations } from './relations.js';
import { NativeStoredPropertyIndex } from './properties.js';
import { nativeActivityRules, nativeActivityRule } from './activity-rules.js';
import { nativeActivityContext } from './redefinition-kind-queries.js';
import {
  nativeObjectFlowRules,
  nativeObjectFlowRule,
  nativeObjectFlowContract,
  type ObjectFlowRuleGraph,
} from './object-flow-rules.js';
import {
  nativeDecisionNodeRules,
  nativeDecisionNodeRule,
  nativeDecisionNodeSourceConflict,
  nativeDecisionNodeContract,
  type DecisionNodeProseObligation,
} from './decision-node-rules.js';
import { nativeControlNodeRules, nativeControlNodeRule } from './control-node-rules.js';
import {
  nativeObjectNodeRules,
  nativeObjectNodeRule,
  nativeObjectNodeContract,
} from './object-node-rules.js';
import { NativeBehaviorIndex } from './behaviors.js';
import { NativeMultiplicityIndex } from './multiplicity.js';
import { NativeClassifierIndex } from './classifiers.js';
import { NativeValueSpecificationIndex } from './value-specifications.js';
import {
  SemanticReferenceIndex,
  SemanticDataError,
  type SemanticDiagnostic,
  type UmlModelDocument,
  type UmlModelElement,
  type UmlModelReference,
  parseUmlModelJson,
} from './resources.js';
import type { UmlModelIdentity } from './ownership.js';
interface Node {
  identity: UmlModelIdentity;
  element: UmlModelElement;
  path: string;
}
const key = (r: UmlModelIdentity) => JSON.stringify([r.resource, r.ref]);
export interface NativeActivityDecision {
  readonly element: UmlModelIdentity;
  readonly rule: string;
  readonly sourceOwner: string;
  readonly sourcePath: string;
  readonly value?: boolean;
  readonly sourceLimited?: true;
}
export interface NativeObjectFlowSemanticDecision {
  readonly element: UmlModelIdentity;
  readonly role: 'selection' | 'transformation';
  readonly clause: '15.2.3.4';
  readonly value?: boolean;
}
export interface NativeObjectNodeSemanticDecision {
  readonly element: UmlModelIdentity;
  readonly role: 'selection';
  readonly clause: '15.4.3.1';
  readonly value?: boolean;
}
export interface NativeDecisionNodeSemanticDecision {
  readonly element: UmlModelIdentity;
  readonly clause: '15.3.3.6';
  readonly value?: boolean;
  readonly failedObligation?: DecisionNodeProseObligation;
}
export interface NativeActivitySourceIssue {
  readonly element: UmlModelIdentity;
  readonly rule: string;
  readonly sourcePath: string;
  readonly clause: '15.3.3.6';
  readonly kind: 'formal-prose-conflict';
  readonly nativeValue: false;
}
export interface NativeActivityReport {
  readonly decisionNodeSemantics?: readonly NativeDecisionNodeSemanticDecision[];
  readonly sourceIssues?: readonly NativeActivitySourceIssue[];
  readonly fullDecisionNodeValidation?: false;
  readonly fullControlNodeValidation?: false;
  readonly objectNodeSemantics: readonly NativeObjectNodeSemanticDecision[];
  readonly fullObjectNodeValidation: false;
  readonly semantics: readonly NativeObjectFlowSemanticDecision[];
  readonly fullObjectFlowValidation: false;
  readonly status: 'pass-facet' | 'invalid' | 'inconclusive';
  readonly decisions: readonly NativeActivityDecision[];
  readonly diagnostics: readonly SemanticDiagnostic[];
  readonly rules: readonly string[];
  readonly fullActivityValidation: false;
  readonly fullModelValidation: false;
}
/** Check selected UML 2.5.1 Chapter 15 facts with the source rule identities. */
export class NativeActivityIndex {
  readonly document: UmlModelDocument;
  readonly relations: NativeReferenceRelations;
  readonly maxSteps: number;
  readonly controlNodeChecks: boolean;
  #trustedWork?: (id: UmlModelIdentity) => void;
  #catalog: UmlMetamodelCatalog;
  #references: SemanticReferenceIndex;
  #nodes = new Map<string, Node>();
  #rules: readonly MetamodelDefinition[];
  #report?: NativeActivityReport;
  constructor(
    input: UmlModelDocument | NativeReferenceRelations,
    options: {
      readonly maxSteps?: number;
      readonly maxReferenceFacts?: number;
      readonly controlNodeChecks?: boolean;
    } = {},
    trustedWork?: (id: UmlModelIdentity) => void,
  ) {
    this.#trustedWork = trustedWork;
    this.maxSteps = options.maxSteps ?? 100000;
    if (!Number.isSafeInteger(this.maxSteps) || this.maxSteps < 1)
      throw new SemanticDataError([
        {
          severity: 'error',
          category: 'malformed-transport',
          code: 'invalid-activity-work-budget',
          path: '/options/maxSteps',
          message: 'Activity analysis needs a positive safe-integer work budget.',
          hint: 'Supply a finite positive maxSteps.',
        },
      ]);
    if (options.controlNodeChecks !== undefined && typeof options.controlNodeChecks !== 'boolean')
      throw new SemanticDataError([
        {
          severity: 'error',
          category: 'malformed-transport',
          code: 'invalid-control-node-check-option',
          path: '/options/controlNodeChecks',
          message: 'controlNodeChecks must be a Boolean.',
          hint: 'Use true to request the explicit native control-node rules.',
        },
      ]);
    this.controlNodeChecks = options.controlNodeChecks ?? false;
    this.document = input instanceof NativeReferenceRelations ? input.document : parseUmlModelJson(input);
    if (!['2.5', '2.5.1'].includes(this.document.umlVersion))
      throw new SemanticDataError([
        {
          severity: 'error',
          category: 'unsupported-capability',
          code: 'native-activity-profile-unavailable',
          path: '/umlVersion',
          message: 'These native Activity rules require UML2.5or2.5.1.',
          hint: 'Retain the declared edition;no version fallback is applied.',
        },
      ]);
    this.relations =
      input instanceof NativeReferenceRelations
        ? input
        : new NativeReferenceRelations(this.document, { maxFacts: options.maxReferenceFacts });
    new NativeStoredPropertyIndex(this.document).assertStoredProperties();
    this.#catalog = getUmlMetamodelCatalog(this.document.umlVersion);
    this.#references = new SemanticReferenceIndex(this.document);
    const ids = Object.entries(nativeActivityRules)
      .flatMap(([owner, names]) => names.map((name) => owner + '-' + name))
      .concat(
        nativeObjectFlowRules.map((name) => 'ObjectFlow-' + name),
        nativeObjectNodeRules.map((name) => 'ObjectNode-' + name),
        this.controlNodeChecks
          ? Object.entries(nativeControlNodeRules)
              .flatMap(([owner, names]) => names.map((name) => owner + '-' + name))
              .concat(nativeDecisionNodeRules.map((name) => 'DecisionNode-' + name))
          : [],
      );
    this.#rules = ids.map((id) => this.#catalog.definition(id));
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
  #node(r: UmlModelReference, from?: string): Node {
    const result = this.#references.resolve(r, from);
    if (!result.ok) throw new SemanticDataError([result.diagnostic]);
    return this.#nodes.get(key(result.target))!;
  }
  #issue(
    n: Node,
    code: string,
    message: string,
    category: SemanticDiagnostic['category'] = 'invalid-model',
    related: readonly string[] = [],
  ): SemanticDiagnostic {
    return {
      severity: 'error',
      category,
      code,
      message,
      path: n.path,
      resourceUri: n.identity.resource,
      elementId: n.identity.ref,
      ...(related.length ? { relatedElements: related.map((id) => this.#nodes.get(id)!.identity) } : {}),
      hint:
        code === 'decision-node-published-source-conflict'
          ? 'Preserve the published result and inspect the separate prose contract;do not change valid Parameters or invent a flow to satisfy a conflicting expression.'
          : code === 'object-node-source-type-query-unavailable'
            ? 'Retain the untyped facts;the published formal/prose discrepancy needs an explicit interpretation,not invented types.'
            : category === 'inconclusive'
              ? 'Establish the missing static behavior/expression interpretation or increase an exhausted explicit budget;no validity was inferred.'
              : 'Repair the located native parameter,edge,group or ownership facts;names and layout do not supply them.',
    };
  }
  #graph(): ObjectFlowRuleGraph {
    let steps = 0,
      behaviors: NativeBehaviorIndex | undefined,
      multiplicities: NativeMultiplicityIndex | undefined,
      classifiers: NativeClassifierIndex | undefined,
      values: NativeValueSpecificationIndex | undefined;
    const spend = (id: string) => {
      this.#trustedWork?.(this.#nodes.get(id)!.identity);
      if (++steps > this.maxSteps)
        throw new SemanticDataError([
          this.#issue(
            this.#nodes.get(id)!,
            'activity-work-budget-exhausted',
            'Activity analysis exceeded its shared ' + this.maxSteps + '-step budget.',
            'inconclusive',
          ),
        ]);
    };
    const issue = (
      code: string,
      id: string,
      related: readonly string[],
      category: SemanticDiagnostic['category'] = 'invalid-model',
    ) =>
      new SemanticDataError([
        this.#issue(
          this.#nodes.get(id)!,
          code,
          code === 'object-node-source-type-query-unavailable'
            ? 'The native ObjectNode body navigates absent self.type while clause15.4.3.1 explicitly permits fully untyped selector domains;no Boolean was invented.'
            : 'Native Activity/ObjectFlow evaluation needs established receivers,types,bounds and behavior semantics.',
          category,
          related,
        ),
      ]);
    const graph: ObjectFlowRuleGraph = {
      is: (id, type) => this.#catalog.isSubtypeOf(this.#nodes.get(id)!.element.metaclass, type),
      spend,
      refs: (id, field) => {
        const n = this.#nodes.get(id)!;
        spend(id);
        return this.relations.referenceSet(n.identity, field).map((r) => {
          spend(id);
          return key(this.#node(r).identity);
        });
      },
      scalar: (id, field) => {
        spend(id);
        const n = this.#nodes.get(id)!;
        return (
          n.element.properties[field]?.[0] ??
          nativeDefault(this.#catalog.property(n.element.metaclass, field), this.#catalog)
        );
      },
      issue,
      unavailable: (code, id, related) => issue(code, id, related, 'inconclusive'),
      parameters: (id, kind) => {
        spend(id);
        behaviors ??= new NativeBehaviorIndex(this.relations, {
          maxSteps: this.maxSteps,
          consumeWork: (r) => spend(key(r)),
        });
        return (
          kind === 'input'
            ? behaviors.inputParameters(this.#nodes.get(id)!.identity)
            : behaviors.outputParameters(this.#nodes.get(id)!.identity)
        ).map(key);
      },
      multiplicity: (id) => {
        spend(id);
        multiplicities ??= new NativeMultiplicityIndex(this.document);
        return multiplicities.multiplicity(this.#nodes.get(id)!.identity);
      },
      conforms: (source, target) => {
        spend(source);
        classifiers ??= new NativeClassifierIndex(this.relations, {
          maxSteps: this.maxSteps,
          initializeWork: () => spend(source),
        });
        return classifiers.conformsTo(
          this.#nodes.get(source)!.identity,
          this.#nodes.get(target)!.identity,
          undefined,
          () => spend(source),
        );
      },
      bound: (id, field) => {
        spend(id);
        const rs = graph.refs(id, field);
        if (!rs.length) return field === 'upperBound' ? '*' : '1';
        if (rs.length !== 1) throw issue('object-flow-bound-cardinality', id, rs);
        const value = rs[0]!;
        if (!graph.is(value, 'LiteralUnlimitedNatural'))
          throw issue(
            graph.is(value, 'LiteralSpecification')
              ? 'object-flow-bound-not-unlimited-natural'
              : 'object-flow-bound-uninterpreted',
            id,
            [value],
            graph.is(value, 'LiteralSpecification') ? 'invalid-model' : 'inconclusive',
          );
        values ??= new NativeValueSpecificationIndex(this.relations, {
          maxSteps: this.maxSteps,
          consumeWork: (r) => spend(key(r)),
        });
        const result = values.unlimitedValue(this.#nodes.get(value)!.identity);
        if (result === null) throw issue('object-flow-bound-uninterpreted', id, [value], 'inconclusive');
        if (field === 'weight' && result === '0') throw issue('object-flow-weight-zero', id, [value]);
        return result;
      },
    };
    return graph;
  }
  containingActivity(reference: UmlModelReference, from?: string): UmlModelIdentity | undefined {
    const n = this.#node(reference, from),
      result = nativeActivityContext(key(n.identity), this.#graph());
    return result === undefined ? undefined : this.#nodes.get(result)!.identity;
  }
  inspect(): NativeActivityReport {
    return (this.#report ??= this.#inspect());
  }
  #inspect(): NativeActivityReport {
    const graph = this.#graph(),
      decisions: NativeActivityDecision[] = [],
      semantics: NativeObjectFlowSemanticDecision[] = [],
      objectNodeSemantics: NativeObjectNodeSemanticDecision[] = [],
      decisionNodeSemantics: NativeDecisionNodeSemanticDecision[] = [],
      sourceIssues: NativeActivitySourceIssue[] = [],
      diagnostics: SemanticDiagnostic[] = [];
    const capture = (error: unknown, prefix: string) => {
      if (!(error instanceof SemanticDataError)) throw error;
      if (error.diagnostics.some((d) => d.code.endsWith('budget-exhausted'))) throw error;
      diagnostics.push(...error.diagnostics.map((d) => ({ ...d, message: prefix + ': ' + d.message })));
    };
    try {
      for (const n of this.#nodes.values()) {
        const id = key(n.identity);
        for (const rule of this.#rules) {
          graph.spend(id);
          if (!this.#catalog.isSubtypeOf(n.element.metaclass, rule.owner!)) continue;
          let value: boolean | undefined,
            sourceLimited = false;
          try {
            value =
              rule.owner === 'ObjectFlow'
                ? nativeObjectFlowRule(id, rule.facts!.name!, graph)
                : rule.owner === 'ObjectNode'
                  ? nativeObjectNodeRule(id, rule.facts!.name!, graph)
                  : rule.owner === 'DecisionNode'
                    ? nativeDecisionNodeRule(id, rule.facts!.name!, graph)
                    : Object.hasOwn(nativeControlNodeRules, rule.owner!)
                      ? nativeControlNodeRule(id, rule.owner!, rule.facts!.name!, graph)
                      : nativeActivityRule(id, rule.owner!, rule.facts!.name!, graph);
            if (!value) {
              sourceLimited =
                rule.owner === 'DecisionNode' &&
                nativeDecisionNodeSourceConflict(id, rule.facts!.name!, graph);
              if (sourceLimited) {
                sourceIssues.push({
                  element: n.identity,
                  rule: rule.id,
                  sourcePath: rule.sourcePath,
                  clause: '15.3.3.6',
                  kind: 'formal-prose-conflict',
                  nativeValue: false,
                });
                diagnostics.push(
                  this.#issue(
                    n,
                    'decision-node-published-source-conflict',
                    rule.id +
                      ' is false in the published expression,while its optional-flow/return-signature prose permits these facts;see the separate DecisionNode contract.',
                    'inconclusive',
                  ),
                );
              } else
                diagnostics.push(
                  this.#issue(
                    n,
                    rule.id,
                    'The native ' + rule.id + ' predicate is false.',
                    'invalid-model',
                    rule.owner === 'ActivityEdge'
                      ? [...graph.refs(id, 'source'), ...graph.refs(id, 'target')]
                      : [],
                  ),
                );
            }
          } catch (error) {
            capture(error, rule.id);
          }
          decisions.push({
            element: n.identity,
            rule: rule.id,
            sourceOwner: rule.owner!,
            sourcePath: rule.sourcePath,
            ...(value === undefined ? {} : { value }),
            ...(sourceLimited ? { sourceLimited: true as const } : {}),
          });
        }
        if (this.controlNodeChecks && graph.is(id, 'DecisionNode')) {
          let value: boolean | undefined, failedObligation: DecisionNodeProseObligation | undefined;
          try {
            const result = nativeDecisionNodeContract(id, graph);
            value = result.value;
            failedObligation = result.failed;
            if (!value)
              diagnostics.push(
                this.#issue(
                  n,
                  'decision-node-' + failedObligation,
                  'The selected DecisionNode ' +
                    failedObligation +
                    ' obligation in clause15.3.3.6 is false.',
                ),
              );
          } catch (error) {
            capture(error, 'DecisionNode static semantics');
          }
          decisionNodeSemantics.push({
            element: n.identity,
            clause: '15.3.3.6',
            ...(value === undefined ? {} : { value }),
            ...(failedObligation === undefined ? {} : { failedObligation }),
          });
        }
        if (graph.is(id, 'ObjectNode') && graph.refs(id, 'selection').length) {
          let value: boolean | undefined;
          try {
            value = nativeObjectNodeContract(id, graph);
            if (!value)
              diagnostics.push(
                this.#issue(
                  n,
                  'object-node-selection-contract',
                  'The ObjectNode selection parameter contract in clause15.4.3.1 is false.',
                ),
              );
          } catch (error) {
            capture(error, 'ObjectNode selection semantics');
          }
          objectNodeSemantics.push({
            element: n.identity,
            role: 'selection',
            clause: '15.4.3.1',
            ...(value === undefined ? {} : { value }),
          });
        }
        if (graph.is(id, 'ObjectFlow'))
          for (const role of ['selection', 'transformation'] as const)
            if (graph.refs(id, role).length) {
              let value: boolean | undefined;
              try {
                value = nativeObjectFlowContract(id, role, graph);
                if (!value)
                  diagnostics.push(
                    this.#issue(
                      n,
                      'object-flow-' + role + '-contract',
                      'The ObjectFlow ' + role + ' parameter contract in clause15.2.3.4 is false.',
                    ),
                  );
              } catch (error) {
                capture(error, 'ObjectFlow ' + role + ' semantics');
              }
              semantics.push({
                element: n.identity,
                role,
                clause: '15.2.3.4',
                ...(value === undefined ? {} : { value }),
              });
            }
      }
    } catch (error) {
      if (!(error instanceof SemanticDataError)) throw error;
      diagnostics.push(...error.diagnostics);
    }
    return immutableData({
      status: diagnostics.some(
        (d) => d.category === 'invalid-model' || d.category === 'unresolved-resource',
      )
        ? 'invalid'
        : diagnostics.length
          ? 'inconclusive'
          : 'pass-facet',
      decisions,
      semantics,
      objectNodeSemantics,
      diagnostics,
      rules: this.#rules.map((r) => r.id),
      ...(this.controlNodeChecks
        ? {
            fullControlNodeValidation: false as const,
            fullDecisionNodeValidation: false as const,
            decisionNodeSemantics,
            sourceIssues,
          }
        : {}),
      fullObjectNodeValidation: false,
      fullObjectFlowValidation: false,
      fullActivityValidation: false,
      fullModelValidation: false,
    });
  }
}
