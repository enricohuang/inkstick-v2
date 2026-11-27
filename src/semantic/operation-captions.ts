import type { NativeMemberValues } from './member-values.js';
import { z } from 'zod';
import { immutableData } from './immutable.js';
import type { Member } from '../model.js';
import { getUmlMetamodelCatalog } from './catalog.js';
import { nativeDefault } from './defaults.js';
import { NativeMultiplicityIndex, type NativeMultiplicity } from './multiplicity.js';
import { NativeOperationIndex } from './operations.js';
import { orderedNativeSubset } from './ordered.js';
import {
  SemanticDataError,
  SemanticReferenceIndex,
  type SemanticDiagnostic,
  type UmlModelDocument,
  type UmlModelElement,
} from './resources.js';
import type { NativeReferenceRelations } from './relations.js';
import type { UmlModelIdentity } from './ownership.js';
import type { NativeProfileCaptions } from './profile-captions.js';

export interface NativeOperationPartBinding {
  readonly parameter: UmlModelIdentity;
  readonly type?: UmlModelIdentity;
  readonly name?: string;
  readonly direction: 'in' | 'out' | 'inout' | 'return';
  readonly multiplicity: NativeMultiplicity;
  /** UTF16 offsets in the literal row text, independent of wrapping/geometry. */
  readonly start: number;
  readonly end: number;
  readonly text: string;
}
export interface NativeOperationBinding {
  readonly presentationId: string;
  readonly occurrenceId: string;
  readonly memberKey: string;
  readonly operation: UmlModelIdentity;
  readonly text: string;
  readonly parameters: readonly NativeOperationPartBinding[];
  readonly result?: NativeOperationPartBinding;
}
export const nativeOperationViewOptionsSchema = z.strictObject({
  showOperations: z
    .boolean()
    .optional()
    .describe(
      'Opt-in directly owned UML 2.5.1 Class and selected Interface Operation rows.',
    )
    .meta({ default: false }),
  maxOperationSteps: z
    .number()
    .int()
    .min(1)
    .max(Number.MAX_SAFE_INTEGER)
    .optional()
    .describe('Shared selected Operation/Parameter/query/format work; default100000.')
    .meta({ default: 100000 }),
});
export function parseNativeOperationViewOptions(input: unknown): {
  readonly showOperations: boolean;
  readonly maxOperationSteps: number;
} {
  const hint = 'Use showOperations:boolean and maxOperationSteps as a positive safe integer (default100000).';
  if (!input || typeof input !== 'object' || Array.isArray(input))
    throw new SemanticDataError([
      {
        severity: 'error',
        category: 'malformed-transport',
        code: 'native-operation-view-options',
        path: '/options',
        message: 'Native Class view options must be an object.',
        hint,
      },
    ]);
  const { showOperations, maxOperationSteps } = input as Record<string, unknown>,
    parsed = nativeOperationViewOptionsSchema.safeParse({ showOperations, maxOperationSteps });
  if (!parsed.success)
    throw new SemanticDataError(
      parsed.error.issues.map((i) => ({
        severity: 'error',
        category: 'malformed-transport',
        code: 'native-operation-view-options',
        path: '/options/' + i.path.join('/'),
        message: i.message,
        hint,
      })),
    );
  return {
    showOperations: parsed.data.showOperations === true,
    maxOperationSteps: parsed.data.maxOperationSteps ?? 100000,
  };
}
const classViewCapabilities = immutableData({
  version: 1,
  classViewProjection: true,
  nativeVersions: ['2.5', '2.5.1'],
  operations: {
    supported: true,
    nativeVersions: ['2.5.1'],
    option: 'showOperations',
    default: false,
    selection: 'direct-owned-Operation-of-exact-Class-or-selected-Interface',
    order: 'explicit-ownedOperation',
    inheritedRows: false,
    inheritedRowsOption: 'showInheritedMembers',
    workLimit: {
      option: 'maxOperationSteps',
      default: 100000,
      positiveSafeInteger: true,
      sharedAcrossSelectedWork: true,
      includesFormatting: true,
    },
    unsupported: [
      'template/bound Operation notation',
      'redefinition notation',
      'Parameter default/stream/exception/effect notation',
    ],
    abstractPolicy: 'Inkstick italic-member presentation',
    execution: false,
  },
  memberBindings: true,
  parameterAndReturnBindings: true,
  agentCoordinates: false,
  associations: {
    supported: true,
    nativeVersions: ['2.5.1'],
    option: 'showAssociations',
    default: false,
    selection: 'explicit ordinary binary Association occurrences',
    endpointTypes: ['exact Class', 'selected exact Interface', 'selected exact DataType',
      'selected exact Enumeration', 'selected exact PrimitiveType'],
    endpointOptions: {
      Interface: 'showInterfaces',
      DataType: 'showStructuralTypes',
      Enumeration: 'showStructuralTypes',
      PrimitiveType: 'showStructuralTypes',
    },
    order: 'explicit memberEnd;presentation orientation only',
    selectors: {
      field: 'associationEnds',
      count: 2,
      identity: 'resource-qualified memberEnd',
      target: 'same-view selected classifier occurrence of exact Type',
      implicit: 'unique visible occurrence of each Type;ambiguity refused',
      selfAndRepeatedOccurrences: true,
    },
    navigationPolicy: 'all arrows and crosses;classifier ownership or navigableOwnedEnd',
    aggregationPolicy: 'diamond opposite the carrying Property;compound navigation retained',
    ownershipDots: false,
    ownershipDotsOption: 'showOwnershipDots',
    representedAttributePolicy: 'represented classifier-owned Property rows follow their Association ends',
    workLimit: {
      option: 'maxAssociationSteps',
      default: 100000,
      positiveSafeInteger: true,
      sharedAcrossSelectedWork: true,
      includesFormatting: true,
    },
    unsupported: ['AssociationClass without showAssociationClasses', 'qualifiers without showAssociationQualifiers', 'Association specialization',
      'derived/subset/redefined ends without showAssociationEndModifiers', 'template-dependent endpoints'],
    modelXmiPreservesViewSelectors: false,
    workspaceJsonPreservesViewSelectors: true,
    execution: false,
    schema: 'schema/association-view-options-v1.json',
    selectorSchema: 'schema/association-end-selectors-v1.json',
    reference: 'docs/semantic-resources.md',
  },
  endOwnershipDots: {
    supported: true,
    nativeVersions: ['2.5.1'],
    requires: ['showAssociations', 'showOwnershipDots'],
    default: false,
    scope: 'consistent binary end Classifier ownership',
    nativeRoleBindings: true,
    independentOf: ['navigation', 'aggregation', 'role labels', 'layout', 'theme'],
    dotAt: 'typed Classifier border',
    qualifiers: 'inner box face;navigation remains at outer face',
    diameter: 6,
    workLimit: 'shared maxAssociationSteps',
    reference: 'docs/semantic-resources.md',
  },
  associationEndModifiers: {
    supported: true,
    nativeVersions: ['2.5.1'],
    requires: ['showAssociations', 'showAssociationEndModifiers'],
    default: false,
    scope: 'binary derived/subset/redefined/derivedUnion end captions',
    nativeQualifiedTargets: true,
    selectedRedefinitionChecks: true,
    sourcePredicatesUnchanged: true,
    globalAdmissionChanged: false,
    workLimit: 'shared maxAssociationSteps including native redefinition work',
    reference: 'docs/semantic-resources.md',
  },
  associationQualifiers: {
    supported: true,
    nativeVersions: ['2.5.1'],
    requires: ['showAssociations', 'showAssociationQualifiers'],
    default: false,
    scope: 'named ordered exact Property qualifiers on binary Association and AssociationClass ends',
    optionalNativeType: true,
    literalBounds: true,
    placement: 'owning memberEnd at its exact typed endpoint',
    stableQualifiedRowIdentity: true,
    initialExpressions: false,
    nary: false,
    workLimit: 'shared maxAssociationSteps',
    reference: 'docs/semantic-resources.md',
  },
  associationClasses: {
    supported: true,
    nativeVersions: ['2.5.1'],
    requires: ['showAssociations', 'showAssociationClasses'],
    default: false,
    metaclass: 'exact AssociationClass',
    arity: 2,
    topology: 'classifier box plus binary edge and undirected attachment',
    singleNativeIdentity: true,
    canonicalCopiesPublished: false,
    members: 'existing supported Class attributes/Operations/profile captions',
    selectors: 'unchanged binary associationEnds',
    selectedRules: ['AssociationClass-cannot_be_defined', 'AssociationClass-disjoint_attributes_ends'],
    globalAdmissionChanged: false,
    workLimit: 'shared maxAssociationSteps',
    reference: 'docs/semantic-resources.md',
  },
  naryAssociations: {
    supported: true,
    nativeVersions: ['2.5.1'],
    option: 'showNaryAssociations',
    requires: 'showAssociations',
    default: false,
    selection: 'explicit ordinary Association with at least three memberEnds',
    topology: 'one rendered diamond and one leg per native end Property',
    selector: 'associationEndBindings',
    selectorSchema: 'schema/nary-association-end-bindings-v1.json',
    reference: 'docs/semantic-resources.md',
  },
  members: {
    supported: true,
    nativeVersions: ['2.5.1'],
    options: ['showInheritedMembers', 'showMemberModifiers'],
    operationsRequire: 'showOperations',
    origin: 'qualified declaring and view classifier identities',
    workLimit: { option: 'maxMemberSteps', default: 100000, sharedAcrossSelectedWork: true },
    schema: 'schema/member-view-options-v1.json',
    reference: 'docs/semantic-resources.md',
  },
  memberValues: {
    supported: true,
    nativeVersions: ['2.5.1'],
    option: 'showMemberValues',
    default: false,
    literalKinds: ['Boolean', 'Integer', 'UnlimitedNatural', 'Real', 'String', 'Null'],
    parameters: ['defaultValue', 'isStream', 'isException', 'effect'],
    propertyDefaults: true,
    qualifiedDefaultBindings: true,
    omittedScalarPreserved: true,
    knownPrimitiveTypeChecks: true,
    explicitValueTypeConformance: true,
    storedDefaultCardinalityChecks: true,
    literalDenotationMetadata: true,
    fullDefaultInitializationSemantics: false,
    opaqueExecution: false,
    customDefault: 'explicit native value Type conformance;missing context inconclusive',
    crossNumericDefault: 'inconclusive',
    fullValueSemantics: false,
    workLimit: { option: 'maxValueSteps', default: 100000, positiveSafeInteger: true, sharedAcrossSelectedWork: true },
    schema: 'schema/member-value-options-v1.json',
    reference: 'docs/semantic-resources.md',
  },
  templateViews: {
    supported: true,
    nativeVersions: ['2.5.1'],
    option: 'showTemplates',
    default: false,
    classifiers: ['Class', 'DataType', 'Interface'],
    formals: ['ClassifierTemplateParameter', 'TemplateParameter'],
    literalValueFormals: true,
    literalValueFormalKinds: ['LiteralBoolean', 'LiteralInteger', 'LiteralUnlimitedNatural', 'LiteralReal', 'LiteralString', 'LiteralNull'],
    literalValueFormalsRequireExplicitType: true,
    effectiveMemberTypes: 'existing native classifierComposition descriptors',
    canonicalCopiesPublished: false,
    workLimit: { option: 'maxTemplateViewSteps', default: 100000, positiveSafeInteger: true, sharedAcrossSelectedWork: true, coreQueryLimitsSeparate: true },
    schema: 'schema/template-view-options-v1.json',
    reference: 'docs/semantic-resources.md',
  },
  structuralTypes: {
    supported: true,
    nativeVersions: ['2.5.1'],
    option: 'showStructuralTypes',
    default: false,
    metaclasses: ['Enumeration', 'DataType', 'PrimitiveType'],
    keywordsAreProfileApplications: false,
    enumOrder: 'native ownedLiteral',
    directMembers: true,
    inheritedMembers: 'showInheritedMembers',
    templateHeaders: false,
    templateHeadersOption: 'showTemplates',
    workLimit: {
      option: 'maxStructuralSteps',
      default: 100000,
      positiveSafeInteger: true,
      sharedAcrossSelectedWork: true,
    },
    schema: 'schema/structural-type-options-v1.json',
    reference: 'docs/semantic-resources.md',
    fullUmlConformance: false,
  },
  interfaces: {
    supported: true,
    nativeVersions: ['2.5.1'],
    option: 'showInterfaces',
    default: false,
    selection: 'explicit exact Interface and InterfaceRealization occurrences',
    display: 'rectangle',
    keyword: '«interface»',
    keywordIsProfileApplication: false,
    abstractPolicy: 'native isAbstract',
    attributes: {
      option: 'showAttributes',
      default: true,
      cliHide: '--hide-attributes',
      selection: 'direct-owned Property',
    },
    operations: {
      requires: ['showInterfaces', 'showOperations'],
      sharedClassAndInterfaceBudget: true,
      inheritedRows: 'showInheritedMembers',
    },
    sourceFacet: {
      rule: 'Interface-visibility',
      scope: 'native feature',
      visibility: 'explicit public',
      missingVisibilityDefault: false,
      hiddenCompartmentsChecked: true,
      unknownClosure: 'inconclusive',
      globalRepositoryAdmissionChanged: false,
      fullInterfaceValidation: false,
    },
    realizations: {
      implementer: 'exact Class',
      contract: 'exact Interface',
      owner: 'implementingClassifier',
      completeDependencyEndpointsRequired: true,
      extraEndpoints: 'unsupported projection',
      stroke: 'dashed',
      targetMarker: 'hollow triangle at contract',
      roleAwareBindings: true,
    },
    generalizations: {
      endpoints: 'exact Interface',
      stroke: 'solid',
      targetMarker: 'hollow triangle at general',
      inheritedRows: false,
    },
    directedEndpoints: 'unique visible same-view occurrences;ambiguity refused',
    directedSelectorField: false,
    workLimit: {
      option: 'maxInterfaceSteps',
      default: 100000,
      positiveSafeInteger: true,
      sharedAcrossSelectedWork: true,
      includesFormatting: true,
    },
    unsupported: [
      'lollipop/socket/required interfaces',
      'Usage/generic Realization interpretation',
      'ports',
      'template and bound classifier headers without showTemplates',
      'redefined classifier template signatures',
      'Interface containers',
      'new Interface stereotype extensions',
      'execution/full contract matching',
    ],
    execution: false,
    fullInterfaceValidation: false,
    schema: 'schema/interface-view-options-v1.json',
    reference: 'docs/semantic-resources.md',
  },
  schema: 'schema/operation-view-options-v1.json',
  reference: 'docs/semantic-resources.md',
  fullModelValidation: false,
  umlDiagramInterchange: false,
  fullUmlConformance: false,
} as const);
/** Discover the native Class view and its optional signature rows. */
export function getNativeClassViewCapabilities() {
  return classViewCapabilities;
}

/** Keep typed Parameter bindings and literal signature text in the same pass. */
export class NativeOperationCaptions {
  readonly bindings: NativeOperationBinding[] = [];
  #index: NativeOperationIndex;
  #references: SemanticReferenceIndex;
  #bounds: NativeMultiplicityIndex;
  #catalog = getUmlMetamodelCatalog('2.5.1');
  #paths = new Map<string, string>();
  #steps = 0;
  constructor(
    readonly document: UmlModelDocument,
    readonly relations: NativeReferenceRelations,
    readonly maxSteps: number,
    readonly profiles?: NativeProfileCaptions,
    readonly memberValues?: NativeMemberValues,
  ) {
    this.#references = new SemanticReferenceIndex(document);
    this.#bounds = new NativeMultiplicityIndex(document);
    this.#index = new NativeOperationIndex(relations, { maxSteps, consumeWork: () => this.#spend() });
    for (const [ri, r] of document.resources.entries())
      for (const [ei, e] of r.elements.entries())
        this.#paths.set(JSON.stringify([r.uri, e.id]), `/model/resources/${ri}/elements/${ei}`);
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
        path:
          (this.#paths.get(JSON.stringify([identity.resource, identity.ref])) ?? '/model') +
          (field ? '/properties/' + field : ''),
        resourceUri: identity.resource,
        elementId: identity.ref,
        hint:
          category === 'inconclusive'
            ? 'Supply explicit native order/literal bounds,shorter signatures or a larger maxOperationSteps budget; no partial projection was returned.'
            : 'Use directly owned non-template Operation signatures; excluded notation and bodies remain in the native model.',
      },
    ]);
  }
  #spend(amount = 1): void {
    this.#steps += amount;
    if (this.#steps > this.maxSteps)
      throw new SemanticDataError([
        {
          severity: 'error',
          category: 'inconclusive',
          code: 'native-operation-view-budget',
          path: '/options/maxOperationSteps',
          message: `Operation projection exhausted its shared ${this.maxSteps}-step budget.`,
          hint: 'Increase maxOperationSteps or select fewer/shorter Operation signatures; no partial bundle is returned.',
        },
      ]);
  }
  #node(identity: UmlModelIdentity): UmlModelElement {
    const r = this.#references.resolve(identity);
    if (!r.ok) throw new SemanticDataError([r.diagnostic]);
    return r.element;
  }
  #scalar(element: UmlModelElement, name: string) {
    return element.properties[name] === undefined
      ? nativeDefault(this.#catalog.property(element.metaclass, name), this.#catalog)
      : element.properties[name]?.[0];
  }
  rows(
    owner: UmlModelIdentity,
    presentationId: string,
    occurrenceId: string,
    selection?: {
      readonly members: readonly UmlModelIdentity[];
      readonly allowRedefinition?: boolean;
      readonly notation?: (member: UmlModelIdentity, memberKey: string) => { prefix: string; suffix: string };
      readonly type?: (rowIndex: number, parameter: UmlModelIdentity) => UmlModelIdentity | undefined;
      readonly valueType?: (rowIndex: number, literal: UmlModelIdentity) => UmlModelIdentity | undefined;
    },
  ): Member[] {
    this.#spend();
    const element = this.#node(owner),
      members = this.relations.referenceSet(owner, 'ownedOperation');
    const ordered = orderedNativeSubset({
      members,
      stored: element.properties.ownedOperation,
      spend: () => this.#spend(),
      resolve: (atom) => {
        const r = this.#references.resolve(atom as UmlModelIdentity, owner.resource);
        if (!r.ok) throw new SemanticDataError([r.diagnostic]);
        return r.target;
      },
      missingOrder: () => {
        try {
          this.#fail(
            owner,
            'ownedOperation',
            'native-operation-order-inconclusive',
            'Multiple owned Operations have no explicit sequence.',
            'inconclusive',
          );
        } catch (e) {
          return e as SemanticDataError;
        }
      },
    });
    const rows: Member[] = [];
    for (const [rowIndex, identity] of (selection?.members ?? ordered).entries()) {
      this.#spend();
      const operation = this.#node(identity);
      for (const field of [
        'ownedTemplateSignature',
        'templateBinding',
        ...(selection?.allowRedefinition ? [] : ['redefinedOperation']),
      ])
        if (this.relations.referenceSet(identity, field).length)
          this.#fail(
            identity,
            field,
            'native-operation-notation-unsupported',
            `Operation ${field} notation is outside this view subset.`,
          );
      const memberKey = 'operations.' + rows.length;
      const notation = selection?.notation?.(identity, memberKey);
      const signature = this.#index.signature(identity),
        parts: NativeOperationPartBinding[] = [],
        returns: NativeOperationPartBinding[] = [];
      let text = '';
      const append = (value: string) => {
        this.#spend(value.length);
        if (text.length + value.length > 8000)
          this.#fail(
            identity,
            'name',
            'native-operation-character-limit',
            'An Operation signature exceeds the existing8000character row limit.',
            'inconclusive',
          );
        text += value;
      };
      for (const caption of this.profiles?.captions(identity, presentationId, occurrenceId, memberKey) ?? []) {
        append(caption.label.replaceAll('\n', ' ') + ' ');
      }
      if (notation?.prefix) append(notation.prefix);
      const visibility = this.#scalar(operation, 'visibility'),
        symbols: Record<string, string> = { public: '+', private: '−', protected: '#', package: '~' };
      append(typeof visibility === 'string' ? symbols[visibility] + ' ' : '');
      append(String(operation.properties.name?.[0] ?? ''));
      append('(');
      const part = (parameter: UmlModelIdentity, isReturn: boolean): NativeOperationPartBinding => {
        this.#spend();
        const p = this.#node(parameter);
        for (const field of this.memberValues ? [] : ['defaultValue', 'isStream', 'isException', 'effect'])
          if (
            field === 'defaultValue'
              ? (p.properties[field]?.length ?? 0) > 0
              : field === 'effect'
                ? (p.properties[field]?.length ?? 0) > 0
                : this.#scalar(p, field) === true
          )
            this.#fail(
              parameter,
              field,
              'native-parameter-notation-unsupported',
              `Parameter ${field} notation is outside this view subset.`,
            );
        const direction = this.#scalar(p, 'direction') as NativeOperationPartBinding['direction'];
        const type = selection?.type ? selection.type(rowIndex, parameter) : this.relations.referenceSet(parameter, 'type')[0];
        const name = p.properties.name?.[0] as string | undefined,
          value = this.#bounds.multiplicity(parameter),
          start = text.length;
        // The Parameter span includes its own prefix, keeping it selectable
        // independently of the Operation caption and the rendered line breaks.
        const captionKey = memberKey + '.parameter:' + JSON.stringify([parameter.resource, parameter.ref]);
        for (const caption of this.profiles?.captions(parameter, presentationId, occurrenceId, captionKey) ?? []) {
          append(caption.label.replaceAll('\n', ' ') + ' ');
        }
        if (!isReturn) {
          append(direction);
          if (name !== undefined) append(' ' + name);
        }
        if (type) {
          if (!isReturn) append(': ');
          append(String(this.#node(type).properties.name?.[0] ?? type.ref));
        }
        if (!isReturn || type) append(' ');
        append('[' + (value.lower === value.upper ? value.lower : value.lower + '..' + value.upper) + ']');
        const valueCaption = this.memberValues?.caption(
          parameter,
          type,
          { presentationId, occurrenceId, memberKey, viewClassifier: owner, operation: identity, direction },
          selection?.valueType ? literal => selection.valueType!(rowIndex, literal) : undefined,
        );
        if (valueCaption?.defaultText) append(valueCaption.defaultText);
        const flags = [
          ...(value.isOrdered ? ['ordered'] : []),
          ...(!value.isUnique ? ['nonunique'] : []),
          ...(valueCaption?.modifiers ?? []),
        ];
        if (flags.length) append(' {' + flags.join(', ') + '}');
        return {
          parameter,
          ...(type ? { type } : {}),
          ...(name === undefined ? {} : { name }),
          direction,
          multiplicity: value,
          start,
          end: text.length,
          text: text.slice(start),
        };
      };
      // UML 2.5.1 §§9.6.3.1 and 9.6.4 put return Parameters after the
      // parentheses. The input list retains the native non-return order.
      for (const parameter of signature.parameters) {
        const p = this.#node(parameter);
        if (this.#scalar(p, 'direction') === 'return') continue;
        if (parts.length) append(', ');
        parts.push(part(parameter, false));
      }
      append(')');
      for (const parameter of signature.returnParameters) {
        append(': ');
        returns.push(part(parameter, true));
      }
      if (this.#scalar(operation, 'isQuery') === true) append(' {query}');
      if (notation?.suffix) append(notation.suffix);
      this.bindings.push({
        presentationId,
        occurrenceId,
        memberKey,
        operation: identity,
        text,
        parameters: parts,
        ...(returns[0] ? { result: returns[0] } : {}),
      });
      rows.push({
        name: operation.id,
        display: text,
        literalPrefix: true,
        displayKind: 'method',
        static: this.#scalar(operation, 'isStatic') === true,
        abstract: this.#scalar(operation, 'isAbstract') === true,
      });
    }
    return rows;
  }
}
