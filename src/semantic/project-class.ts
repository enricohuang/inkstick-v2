import { NativeInterfaceViews, parseNativeInterfaceViewOptions, type NativeInterfaceBinding, type NativeInterfaceRealizationBinding } from './interface-views.js';
import { NativeOperationCaptions, parseNativeOperationViewOptions, type NativeOperationBinding } from './operation-captions.js';
import { NativeProfileCaptions, type NativeProfileCaptionBinding, type NativeProfileDisplay } from './profile-captions.js';
import { NativeStructuralTypes, parseNativeStructuralTypeOptions, type NativeStructuralTypeBinding } from './structural-types.js';
import {
  NativeAssociationCaptions, parseNativeAssociationViewOptions,
  type NativeAssociationBinding, type NativeNaryAssociationBinding, type NativeAssociationClassBinding,
} from './association-captions.js';
import { NativeMemberViews, parseNativeMemberViewOptions, type NativeMemberViewBinding } from './member-views.js';
import {
  NativeTemplateViews, parseNativeTemplateViewOptions,
  type NativeTemplateViewBinding, type NativeTemplateMemberViewBinding,
} from './template-views.js';
import { NativeMemberValues, parseNativeMemberValueOptions, type NativeMemberValueBinding } from './member-values.js';
import { GraphSchema, type GraphDiagram, type DiagramNode, type Member } from '../model.js';
import { getUmlMetamodelCatalog } from './catalog.js';
import { immutableData } from './immutable.js';
import { NativeMultiplicityIndex } from './multiplicity.js';
import { SemanticDataError, SemanticReferenceIndex, type SemanticDiagnostic, type UmlModelElement } from './resources.js';
import { SemanticWorkspaceBindings, type UmlModelWorkspace, type UmlBindingProjection } from './workspace.js';
import type { UmlModelIdentity } from './ownership.js';

export interface NativeClassViewOptions {
  readonly direction?: GraphDiagram['direction'];
  readonly theme?: GraphDiagram['theme'];
  readonly seed?: number;
  readonly showAttributes?: boolean;
  readonly showMemberValues?: boolean;
  readonly maxValueSteps?: number;
  readonly showTemplates?: boolean;
  readonly maxTemplateViewSteps?: number;
  readonly showInheritedMembers?: boolean;
  readonly showMemberModifiers?: boolean;
  readonly maxMemberSteps?: number;
  readonly showOperations?: boolean;
  readonly maxOperationSteps?: number;
  readonly showInterfaces?: boolean;
  readonly maxInterfaceSteps?: number;
  readonly showStructuralTypes?: boolean;
  readonly maxStructuralSteps?: number;
  readonly showAssociations?: boolean;
  readonly showNaryAssociations?: boolean;
  readonly showAssociationClasses?: boolean;
  readonly showAssociationQualifiers?: boolean;
  readonly showAssociationEndModifiers?: boolean;
  readonly showOwnershipDots?: boolean;
  readonly maxAssociationSteps?: number;
  readonly profileDisplay?: NativeProfileDisplay;
  readonly nodeStyles?: Readonly<Record<string, NonNullable<DiagramNode['style']>>>;
  readonly maxReferenceFacts?: number;
}
export interface NativePresentationBinding {
  readonly presentationId: string;
  readonly occurrenceId: string;
  readonly element: UmlModelIdentity;
}
export interface NativeMemberBinding {
  readonly presentationId: string;
  readonly memberKey: string;
  readonly element: UmlModelIdentity;
}
export interface NativeRelationshipBinding extends NativePresentationBinding {
  readonly sources: readonly UmlModelIdentity[];
  readonly targets: readonly UmlModelIdentity[];
  readonly sourceOccurrenceId: string;
  readonly targetOccurrenceId: string;
}
export interface NativeClassViewProjection {
  readonly workspace: UmlModelWorkspace;
  readonly viewId: string;
  readonly diagram: GraphDiagram;
  readonly nodes: readonly NativePresentationBinding[];
  readonly members: readonly NativeMemberBinding[];
  readonly memberDetails?: readonly NativeMemberViewBinding[];
  readonly templates?: readonly NativeTemplateViewBinding[];
  readonly templateMembers?: readonly NativeTemplateMemberViewBinding[];
  readonly memberValues?: readonly NativeMemberValueBinding[];
  readonly relationships: readonly NativeRelationshipBinding[];
  readonly operations?: readonly NativeOperationBinding[];
  readonly interfaces?: readonly NativeInterfaceBinding[];
  readonly interfaceRealizations?: readonly NativeInterfaceRealizationBinding[];
  readonly profileApplications?: readonly NativeProfileCaptionBinding[];
  readonly structuralTypes?: readonly NativeStructuralTypeBinding[];
  readonly associations?: readonly NativeAssociationBinding[];
  readonly naryAssociations?: readonly NativeNaryAssociationBinding[];
  readonly associationClasses?: readonly NativeAssociationClassBinding[];
  readonly capabilities: {
    readonly classViewProjection: true;
    readonly operationProjection: boolean;
    readonly fullModelValidation: false;
    readonly umlDiagramInterchange: false;
  };
}
const identityKey = (identity: UmlModelIdentity) => JSON.stringify([identity.resource, identity.ref]);
// Encode UTF16 code units injectively,including JSON's possible lone surrogates.
// Rendering IDs have a stricter alphabet than semantic/occurrence identities.
const presentationId = (id: string) =>
  'occ_' +
  Array.from({ length: id.length }, (_, i) => id.charCodeAt(i).toString(16).padStart(4, '0')).join('');
const visibilitySymbols: Record<string, string> = {
  public: '+',
  private: '−',
  protected: '#',
  package: '~',
};

export function projectNativeClassView(
  workspace: UmlModelWorkspace,
  viewId: string,
  options: NativeClassViewOptions = {},
): NativeClassViewProjection {
  const valueOptions = parseNativeMemberValueOptions(options);
  if (valueOptions.showMemberValues && workspace?.model?.umlVersion !== undefined && workspace.model.umlVersion !== '2.5.1')
    throw new SemanticDataError([{
      severity: 'error', category: 'unsupported-capability', code: 'native-member-value-version',
      path: '/model/umlVersion', message: 'Member-value notation requires native UML 2.5.1.',
      hint: 'Use a native UML 2.5.1 workspace or omit showMemberValues.',
    }]);
  const templateOptions = parseNativeTemplateViewOptions(options);
  if (templateOptions.showTemplates && workspace?.model?.umlVersion !== undefined && workspace.model.umlVersion !== '2.5.1')
    throw new SemanticDataError([{
      severity: 'error', category: 'unsupported-capability', code: 'native-template-view-version',
      path: '/model/umlVersion', message: 'Template view notation requires native UML 2.5.1.',
      hint: 'Use a native UML 2.5.1 workspace or omit showTemplates.',
    }]);
  const memberOptions = parseNativeMemberViewOptions(options);
  const selectedMemberViews = memberOptions.showInheritedMembers || memberOptions.showMemberModifiers;
  if (selectedMemberViews && workspace?.model?.umlVersion !== undefined && workspace.model.umlVersion !== '2.5.1')
    throw new SemanticDataError([{
      severity: 'error', category: 'unsupported-capability', code: 'native-member-view-version',
      path: '/model/umlVersion', message: 'Inherited and modifier member views require native UML 2.5.1.',
      hint: 'Use a native UML 2.5.1 workspace or keep the original member view options.',
    }]);
  const operationOptions = parseNativeOperationViewOptions(options);
  if (
    operationOptions.showOperations &&
    workspace?.model?.umlVersion !== undefined &&
    workspace.model.umlVersion !== '2.5.1'
  )
    throw new SemanticDataError([
      {
        severity: 'error',
        category: 'unsupported-capability',
        code: 'native-operation-view-version',
        path: '/model/umlVersion',
        message: 'Operation rows support native UML2.5.1 only.',
        hint: 'Keep other native releases unchanged; disable showOperations or supply a native251workspace.',
      },
    ]);
  const interfaceOptions = parseNativeInterfaceViewOptions(options);
  if (
    interfaceOptions.showInterfaces &&
    workspace?.model?.umlVersion !== undefined &&
    workspace.model.umlVersion !== '2.5.1'
  )
    throw new SemanticDataError([
      {
        severity: 'error',
        category: 'unsupported-capability',
        code: 'native-interface-view-version',
        path: '/model/umlVersion',
        message: 'Interface views support native UML2.5.1 only.',
        hint: 'Disable showInterfaces or supply a native251workspace;other native releases retain prior behavior.',
      },
    ]);
  const structuralOptions = parseNativeStructuralTypeOptions(options);
  if (
    structuralOptions.showStructuralTypes &&
    workspace?.model?.umlVersion !== undefined &&
    workspace.model.umlVersion !== '2.5.1'
  )
    throw new SemanticDataError([
      {
        severity: 'error',
        category: 'unsupported-capability',
        code: 'native-structural-type-version',
        path: '/model/umlVersion',
        message: 'Structural DataType views support native UML 2.5.1.',
        hint: 'Use a native UML 2.5.1 workspace or omit showStructuralTypes.',
      },
    ]);
  const associationOptions = parseNativeAssociationViewOptions(options);
  if (
    associationOptions.showAssociations &&
    workspace?.model?.umlVersion !== undefined &&
    workspace.model.umlVersion !== '2.5.1'
  )
    throw new SemanticDataError([
      {
        severity: 'error',
        category: 'unsupported-capability',
        code: 'native-association-view-version',
        path: '/model/umlVersion',
        message: 'Association edges support native UML 2.5.1.',
        hint: 'Use a native UML 2.5.1 workspace or omit showAssociations.',
      },
    ]);
  const bound = new SemanticWorkspaceBindings(workspace, {
      maxReferenceFacts: options.maxReferenceFacts,
    }),
    view = bound.view(viewId);
  const viewIndex = bound.document.views.findIndex((v) => v.id === viewId),
    path = `/views/${viewIndex}`;
  const fail = (
    code: string,
    message: string,
    suffix: string = '',
    category: SemanticDiagnostic['category'] = 'unsupported-capability',
  ): never => {
    throw new SemanticDataError([
      {
        severity: 'error',
        category,
        code,
        message,
        path: path + suffix,
        hint:
          category === 'inconclusive'
            ? 'Supply the native ordered reference array;record storage order is not a semantic order.'
            : 'Use an implemented Class-view projection or provide unambiguous visible bindings;the native workspace is preserved.',
      },
    ]);
  };
  if (view.kind !== undefined && view.kind !== 'class')
    fail('native-view-kind-unavailable', `Class projection cannot render view kind '${view.kind}'.`, '/kind');
  const catalog = getUmlMetamodelCatalog(bound.document.model.umlVersion),
    references = new SemanticReferenceIndex(bound.document.model),
    multiplicities = new NativeMultiplicityIndex(bound.document.model);
  const profileCaptions = new NativeProfileCaptions(bound.document.model, options.profileDisplay, {
    maxReferenceFacts: options.maxReferenceFacts,
  });
  const memberViews = selectedMemberViews ? new NativeMemberViews(bound, memberOptions) : undefined;
  const memberValues = valueOptions.showMemberValues ? new NativeMemberValues(bound, valueOptions.maxValueSteps) : undefined;
  const operationCaptions = operationOptions.showOperations
    ? new NativeOperationCaptions(
      bound.document.model, bound.relations(), operationOptions.maxOperationSteps, profileCaptions, memberValues,
    )
    : undefined;
  const interfaceViews = interfaceOptions.showInterfaces
    ? new NativeInterfaceViews(bound, interfaceOptions.maxInterfaceSteps)
    : undefined;
  const templateViews = templateOptions.showTemplates
    ? new NativeTemplateViews(bound, templateOptions.maxTemplateViewSteps, id => interfaceViews?.source(id))
    : undefined;
  const structuralTypes = structuralOptions.showStructuralTypes
    ? new NativeStructuralTypes(bound, structuralOptions.maxStructuralSteps)
    : undefined;
  const associationCaptions = associationOptions.showAssociations
    ? new NativeAssociationCaptions(bound, viewId, associationOptions.maxAssociationSteps, profileCaptions, {
      showInterfaces: interfaceOptions.showInterfaces,
      showNaryAssociations: associationOptions.showNaryAssociations,
      showAssociationClasses: associationOptions.showAssociationClasses,
      showAssociationQualifiers: associationOptions.showAssociationQualifiers,
      showAssociationEndModifiers: associationOptions.showAssociationEndModifiers,
      showOwnershipDots: associationOptions.showOwnershipDots,
      showStructuralTypes: structuralOptions.showStructuralTypes,
    })
    : undefined;
  const projectedBindings = bound.projectBindings(viewId);
  const visible = projectedBindings.filter(occurrence => !occurrence.effectiveHidden);
  const interfaceEdges = new Map<string, ReturnType<NativeInterfaceViews['realization']>>();
  if (interfaceViews) {
    for (const occurrence of projectedBindings) {
      if (occurrence.metaclass === 'Interface') interfaceViews.select(occurrence);
    }
    for (const occurrence of visible) {
      if (occurrence.metaclass === 'InterfaceRealization') {
        interfaceEdges.set(occurrence.id, interfaceViews.realization(occurrence, visible, presentationId));
      }
    }
  }
  const nodeOccurrences: UmlBindingProjection[] = [];
  const edgeOccurrences: UmlBindingProjection[] = [];
  const resolve = (identity: UmlModelIdentity): UmlModelElement => {
    const result = references.resolve(identity);
    if (!result.ok) throw new SemanticDataError([result.diagnostic]);
    return result.element;
  };
  const flag = (element: UmlModelElement, name: string): boolean => {
    const value = element.properties[name]?.[0];
    if (typeof value === 'boolean') return value;
    const declared = catalog.property(element.metaclass, name).declaredDefault;
    if (declared?.kind !== 'LiteralBoolean')
      return fail(
        'native-flag-default-unavailable',
        `Default for '${element.metaclass}.${name}' is not implemented.`,
      );
    return declared.value === 'true';
  };

  for (const occurrence of visible) {
    const kind = occurrence.metaclass;
    if (associationCaptions && associationOptions.showAssociationClasses && kind === 'AssociationClass') {
      nodeOccurrences.push(occurrence);
      edgeOccurrences.push(occurrence);
    } else if (['Class', 'Package', 'Model'].includes(kind) || (interfaceViews && kind === 'Interface') || structuralTypes?.supports(kind)) {
      nodeOccurrences.push(occurrence);
    } else if (['Generalization', 'Dependency'].includes(kind) || (interfaceViews && kind === 'InterfaceRealization') ||
      (associationCaptions && catalog.isSubtypeOf(kind, 'Association'))) {
      edgeOccurrences.push(occurrence);
    }
    else fail(
      'native-class-metaclass-unavailable',
      `Class-view glyph projection for native '${occurrence.metaclass}' is not implemented.`,
      '/occurrences',
    );
  }
  const nodeIds = new Set(nodeOccurrences.map(occurrence => occurrence.id));
  const nodeBindings: NativePresentationBinding[] = [];
  const memberBindings: NativeMemberBinding[] = [];
  const relationshipBindings: NativeRelationshipBinding[] = [];
  const associationPresentations = new Map<string, ReturnType<NativeAssociationCaptions['project']>>();
  // An end represented on the edge can also be a classifier's Property.
  // Build the selected edge captions first to suppress that duplicate row.
  if (associationCaptions) {
    for (const occurrence of edgeOccurrences) {
      if (catalog.isSubtypeOf(occurrence.metaclass, 'Association')) {
        associationPresentations.set(occurrence.id,
          associationCaptions.project(occurrence, nodeOccurrences, presentationId(occurrence.id), presentationId));
      }
    }
  }
  const nodes: unknown[] = nodeOccurrences.map(occurrence => {
    if (interfaceViews && occurrence.parent !== undefined) {
      const parent = nodeOccurrences.find((n) => n.id === occurrence.parent);
      if (parent?.metaclass === 'Interface')
        interfaceViews.fail(
          parent.element,
          'nestedClassifier',
          'native-interface-container-unsupported',
          'Interface classifier containers are outside the rectangular Interface view subset;keep nested classifier data passive or select a separate top-level occurrence.',
          'unsupported-capability',
          [occurrence.element],
        );
    }
    const element = resolve(occurrence.element);
    const id = presentationId(occurrence.id);
    const associationClass = element.metaclass === 'AssociationClass';
    const classNode = element.metaclass === 'Class' || associationClass;
    const interfaceNode = element.metaclass === 'Interface';
    const templateHeader = templateViews?.header(occurrence.element, id, occurrence.id);
    const structural = structuralTypes?.supports(element.metaclass)
      ? structuralTypes.bind(occurrence, id, templateOptions.showTemplates)
      : undefined;
    const memberNode = classNode || interfaceNode || structural !== undefined;
    if (memberNode) memberValues?.occurrence();
    for (const literal of structural?.literals ?? []) {
      memberBindings.push({ presentationId: id, memberKey: literal.memberKey, element: literal.element });
    }
    if (interfaceNode) interfaceViews!.bind(occurrence, id, templateOptions.showTemplates);
    if (classNode && flag(element, 'isActive'))
      fail(
        'native-active-class-notation-unavailable',
        'Active Class glyph projection is not implemented.',
        '/occurrences',
      );
    if (occurrence.parent !== undefined && !nodeIds.has(occurrence.parent))
      fail(
        'native-view-parent-glyph-unavailable',
        `Parent occurrence '${occurrence.parent}' has no visible node glyph.`,
        '/occurrences',
      );
    const attributes: Member[] = [];
    if (memberNode && options.showAttributes !== false) {
      const members = bound.relations().referenceSet(occurrence.element, 'ownedAttribute');
      const stored = element.properties.ownedAttribute;
      // UML Features can carry order. An inverse-only reference set cannot
      // recover an ordering between several ownedAttribute values.
      if (!memberViews && members.length > 1 && stored === undefined)
        fail(
          'native-member-order-inconclusive',
          `Order of '${element.id}.ownedAttribute' is not established by inverse-only references.`,
          '/occurrences',
          'inconclusive',
        );
      const ordered = memberViews?.select(occurrence.element, 'ownedAttribute') ??
        (stored === undefined ? members : stored.map(atom => {
        const reference = atom as { ref: string; resource?: string };
        return { ref: reference.ref, resource: reference.resource ?? occurrence.element.resource };
      }));
      const selected = templateViews?.rows(
        occurrence.element, 'ownedAttribute', ordered, memberOptions.showInheritedMembers,
      ) ?? ordered.map(member => ({ member }));
      for (const row of selected) {
        const memberIdentity = row.member;
        if (associationCaptions?.representedEnds.has(identityKey(memberIdentity))) continue;
        const property = resolve(memberIdentity);
        if (property.metaclass !== 'Property')
          fail(
            'native-property-kind-unavailable',
            `Attribute projection for native '${property.metaclass}' is not implemented.`,
            '/occurrences',
          );
        if (
          (property.properties.aggregation?.[0] ?? 'none') !== 'none' ||
          bound.relations().referenceSet(memberIdentity, 'association').length ||
          (!memberValues && bound.relations().referenceSet(memberIdentity, 'defaultValue').length)
        ) {
          if (structural)
            structuralTypes!.fail(
              memberIdentity,
              'defaultValue',
              'native-property-notation-unavailable',
              `Association-end, aggregation or default notation for Property '${property.id}' needs a separately selected richer mode.`,
            );
          fail(
            'native-property-notation-unavailable',
            `Association-end,aggregation or default notation for Property '${property.id}' is not implemented.`,
            '/occurrences',
          );
        }
        const value = multiplicities.multiplicity(memberIdentity);
        const type = templateViews
          ? templateViews.type(occurrence.element, row)
          : bound.relations().referenceSet(memberIdentity, 'type')[0];
        const typeName = type === undefined ? undefined : (resolve(type).properties.name?.[0] ?? type.ref);
        const memberKey = `attributes.${attributes.length}`;
        const valueCaption = memberValues?.caption(memberIdentity, type, {
          presentationId: id, occurrenceId: occurrence.id, memberKey, viewClassifier: occurrence.element,
        }, templateViews ? literal => templateViews.type(occurrence.element, row, literal) : undefined);
        const nativeName = property.properties.name?.[0] ?? '';
        const visibility = property.properties.visibility?.[0];
        const range = value.lower === value.upper ? value.lower : `${value.lower}..${value.upper}`;
        const modifiers = [
          ...(flag(property, 'isReadOnly') ? ['readOnly'] : []),
          ...(value.isOrdered ? ['ordered'] : []),
          ...(!value.isUnique ? ['nonunique'] : []),
        ];
        // UML 2.5.1 §9.5.4 defines Property notation. Include the resolved
        // multiplicity and modifiers in the literal row, using its own style.
        const nativeDisplay =
          (typeof visibility === 'string' ? visibilitySymbols[visibility] + ' ' : '') +
          (flag(property, 'isDerived') ? '/' : '') + nativeName +
          (typeName === undefined ? '' : ': ' + typeName) + ` [${range}]` +
          (valueCaption?.defaultText ?? '') +
          (modifiers.length ? ' {' + modifiers.join(', ') + '}' : '');
        const captions = profileCaptions.captions(memberIdentity, id, occurrence.id, memberKey);
        const baseDisplay = [...captions.map(caption => caption.label.replaceAll('\n', ' ')), nativeDisplay].join(' ');
        const notation = memberViews?.notation(memberIdentity, occurrence.element, id, occurrence.id, memberKey);
        const display = notation ? memberViews!.text(memberIdentity, notation.prefix + baseDisplay + notation.suffix) : baseDisplay;
        if (display.length > 8000)
          fail(
            'profile-caption-character-limit',
            'The projected Property row exceeds the existing presentation character bound.',
            '/occurrences',
            'inconclusive',
          );
        templateViews?.text(memberIdentity, display);
        templateViews?.member(row, occurrence.element, id, occurrence.id, memberKey);
        memberBindings.push({ presentationId: id, memberKey, element: memberIdentity });
        attributes.push({ name: property.id, display, literalPrefix: true, displayKind: 'field', static: flag(property, 'isStatic') });
      }
    }
    const baseOperations = memberNode && operationCaptions
      ? memberViews?.select(occurrence.element, 'ownedOperation') ??
        templateViews?.owned(occurrence.element, 'ownedOperation')
      : undefined;
    const templateOperations = baseOperations && templateViews?.rows(
      occurrence.element, 'ownedOperation', baseOperations, memberOptions.showInheritedMembers,
    );
    const selectedOperations = baseOperations ? {
      members: templateOperations?.map(row => row.member) ?? baseOperations,
      allowRedefinition: !!memberViews,
      notation: memberViews
        ? (member: UmlModelIdentity, memberKey: string) =>
          memberViews.notation(member, occurrence.element, id, occurrence.id, memberKey)
        : undefined,
      type: templateOperations
        ? (index: number, parameter: UmlModelIdentity) =>
          templateViews!.type(occurrence.element, templateOperations[index]!, parameter)
        : undefined,
      valueType: templateOperations
        ? (index: number, literal: UmlModelIdentity) =>
          templateViews!.type(occurrence.element, templateOperations[index]!, literal)
        : undefined,
    } : undefined;
    const operations = memberNode ? operationCaptions?.rows(occurrence.element, id, occurrence.id, selectedOperations) : undefined;
    if (templateOperations) {
      for (const [index, row] of templateOperations.entries()) {
        templateViews!.member(row, occurrence.element, id, occurrence.id, `operations.${index}`);
      }
    }
    if (interfaceNode) interfaceViews!.members(attributes.length + (operations?.length ?? 0));
    if (structural) structuralTypes!.members([...attributes, ...(operations ?? [])]);
    for (const binding of operationCaptions?.bindings.filter(binding => binding.presentationId === id) ?? []) {
      memberViews?.text(binding.operation, binding.text);
      templateViews?.text(binding.operation, binding.text);
      memberBindings.push({ presentationId: id, memberKey: binding.memberKey, element: binding.operation });
    }
    nodeBindings.push({ presentationId: id, occurrenceId: occurrence.id, element: occurrence.element });
    const style = options.nodeStyles && Object.hasOwn(options.nodeStyles, occurrence.id)
      ? options.nodeStyles[occurrence.id]
      : undefined;
    const captions = profileCaptions.captions(
      occurrence.element, id, occurrence.id, undefined, associationClass ? 'Class' : undefined,
    );
    return {
      id,
      kind: structural?.kind ?? (associationClass ? 'association-class' : interfaceNode ? 'interface' : classNode ? 'class' : 'package'),
      ...templateHeader,
      label: templateHeader?.label ?? occurrence.nativeName ?? '',
      ...(memberNode ? { abstract: flag(element, 'isAbstract') } : { container: true }),
      ...(element.metaclass === 'Model' ? { stereotype: 'model' } : {}),
      ...(structural ? { body: structural.body, bodyPresentations: structural.bodyPresentations } : {}),
      ...(structural?.keyword === 'primitive' ? { stereotype: 'primitive' } : {}),
      ...(captions.length ? { stereotypes: captions.map(caption => ({ ...caption, delimiters: 'none' })) } : {}),
      ...(occurrence.parent === undefined ? {} : { parent: presentationId(occurrence.parent) }),
      attributes,
      ...(operations ? { operations } : {}),
      ...(style ? { style } : {}),
    };
  });
  for (const occurrence of edgeOccurrences) {
    const hubs = associationPresentations.get(occurrence.id)?.nodes ?? [];
    for (const hub of hubs) {
      const style = options.nodeStyles && Object.hasOwn(options.nodeStyles, occurrence.id)
        ? options.nodeStyles[occurrence.id] : undefined;
      nodes.push({ ...hub, ...(style ? { style } : {}) });
      nodeBindings.push({ presentationId: hub.id, occurrenceId: occurrence.id, element: occurrence.element });
    }
  }
  const edges = edgeOccurrences.flatMap<unknown>(occurrence => {
    const association = associationPresentations.get(occurrence.id);
    if (association) return association.edges;
    const realization = interfaceEdges.get(occurrence.id);
    if (realization) {
      relationshipBindings.push(realization.binding);
      return realization.edge;
    }
    if (occurrence.parent !== undefined)
      fail(
        'native-relationship-parent-unavailable',
        'Relationship occurrence visual parents are not projected.',
        '/occurrences',
      );
    const endpoints = bound.relations().directedEndpoints(occurrence.element);
    if (endpoints.sources.length !== 1 || endpoints.targets.length !== 1)
      fail(
        'native-multi-endpoint-projection-unavailable',
        'This projection requires one native source and one native target;multi-endpoint relationships remain intact in the model.',
        '/occurrences',
      );
    const endpointKinds = [resolve(endpoints.sources[0]!).metaclass, resolve(endpoints.targets[0]!).metaclass];
    if (structuralTypes && endpointKinds.some(kind => structuralTypes.supports(kind)))
      structuralTypes.relationship(occurrence, endpointKinds, nodeOccurrences.length);
    if (interfaceViews && endpointKinds.includes('Interface')) {
      interfaceViews.spend(
        1 + endpoints.sources.length + endpoints.targets.length + 2 * nodeOccurrences.length + 1,
      );
      if (occurrence.metaclass === 'Generalization' && !endpointKinds.every((k) => k === 'Interface'))
        interfaceViews.fail(
          occurrence.element,
          'general',
          'native-interface-mixed-generalization-unsupported',
          'Mixed Class/Interface Generalization is outside this projection subset.',
        );
    }
    const candidates = (identity: UmlModelIdentity) =>
      nodeOccurrences.filter((o) => identityKey(o.element) === identityKey(identity));
    const source = candidates(endpoints.sources[0]!),
      target = candidates(endpoints.targets[0]!);
    if (source.length !== 1 || target.length !== 1)
      fail(
        'native-endpoint-occurrence-unavailable',
        'A native relationship endpoint has missing,hidden or ambiguous visible node occurrences.',
        '/occurrences',
      );

    // UML 2.5.1 §9.2.3.2 anchors Generalization to the specific and general
    // classifiers. Renderer choice and graph direction cannot reverse it.
    const id = presentationId(occurrence.id);
    relationshipBindings.push({
      presentationId: id,
      occurrenceId: occurrence.id,
      element: occurrence.element,
      ...endpoints,
      sourceOccurrenceId: source[0]!.id,
      targetOccurrenceId: target[0]!.id,
    });
    return {
      id,
      from: presentationId(source[0]!.id),
      to: presentationId(target[0]!.id),
      kind: occurrence.metaclass === 'Generalization' ? 'generalization' : 'dependency',
      ...(occurrence.nativeName === undefined ? {} : { label: occurrence.nativeName }),
    };
  });
  const parsed = GraphSchema.safeParse({
    type: 'class',
    umlVersion: bound.document.model.umlVersion,
    title: view.title ?? '',
    textFormat: 'plain',
    nodes,
    edges,
    ...(nodes.length ? {} : { emptyView: true }),
    ...(options.direction ? { direction: options.direction } : {}),
    ...(options.theme ? { theme: options.theme } : {}),
    ...(options.seed === undefined ? {} : { seed: options.seed }),
  });
  if (!parsed.success)
    fail('native-presentation-schema-unavailable', parsed.error.issues.map((d) => d.message).join('; '));
  return immutableData({
    workspace: bound.document,
    viewId,
    diagram: parsed.data!,
    nodes: nodeBindings,
    members: memberBindings,
    ...(memberViews ? { memberDetails: memberViews.bindings } : {}),
    ...(templateViews ? { templates: templateViews.bindings, templateMembers: templateViews.members } : {}),
    ...(memberValues ? { memberValues: memberValues.bindings } : {}),
    relationships: relationshipBindings,
    ...(operationCaptions ? { operations: operationCaptions.bindings } : {}),
    ...(interfaceViews ? { interfaces: interfaceViews.bindings, interfaceRealizations: interfaceViews.realizations } : {}),
    ...(bound.document.model.profileData ? { profileApplications: profileCaptions.bindings } : {}),
    ...(structuralTypes ? { structuralTypes: structuralTypes.bindings } : {}),
    ...(associationCaptions ? { associations: associationCaptions.bindings } : {}),
    ...(associationOptions.showNaryAssociations ? { naryAssociations: associationCaptions?.naryBindings ?? [] } : {}),
    ...(associationOptions.showAssociationClasses ? { associationClasses: associationCaptions?.classBindings ?? [] } : {}),
    capabilities: {
      classViewProjection: true,
      operationProjection: bound.document.model.umlVersion === '2.5.1',
      fullModelValidation: false,
      umlDiagramInterchange: false,
    },
  });
}
