import type { UmlDiagramInterchangeCatalog, DiagramMetamodelConstraint } from './diagram-catalog.js';
import type { MetamodelSourceIdentity, QualifiedMetamodelProperty } from './metamodel-source-graph.js';
import type { UmlDiagramAtom } from './diagram-resources.js';
import type { UmlModelIdentity } from './ownership.js';
import { SemanticDataError, type SemanticDiagnostic } from './resources.js';
import { oclBoolean, oclInvalid, type NativeOclScalar } from './ocl-values.js';
import { nativeRealValueKey } from './properties.js';
import { umlDiRuleBodyHashes } from './diagram-rule-pin.js';
import { immutableData } from './immutable.js';
const U = 'http://www.omg.org/spec/UML/20161101/UMLDI.xmi',
  M = 'http://www.omg.org/spec/UML/20161101/UML.xmi';
const key = (id: UmlModelIdentity) => JSON.stringify([id.resource, id.ref]);
export const sourceLimitedUmlDiRules = immutableData([
  'UMLAssociationOrConnectorOrLinkShape-edge_instancespec',
  'UMLStereotypePropertyValueLabel-prop_on_stereotype',
] as const);
export const dependencyLimitedUmlDiRules = immutableData([
  'UMLStereotypePropertyValueLabel-stereotypedElement',
] as const);
export interface UmlDiRuleSubject {
  readonly identity: UmlModelIdentity;
  readonly metaclass: MetamodelSourceIdentity;
  readonly diagram: boolean;
  readonly path: string;
}
export interface UmlDiRuleProperty {
  readonly property: QualifiedMetamodelProperty;
  readonly values: readonly UmlDiagramAtom[];
  readonly orderKnown: boolean;
  readonly stored: boolean;
}
/** Host callbacks come from the trusted snapshot index,never model JSON. */
export interface UmlDiRuleHost {
  readonly catalog: UmlDiagramInterchangeCatalog;
  elements(): readonly UmlDiRuleSubject[];
  element(id: UmlModelIdentity): UmlDiRuleSubject;
  property(id: UmlModelIdentity, name: string | MetamodelSourceIdentity): UmlDiRuleProperty;
  hasProperty(id: UmlModelIdentity, name: string): boolean;
  isKind(id: UmlModelIdentity, type: MetamodelSourceIdentity): boolean;
  spend(path: string): void;
}
export interface UmlDiRuleCheck {
  readonly element: UmlModelIdentity;
  readonly rule: MetamodelSourceIdentity;
  readonly source: DiagramMetamodelConstraint;
  readonly status: 'satisfied' | 'violated' | 'inconclusive';
  readonly value?: NativeOclScalar;
  readonly diagnostics: readonly SemanticDiagnostic[];
  readonly interpretation: 'machine-predicate' | 'published-prose' | 'source-limited' | 'dependency-limited';
}
export interface UmlDiagramRuleReport {
  readonly format: 'inkstick.uml-diagram-rules';
  readonly version: 1;
  readonly status: 'pass-facet' | 'invalid' | 'inconclusive';
  readonly checks: readonly UmlDiRuleCheck[];
  readonly diagnostics: readonly SemanticDiagnostic[];
  readonly implementedRuleIds: readonly string[];
  readonly unverifiedRuleIds: readonly string[];
  readonly fullUmlDiRuleConformance: false;
  readonly fullOclConformance: false;
  readonly fullModelValidation: false;
}
const limited = new Set<string>([...sourceLimitedUmlDiRules, ...dependencyLimitedUmlDiRules]);
const prose = new Set([
  'UMLTypedElementLabel-modelElement_type',
  'UMLStateMachineDiagram-isd_isl_req',
  'UMLDeploymentDiagram-no_modelElement',
]);
class QueryUnavailable extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly related: readonly UmlModelIdentity[] = [],
  ) {
    super(message);
  }
}
export class UmlDiagramRuleIndex {
  readonly host: UmlDiRuleHost;
  #report?: UmlDiagramRuleReport;
  constructor(host: UmlDiRuleHost) {
    this.host = host;
    for (const r of this.#rules()) {
      const hashes = r.specifications.flatMap((s) => s.bodies.map((b) => b.sha256)),
        expected = umlDiRuleBodyHashes[r.ref as keyof typeof umlDiRuleBodyHashes];
      if (!expected || JSON.stringify(hashes) !== JSON.stringify(expected))
        throw new SemanticDataError([
          {
            severity: 'error',
            category: 'unsupported-capability',
            code: 'uml-di-rule-source-mismatch',
            path: '',
            message: 'Published source signature differs for ' + r.ref + '.',
            hint: 'Review the new source and predicate binding;do not evaluate a silently changed standard.',
          },
        ]);
    }
    Object.freeze(this);
  }
  #rules() {
    return this.host.catalog.diagramConstraints.filter((r) => r.source === U);
  }
  #read(id: UmlModelIdentity, p: string | MetamodelSourceIdentity) {
    this.host.spend(this.host.element(id).path);
    return this.host.property(id, p);
  }
  #refs(id: UmlModelIdentity, p: string | MetamodelSourceIdentity): readonly UmlModelIdentity[] {
    return this.#read(id, p).values.map((v) => {
      if (!v || typeof v !== 'object' || !('ref' in v))
        throw new QueryUnavailable(
          'uml-di-query-value-unavailable',
          'Expected an identity reference in the native property.',
          [id],
        );
      return { resource: v.resource ?? id.resource, ref: v.ref };
    });
  }
  #models(id: UmlModelIdentity) {
    return this.#refs(id, { source: U, ref: 'UMLDiagramElement-modelElement' });
  }
  #kind(id: UmlModelIdentity, name: string, source = M) {
    this.host.spend(this.host.element(id).path);
    return this.host.isKind(id, { source, ref: name });
  }
  #one(id: UmlModelIdentity, p: string | MetamodelSourceIdentity): UmlDiagramAtom | undefined {
    const values = this.#read(id, p).values;
    if (values.length > 1)
      throw new QueryUnavailable('uml-di-scalar-unavailable', 'A scalar navigation has multiple values.', [
        id,
      ]);
    return values[0];
  }
  #boolean(id: UmlModelIdentity, p: string): boolean {
    const value = this.#one(id, p);
    if (typeof value !== 'boolean')
      throw new QueryUnavailable(
        'uml-di-boolean-unavailable',
        'A native Boolean scalar is absent or invalid.',
        [id],
      );
    return value;
  }
  #modelSingle(id: UmlModelIdentity): UmlModelIdentity {
    const values = this.#models(id);
    if (values.length !== 1)
      throw new QueryUnavailable(
        'uml-di-selection-inconclusive',
        'The source first/any selection requires a known singleton.',
        [id],
      );
    return values[0]!;
  }
  #equals(a: readonly UmlModelIdentity[], b: readonly UmlModelIdentity[]): boolean {
    const x = new Set(a.map(key)),
      y = new Set(b.map(key));
    return x.size === y.size && [...x].every((k) => y.has(k));
  }
  #incidentModels(id: UmlModelIdentity): readonly UmlModelIdentity[] {
    const result: UmlModelIdentity[] = [];
    for (const edge of [...this.#refs(id, 'sourceEdge'), ...this.#refs(id, 'targetEdge')]) {
      this.host.spend(this.host.element(edge).path);
      result.push(...this.#models(edge));
    }
    return result;
  }
  #definingEnd(end: UmlModelIdentity): readonly UmlModelIdentity[] {
    const connectors = this.#refs(end, 'connector');
    if (connectors.length !== 1)
      throw new QueryUnavailable(
        'uml-di-connector-context-inconclusive',
        'ConnectorEnd requires its actual owning Connector.',
        [end],
      );
    const connector = connectors[0]!,
      types = this.#refs(connector, 'type');
    if (!types.length) return [];
    if (types.length !== 1)
      throw new QueryUnavailable(
        'uml-di-connector-context-inconclusive',
        'Connector type is not a known scalar.',
        [connector],
      );
    const ends = this.#read(connector, 'end'),
      members = this.#read(types[0]!, 'memberEnd');
    if (!ends.orderKnown || !members.orderKnown)
      throw new QueryUnavailable(
        'uml-di-derived-order-inconclusive',
        'ConnectorEnd.definingEnd needs actual Connector.end and Association.memberEnd order.',
        [end, connector, types[0]!],
      );
    const endIds = this.#refs(connector, 'end'),
      memberIds = this.#refs(types[0]!, 'memberEnd'),
      at = endIds.findIndex((e) => key(e) === key(end));
    if (at < 0 || at >= memberIds.length)
      throw new QueryUnavailable(
        'uml-di-derived-index-invalid',
        'The source definingEnd query has no valid sequence position.',
        [end, connector],
      );
    const result = [memberIds[at]!],
      asserted = this.#read(end, 'definingEnd');
    if (asserted.stored && !this.#equals(this.#refs(end, 'definingEnd'), result))
      throw new QueryUnavailable(
        'uml-di-derived-assertion-conflict',
        'Stored ConnectorEnd.definingEnd disagrees with its native positional derivation.',
        [end],
      );
    return result;
  }
  #machineForState(state: UmlModelIdentity): UmlModelIdentity | undefined {
    const seen = new Set<string>();
    let vertex = state;
    while (!seen.has(key(vertex))) {
      this.host.spend(this.host.element(vertex).path);
      seen.add(key(vertex));
      const containers = this.#refs(vertex, 'container');
      if (containers.length !== 1) return;
      const region = containers[0]!,
        machine = this.#refs(region, 'stateMachine');
      if (machine.length === 1) return machine[0];
      const parents = this.#refs(region, 'state');
      if (parents.length !== 1) return;
      vertex = parents[0]!;
    }
    throw new QueryUnavailable(
      'uml-di-state-container-cycle',
      'State containment cycles prevent native context interpretation.',
      [state],
    );
  }
  #extended(machine: UmlModelIdentity): ReadonlySet<string> {
    const seen = new Set<string>(),
      active = new Set<string>(),
      stack = [{ id: machine, exit: false }];
    while (stack.length) {
      const f = stack.pop()!,
        k = key(f.id);
      this.host.spend(this.host.element(f.id).path);
      if (f.exit) {
        active.delete(k);
        continue;
      }
      if (active.has(k))
        throw new QueryUnavailable(
          'uml-di-state-extension-cycle',
          'StateMachine extension contains a cycle.',
          [machine],
        );
      if (seen.has(k)) continue;
      seen.add(k);
      active.add(k);
      stack.push({ ...f, exit: true });
      for (const parent of this.#refs(f.id, 'extendedStateMachine')) stack.push({ id: parent, exit: false });
    }
    seen.delete(key(machine));
    return seen;
  }
  #inheritedRequirement(diagram: UmlModelIdentity): boolean {
    if (this.#boolean(diagram, 'isInheritedDashed') || this.#boolean(diagram, 'isInheritedLighter'))
      return true;
    const machine = this.#modelSingle(diagram),
      ancestors = this.#extended(machine),
      seen = new Set<string>(),
      queue = [diagram];
    let unknown = false;
    for (const element of queue) {
      this.host.spend(this.host.element(element).path);
      if (seen.has(key(element))) continue;
      seen.add(key(element));
      if (this.#kind(element, 'UMLStateShape', U))
        for (const state of this.#models(element)) {
          const owner = this.#machineForState(state);
          if (!owner) unknown = true;
          else if (ancestors.has(key(owner))) return false;
        }
      queue.push(...this.#refs(element, { source: U, ref: 'UMLDiagramElement-ownedElement' }));
    }
    if (unknown)
      throw new QueryUnavailable(
        'uml-di-inherited-context-inconclusive',
        'A visible State has no established containing StateMachine.',
        [diagram],
      );
    return true;
  }
  // Dispatch only source-bound invariants from OMG UML 2.5.1 UMLDI.xmi
  // (Annex B.2–B.6). Each predicate is checked against its stored body digest.
  #predicate(rule: string, id: UmlModelIdentity): NativeOclScalar {
    const models = () => this.#models(id),
      bool = (v: boolean) => oclBoolean(v);
    if (rule.endsWith('-no_modelElement')) return bool(models().length === 0);
    switch (rule) {
      case 'UMLAssociationEndLabel-modelElement_type': {
        let found = false;
        for (const e of models()) {
          this.host.spend(this.host.element(e).path);
          if (this.#refs(e, 'association').length) found = true;
        }
        return bool(found);
      }
      case 'UMLAssociationOrConnectorOrLinkShape-modelElement_mult':
      case 'UMLCompositeStructureDiagram-modelElement_mult':
      case 'UMLKeywordLabel-modeElement_mult':
      case 'UMLTypedElementLabel-modelElement_mult':
        return bool(models().length === 1);
      case 'UMLAssociationOrConnectorOrLinkShape-modelElement_type': {
        const e = this.#modelSingle(id);
        return bool(
          this.#kind(e, 'Association') ||
            this.#kind(e, 'Connector') ||
            (this.#kind(e, 'InstanceSpecification') &&
              this.#refs(e, 'classifier').some((c) => this.#kind(c, 'Association'))),
        );
      }
      case 'UMLAssociationOrConnectorOrLinkShape-edge_association': {
        if (this.#one(id, 'kind') !== 'diamond' || !models().every((e) => this.#kind(e, 'Association')))
          return bool(true);
        const a = this.#modelSingle(id),
          ends = this.#refs(a, 'memberEnd'),
          members = new Set(ends.map(key));
        return bool(
          ends.length === 2 && this.#incidentModels(id).filter((e) => members.has(key(e))).length === 2,
        );
      }
      case 'UMLAssociationOrConnectorOrLinkShape-edge_connector': {
        if (this.#one(id, 'kind') !== 'diamond' || !models().every((e) => this.#kind(e, 'Connector')))
          return bool(true);
        const connector = this.#modelSingle(id),
          ends = this.#refs(connector, 'end');
        if (ends.length !== 2) return bool(false);
        const defining = ends.flatMap((e) => this.#definingEnd(e)),
          members = new Set(defining.map(key));
        return bool(this.#incidentModels(id).filter((e) => members.has(key(e))).length === 2);
      }
      case 'UMLClassifierShape-doubleSided_isActive':
        return bool(
          !this.#boolean(id, 'isDoubleSided') ||
            models().every((e) => this.#kind(e, 'Class') && this.#boolean(e, 'isActive')),
        );
      case 'UMLCompositeStructureDiagram-modelElement_type': {
        const e = this.#modelSingle(id);
        return bool(
          this.#kind(e, 'StructuredClassifier') ||
            (this.#kind(e, 'InstanceSpecification') &&
              this.#refs(e, 'classifier').some((c) => this.#kind(c, 'StructuredClassifier'))),
        );
      }
      case 'UMLDiagram-no-frame-no-heading':
        return bool((this.#boolean(id, 'isFrame') === false) === (this.#refs(id, 'heading').length === 0));
      case 'UMLDiagram-heading_modelElement': {
        const headings = this.#refs(id, 'heading');
        return bool(!headings.length || this.#equals(this.#models(headings[0]!), models()));
      }
      case 'UMLLabel-modelElement_mult':
        return bool(models().length <= 1);
      case 'UMLLabel-no_icon':
        return bool(!this.#boolean(id, 'isIcon'));
      case 'UMLStyle-fontsize_positive': {
        const value = this.#one(id, 'fontSize');
        if (value === undefined)
          return oclInvalid('The source invariant fontSize>0 has a null scalar operand.');
        if (!value || typeof value !== 'object' || !('real' in value))
          return oclInvalid('fontSize is not a native Real.');
        const n = nativeRealValueKey(value.real);
        return bool(n !== '0e0' && !n.startsWith('-'));
      }
      case 'UMLTypedElementLabel-modelElement_type':
        return bool(
          models().every(
            (e) =>
              ['Slot', 'InstanceSpecification', 'InstanceValue'].some((t) => this.#kind(e, t)) ||
              this.host.hasProperty(e, 'type'),
          ),
        );
      case 'UMLActivityDiagram-frame':
        return bool(!(this.#boolean(id, 'isActivityFrame') && this.#boolean(id, 'isFrame')));
      case 'UMLStateMachineDiagram-isd_isl_xor':
        return bool(!(this.#boolean(id, 'isInheritedDashed') && this.#boolean(id, 'isInheritedLighter')));
      case 'UMLStateMachineDiagram-isd_isl_req':
        return bool(this.#inheritedRequirement(id));
      case 'UMLStateShape-state_list': {
        if (models().length <= 1) return bool(true);
        const targets = new Set<string>();
        for (const state of models())
          for (const transition of this.#refs(state, 'outgoing')) {
            if (this.#refs(transition, 'trigger').length || this.#refs(transition, 'effect').length)
              return bool(false);
            const target = this.#refs(transition, 'target');
            if (
              target.length !== 1 ||
              !this.#kind(target[0]!, 'Pseudostate') ||
              this.#one(target[0]!, 'kind') !== 'junction' ||
              this.#refs(target[0]!, 'outgoing').length !== 1
            )
              return bool(false);
            targets.add(key(target[0]!));
          }
        return bool(targets.size === 1);
      }
    }
    throw new QueryUnavailable(
      'uml-di-predicate-unavailable',
      'No predicate binding implements this required rule.',
    );
  }
  inspect(): UmlDiagramRuleReport {
    if (this.#report) return this.#report;
    const checks: UmlDiRuleCheck[] = [],
      diagnostics: SemanticDiagnostic[] = [];
    for (const subject of this.host.elements()) {
      if (!subject.diagram) continue;
      for (const source of this.#rules()) {
        this.host.spend(subject.path);
        if (!this.host.isKind(subject.identity, { source: U, ref: source.owner! })) continue;
        const rule = { source: U, ref: source.ref },
          issues: SemanticDiagnostic[] = [];
        let value: NativeOclScalar | undefined,
          status: UmlDiRuleCheck['status'] = 'inconclusive',
          interpretation: UmlDiRuleCheck['interpretation'] = sourceLimitedUmlDiRules.includes(
            source.ref as (typeof sourceLimitedUmlDiRules)[number],
          )
            ? 'source-limited'
            : dependencyLimitedUmlDiRules.includes(source.ref as (typeof dependencyLimitedUmlDiRules)[number])
              ? 'dependency-limited'
              : prose.has(source.ref)
                ? 'published-prose'
                : 'machine-predicate';
        try {
          if (interpretation === 'source-limited')
            throw new QueryUnavailable(
              'uml-di-source-predicate-invalid',
              'The published source navigates an unavailable metamodel property;the definition has not been silently repaired.',
              [subject.identity],
            );
          if (interpretation === 'dependency-limited')
            throw new QueryUnavailable(
              'uml-di-stereotype-applications-unavailable',
              'Actual applied-Stereotype semantics/carriers are still required for this predicate.',
              [subject.identity],
            );
          value = this.#predicate(source.ref, subject.identity);
          status = value.kind === 'boolean' && value.value ? 'satisfied' : 'violated';
          if (status === 'violated')
            issues.push({
              severity: 'error',
              category: 'invalid-model',
              code: source.ref,
              path: subject.path,
              resourceUri: subject.identity.resource,
              elementId: subject.identity.ref,
              message:
                value.kind === 'invalid' ? value.reason : 'The native UMLDI constraint is not satisfied.',
              hint: 'Repair the exact native predicate facts;do not infer them from captions or geometry.',
            });
        } catch (e) {
          if (!(e instanceof QueryUnavailable)) throw e;
          issues.push({
            severity: 'error',
            category:
              e.code === 'uml-di-derived-assertion-conflict'
                ? 'invalid-model'
                : interpretation === 'dependency-limited'
                  ? 'unsupported-capability'
                  : 'inconclusive',
            code: e.code,
            path: subject.path,
            resourceUri: subject.identity.resource,
            elementId: subject.identity.ref,
            relatedElements: e.related,
            message: e.message,
            hint: 'Provide the actual native context/order or implement the required source/profile dependency;this is not a passing conformance result.',
          });
          if (e.code === 'uml-di-derived-assertion-conflict') status = 'violated';
        }
        diagnostics.push(...issues);
        checks.push({
          element: subject.identity,
          rule,
          source,
          status,
          ...(value ? { value } : {}),
          diagnostics: issues,
          interpretation,
        });
      }
    }
    const unverifiedRuleIds = [...limited],
      implementedRuleIds = this.#rules()
        .map((r) => r.ref)
        .filter((r) => !limited.has(r));
    return (this.#report = immutableData({
      format: 'inkstick.uml-diagram-rules',
      version: 1,
      status: checks.some((c) => c.status === 'violated')
        ? 'invalid'
        : checks.some((c) => c.status === 'inconclusive')
          ? 'inconclusive'
          : 'pass-facet',
      checks,
      diagnostics,
      implementedRuleIds,
      unverifiedRuleIds,
      fullUmlDiRuleConformance: false,
      fullOclConformance: false,
      fullModelValidation: false,
    }));
  }
}
