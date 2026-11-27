import type { GraphLayout, PlacedNode } from '../render/graph.js';
import { memberRowBand } from '../render/members.js';
import { getUmlMetamodelCatalog } from './catalog.js';
import {
  diagramElementRecord,
  diagramDataValue,
  type UmlDiagramElement,
} from './diagram-resources.js';
import { immutableData } from './immutable.js';
import type { UmlModelIdentity } from './ownership.js';
import type { NativeClassViewProjection, NativePresentationBinding } from './project-class.js';
import {
  SemanticDataError,
  semanticResourceUriSchema,
  type SemanticDiagnosticCategory,
  type UmlModelElement,
} from './resources.js';
import { binary64Real } from './xmi-values.js';

const U = 'http://www.omg.org/spec/UML/20161101/UMLDI.xmi';
const owned = U + '#UMLDiagramElement-ownedElement';
const key = (id: UmlModelIdentity) => JSON.stringify([id.resource, id.ref]);
const copy = (id: UmlModelIdentity) => ({ resource: id.resource, ref: id.ref });
const kinds = new Set(['class', 'interface', 'enumeration', 'datatype', 'association-class']);
const classes = new Set([
  'Class',
  'Interface',
  'Enumeration',
  'DataType',
  'PrimitiveType',
  'AssociationClass',
]);
export interface StructuralUmlDiFragmentBinding {
  readonly kind: 'classifier' | 'name' | 'member' | 'compartment';
  readonly diagram: UmlModelIdentity;
  readonly element: UmlModelIdentity;
  readonly occurrenceId: string;
  readonly presentationId: string;
  readonly memberKey?: string;
  readonly compartmentIndex?: number;
}
export interface StructuralUmlDiClassifierFragments {
  readonly elements: readonly UmlDiagramElement[];
  readonly roots: readonly UmlModelIdentity[];
  readonly bindings: readonly StructuralUmlDiFragmentBinding[];
  readonly unmappedPresentations: readonly string[];
}

/** Use the native projection and measured layout from the same render call. */
export function structuralUmlDiClassifierFragments(
  projection: NativeClassViewProjection,
  layout: GraphLayout,
  context: { readonly resource: string; readonly consumeWork: () => void },
): StructuralUmlDiClassifierFragments {
  const spend = context.consumeWork,
    resource = context.resource;
  const fail = (
    code: string,
    message: string,
    path = '/projection',
    category: SemanticDiagnosticCategory = 'invalid-model',
    element?: UmlModelIdentity,
  ): never => {
    throw new SemanticDataError([
      {
        severity: 'error',
        category,
        code,
        message,
        path,
        hint: 'Use the exact same native projection and measured backend layout;resolve source identities instead of guessing labels or coordinates.',
        ...(element ? { resourceUri: element.resource, elementId: element.ref } : {}),
      },
    ]);
  };
  spend();
  if (!semanticResourceUriSchema.safeParse(resource).success)
    fail(
      'structural-umldi-resource',
      'The diagram fragment resource must be an absolute resource identity.',
      '/resource',
      'malformed-transport',
    );
  if (projection.workspace.model.umlVersion !== '2.5.1')
    fail(
      'structural-umldi-native-version',
      'Classifier fragments require exact native UML2.5.1.',
      '/model/umlVersion',
      'unsupported-capability',
    );
  const source = new Map<string, UmlModelElement>(),
    placed = new Map<string, PlacedNode>();
  for (const r of projection.workspace.model.resources) {
    spend();
    for (const e of r.elements) {
      spend();
      const id = { resource: r.uri, ref: e.id };
      if (source.has(key(id)))
        fail(
          'structural-umldi-model-identity',
          'A native scoped identity repeats.',
          '/model/resources',
          'invalid-model',
          id,
        );
      source.set(key(id), e);
    }
  }
  for (const node of layout.nodes) {
    spend();
    if (placed.has(node.node.id))
      fail(
        'structural-umldi-presentation-duplicate',
        'A measured presentation identity repeats.',
        '/layout/nodes',
      );
    placed.set(node.node.id, node);
  }
  const presentations = new Map<string, NativePresentationBinding>();
  for (const b of projection.nodes) {
    spend();
    if (presentations.has(b.presentationId))
      fail(
        'structural-umldi-presentation-duplicate',
        'A native presentation binding repeats.',
        '/projection/nodes',
        'invalid-model',
        b.element,
      );
    presentations.set(b.presentationId, b);
  }
  const members = new Map<string, (typeof projection.members)[number][]>(),
    seenMembers = new Set<string>();
  for (const b of projection.members) {
    spend();
    const id = JSON.stringify([b.presentationId, b.memberKey]);
    if (seenMembers.has(id))
      fail(
        'structural-umldi-member-duplicate',
        'A body row has more than one native binding.',
        '/projection/members',
        'invalid-model',
        b.element,
      );
    seenMembers.add(id);
    if (!presentations.has(b.presentationId))
      fail(
        'structural-umldi-member-presentation',
        'A member binding has no native classifier presentation.',
        '/projection/members',
        'unresolved-resource',
        b.element,
      );
    const list = members.get(b.presentationId) ?? [];
    list.push(b);
    members.set(b.presentationId, list);
  }
  const elements: UmlDiagramElement[] = [],
    roots: UmlModelIdentity[] = [],
    bindings: StructuralUmlDiFragmentBinding[] = [],
    unmappedPresentations: string[] = [],
    ids = new Set<string>(),
    catalog = getUmlMetamodelCatalog('2.5.1');
  const reference = (id: string) => ({ resource, ref: id });
  const real = (value: number, path: string) => {
    if (!Number.isFinite(value))
      return fail('structural-umldi-finite-bounds', 'Measured bounds must be finite.', path);
    return { real: binary64Real(String(value))! };
  };
  const bounds = (x: number, y: number, width: number, height: number, path: string) => {
    if (width < 0 || height < 0)
      fail('structural-umldi-size', 'Measured width and height cannot be negative.', path);
    return diagramDataValue('Bounds', {
      x: [real(x, path + '/x')],
      y: [real(y, path + '/y')],
      width: [real(width, path + '/width')],
      height: [real(height, path + '/height')],
    });
  };
  const record = (
    id: string,
    type: string,
    properties: Parameters<typeof diagramElementRecord>[2],
    b: NativePresentationBinding,
    kind: StructuralUmlDiFragmentBinding['kind'],
    element = b.element,
    extra: { memberKey?: string; compartmentIndex?: number } = {},
  ) => {
    spend();
    if (ids.has(id) || source.has(key(reference(id))))
      fail(
        'structural-umldi-generated-identity',
        'A generated diagram identity collides with another identity.',
        '/fragments',
        'invalid-model',
        element,
      );
    ids.add(id);
    elements.push(diagramElementRecord(id, type, properties));
    bindings.push({
      kind,
      diagram: reference(id),
      element: copy(element),
      presentationId: b.presentationId,
      occurrenceId: b.occurrenceId,
      ...extra,
    });
    return reference(id);
  };
  const encoded = (text: string) =>
    Array.from({ length: text.length }, (_, i) =>
      text.charCodeAt(i).toString(16).padStart(4, '0'),
    ).join('');
  for (const b of projection.nodes) {
    spend();
    const node = placed.get(b.presentationId);
    if (!node)
      fail(
        'structural-umldi-node-geometry',
        'A native classifier has no measured placed node.',
        '/layout/nodes',
        'inconclusive',
        b.element,
      );
    if (!kinds.has(node!.node.kind)) {
      unmappedPresentations.push(b.presentationId);
      continue;
    }
    const model = source.get(key(b.element));
    if (!model)
      fail(
        'structural-umldi-model-unresolved',
        'A classifier binding has no native definition.',
        '/projection/nodes',
        'unresolved-resource',
        b.element,
      );
    if (!classes.has(model!.metaclass))
      fail(
        'structural-umldi-classifier-kind',
        'The classifier/member fragment mapper does not support this native classifier kind.',
        '/projection/nodes',
        'unsupported-capability',
        b.element,
      );
    const owner = 'classifier_' + b.presentationId,
      name = 'name_' + b.presentationId,
      groups = node!.compartments.map((_, i) => 'compartment_' + b.presentationId + '_' + i);
    const memberRows = new Map<
      number,
      {
        id: string;
        element: UmlModelIdentity;
        key: string;
        type: string;
        text: string;
        band: { top: number; height: number };
        order: number;
      }[]
    >();
    for (const member of members.get(b.presentationId) ?? []) {
      spend();
      const native = source.get(key(member.element));
      if (!native)
        fail(
          'structural-umldi-member-unresolved',
          'A body-row binding has no native definition.',
          '/projection/members',
          'unresolved-resource',
          member.element,
        );
      if (
        !catalog.isSubtypeOf(native!.metaclass, 'Property') &&
        !catalog.isSubtypeOf(native!.metaclass, 'Operation') &&
        native!.metaclass !== 'EnumerationLiteral'
      )
        fail(
          'structural-umldi-member-kind',
          'A classifier body row must bind a real Property,Operation or EnumerationLiteral.',
          '/projection/members',
          'unsupported-capability',
          member.element,
        );
      const band = memberRowBand(node!, member.memberKey),
        group = node!.compartments.findIndex((rows) =>
          rows.some((row) => row.key === member.memberKey),
        );
      if (!band || group < 0)
        fail(
          'structural-umldi-member-geometry',
          'A bound member has no actual measured row band.',
          '/layout/nodes',
          'inconclusive',
          member.element,
        );
      const rows = node!.compartments[group]!,
        matches = rows.filter((row) => row.key === member.memberKey),
        list = memberRows.get(group) ?? [];
      list.push({
        id: 'member_' + b.presentationId + '_' + encoded(member.memberKey),
        element: member.element,
        key: member.memberKey,
        type: catalog.isSubtypeOf(native!.metaclass, 'TypedElement')
          ? 'UMLTypedElementLabel'
          : 'UMLNameLabel',
        text: matches.map((row) => row.text).join('\n'),
        band: band!,
        order: rows.findIndex((row) => row.key === member.memberKey),
      });
      memberRows.set(group, list);
    }
    // UML 2.5.1 §§B.7.7–B.7.9 and B.7.36 bind a shape to one native
    // classifier and each typed row to its own element. A repeated view
    // occurrence needs its own shape ID, even for the same classifier.
    roots.push(
      record(
        owner,
        'UMLClassifierShape',
        {
          modelElement: [b.element],
          bounds: [
            bounds(
              node!.x,
              node!.y,
              node!.width,
              node!.height,
              '/layout/nodes/' + b.presentationId,
            ),
          ],
          isDoubleSided: [
            catalog.isSubtypeOf(model!.metaclass, 'Class') &&
              model!.properties.isActive?.[0] === true,
          ],
          isIcon: [false],
          compartment: groups.map(reference),
          [owned]: [reference(name), ...groups.map(reference)],
        },
        b,
        'classifier',
      ),
    );
    // UML 2.5.1 §B.7.24.3 and the pinned UMLDI catalog spell the redefined
    // NameLabel reference "modeElement". Other labels use "modelElement".
    record(
      name,
      'UMLNameLabel',
      {
        modeElement: [b.element],
        text: [node!.node.label ?? b.element.ref],
        bounds: [
          bounds(
            node!.x,
            node!.y,
            node!.width,
            node!.headerHeight,
            '/layout/nodes/' + b.presentationId + '/header',
          ),
        ],
        isIcon: [false],
      },
      b,
      'name',
    );
    for (const [group, id] of groups.entries()) {
      spend();
      const rows = (memberRows.get(group) ?? []).sort((a, b) => a.order - b.order),
        models = [...new Map(rows.map((row) => [key(row.element), row.element])).values()];
      record(
        id,
        'UMLCompartment',
        {
          modelElement: models,
          elementInCompartment: rows.map((row) => reference(row.id)),
          [owned]: rows.map((row) => reference(row.id)),
          isIcon: [false],
        },
        b,
        'compartment',
        b.element,
        { compartmentIndex: group },
      );
      for (const row of rows) {
        const bindingName = row.type === 'UMLNameLabel' ? 'modeElement' : 'modelElement';
        record(
          row.id,
          row.type,
          {
            [bindingName]: [row.element],
            text: [row.text],
            bounds: [
              bounds(
                node!.x,
                node!.y + row.band.top,
                node!.width,
                row.band.height,
                '/layout/nodes/' + b.presentationId + '/members/' + row.key,
              ),
            ],
            isIcon: [false],
          },
          b,
          'member',
          row.element,
          { memberKey: row.key, compartmentIndex: group },
        );
      }
    }
  }
  return immutableData({ elements, roots, bindings, unmappedPresentations });
}
