import type { GraphLayout, PlacedEdge } from '../render/graph.js';
import { getUmlMetamodelCatalog } from './catalog.js';
import {
  diagramElementRecord,
  diagramDataValue,
  type UmlDiagramElement,
  type UmlDiagramAtom,
} from './diagram-resources.js';
import { immutableData } from './immutable.js';
import type { UmlModelIdentity } from './ownership.js';
import type { NativeClassViewProjection } from './project-class.js';
import type { NativeAssociationEndBinding } from './association-captions.js';
import type {
  StructuralUmlDiClassifierFragments,
  StructuralUmlDiFragmentBinding,
} from './structural-umldi-shapes.js';
import {
  SemanticDataError,
  semanticResourceUriSchema,
  type SemanticDiagnosticCategory,
  type UmlModelElement,
} from './resources.js';
import { binary64Real } from './xmi-values.js';
const U = 'http://www.omg.org/spec/UML/20161101/UMLDI.xmi',
  owned = U + '#UMLDiagramElement-ownedElement';
const key = (id: UmlModelIdentity) => JSON.stringify([id.resource, id.ref]);
const copy = (id: UmlModelIdentity) => ({ resource: id.resource, ref: id.ref });
export interface StructuralUmlDiEdgeBinding {
  readonly kind:
    | 'relationship'
    | 'association'
    | 'association-class-relationship'
    | 'association-class-attachment'
    | 'relationship-label'
    | 'end-role'
    | 'end-multiplicity'
    | 'nary-hub'
    | 'nary-leg'
    | 'nary-name';
  readonly diagram: UmlModelIdentity;
  readonly element: UmlModelIdentity;
  readonly presentationId: string;
  readonly occurrenceId: string;
  readonly position?: string;
  readonly source?: UmlModelIdentity;
  readonly target?: UmlModelIdentity;
}
export interface StructuralUmlDiSourceFacet {
  readonly element: UmlModelIdentity;
  readonly diagram: UmlModelIdentity;
  readonly rule: { readonly source: string; readonly ref: string };
  readonly status: 'violated';
  readonly reason: string;
}
export interface StructuralUmlDiEdgeFragments {
  readonly elements: readonly UmlDiagramElement[];
  readonly roots: readonly UmlModelIdentity[];
  readonly bindings: readonly StructuralUmlDiEdgeBinding[];
  readonly unmappedPresentations: readonly string[];
  readonly sourceFacets: readonly StructuralUmlDiSourceFacet[];
}
type Endpoint = Pick<
  StructuralUmlDiFragmentBinding,
  'diagram' | 'element' | 'presentationId' | 'occurrenceId'
>;
export function structuralUmlDiEdgeFragments(
  projection: NativeClassViewProjection,
  layout: GraphLayout,
  shapes: StructuralUmlDiClassifierFragments,
  context: { readonly resource: string; readonly consumeWork: () => void },
): StructuralUmlDiEdgeFragments {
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
        hint: 'Compose the exact native projection,measured layout and classifier fragments from the same view/backend;do not infer roles from arrows,names or coordinates.',
        ...(element ? { resourceUri: element.resource, elementId: element.ref } : {}),
      },
    ]);
  };
  spend();
  if (!semanticResourceUriSchema.safeParse(resource).success)
    fail(
      'structural-umldi-edge-resource',
      'The edge resource must be absolute.',
      '/resource',
      'malformed-transport',
    );
  if (projection.workspace.model.umlVersion !== '2.5.1')
    fail(
      'structural-umldi-edge-version',
      'Edges require exact native UML2.5.1.',
      '/model/umlVersion',
      'unsupported-capability',
    );
  const model = new Map<string, UmlModelElement>(),
    placed = new Map<string, PlacedEdge>(),
    classifierByPresentation = new Map<string, StructuralUmlDiFragmentBinding>(),
    classifierByOccurrence = new Map<string, StructuralUmlDiFragmentBinding>(),
    ids = new Set(shapes.elements.map((e) => e.id));
  for (const r of projection.workspace.model.resources) {
    spend();
    for (const e of r.elements) {
      spend();
      model.set(key({ resource: r.uri, ref: e.id }), e);
    }
  }
  for (const edge of layout.edges) {
    spend();
    if (edge.edge.id !== undefined) {
      if (placed.has(edge.edge.id))
        fail(
          'structural-umldi-edge-duplicate',
          'A measured edge presentation identity repeats.',
          '/layout/edges',
        );
      placed.set(edge.edge.id, edge);
    }
  }
  for (const b of shapes.bindings) {
    spend();
    if (b.kind !== 'classifier') continue;
    if (b.diagram.resource !== resource || !shapes.elements.some((e) => e.id === b.diagram.ref))
      fail(
        'structural-umldi-edge-classifier-fragment',
        'A classifier fragment belongs to a different resource or is missing.',
        '/classifierFragments',
        'invalid-model',
        b.element,
      );
    if (
      classifierByPresentation.has(b.presentationId) ||
      classifierByOccurrence.has(b.occurrenceId)
    )
      fail(
        'structural-umldi-edge-classifier-ambiguous',
        'A classifier presentation/occurrence is bound more than once.',
        '/classifierFragments',
        'invalid-model',
        b.element,
      );
    classifierByPresentation.set(b.presentationId, b);
    classifierByOccurrence.set(b.occurrenceId, b);
  }
  const catalog = getUmlMetamodelCatalog('2.5.1'),
    elements: UmlDiagramElement[] = [],
    roots: UmlModelIdentity[] = [],
    bindings: StructuralUmlDiEdgeBinding[] = [],
    sourceFacets: StructuralUmlDiSourceFacet[] = [],
    handled = new Set<string>();
  const ref = (id: string) => ({ resource, ref: id });
  const real = (value: number, path: string) => {
    if (!Number.isFinite(value))
      fail(
        'structural-umldi-edge-finite',
        'Measured edge/label coordinates must be finite.',
        path,
      );
    return { real: binary64Real(String(value))! };
  };
  const record = (
    id: string,
    type: string,
    properties: Readonly<Record<string, readonly UmlDiagramAtom[]>>,
    binding: Omit<StructuralUmlDiEdgeBinding, 'diagram'>,
  ) => {
    spend();
    if (ids.has(id) || model.has(key(ref(id))))
      fail(
        'structural-umldi-edge-generated-identity',
        'An edge/label identity collides with another definition.',
        '/fragments',
        'invalid-model',
        binding.element,
      );
    ids.add(id);
    elements.push(diagramElementRecord(id, type, properties));
    bindings.push({ ...binding, diagram: ref(id), element: copy(binding.element) });
    return ref(id);
  };
  const endpoint = (
    presentation: string | undefined,
    occurrence: string,
    element: UmlModelIdentity,
  ) => {
    spend();
    const shape =
      presentation === undefined
        ? classifierByOccurrence.get(occurrence)
        : classifierByPresentation.get(presentation);
    if (!shape || shape.occurrenceId !== occurrence || key(shape.element) !== key(element))
      return fail(
        'structural-umldi-edge-endpoint',
        'A native endpoint has no exact classifier occurrence/shape binding.',
        '/projection/endpoints',
        'unresolved-resource',
        element,
      );
    return shape;
  };
  const emit = (
    presentationId: string,
    occurrenceId: string,
    element: UmlModelIdentity,
    source: Endpoint,
    target: Endpoint,
    kind: 'relationship' | 'association' | 'nary-leg' | 'association-class-relationship' | 'association-class-attachment',
    ends?: readonly (NativeAssociationEndBinding | undefined)[],
    attachment?: Pick<PlacedEdge, 'points' | 'labels'> & { edge: Pick<PlacedEdge['edge'], 'from' | 'to'> },
  ) => {
    spend();
    if (handled.has(presentationId))
      fail(
        'structural-umldi-edge-binding-duplicate',
        'A native edge presentation repeats.',
        '/projection/relationships',
        'invalid-model',
        element,
      );
    const edge = attachment ?? placed.get(presentationId);
    if (!edge)
      fail(
        'structural-umldi-edge-geometry',
        'A native relationship has no measured edge route.',
        '/layout/edges',
        'inconclusive',
        element,
      );
    if (edge!.edge.from !== source.presentationId || edge!.edge.to !== target.presentationId)
      fail(
        'structural-umldi-edge-direction',
        'Measured endpoints differ from the selected native source/target occurrence roles.',
        '/layout/edges',
        'invalid-model',
        element,
      );
    if (edge!.points.length < 2)
      fail(
        'structural-umldi-edge-waypoint-count',
        'The measured edge route needs at least two points.',
        '/layout/edges',
        'inconclusive',
        element,
      );
    // UML 2.5.1 §§B.2.3 and B.7.16. Use measured waypoints with exact
    // endpoint bindings so a changed layout cannot change the native ends.
    const id = 'edge_' + presentationId,
      labelIds = edge!.labels.map((_, i) => id + '_label_' + i);
    const waypoint = edge!.points.map((point, i) => {
      spend();
      return diagramDataValue('Point', {
        x: [real(point.x, '/layout/edges/' + presentationId + '/points/' + i + '/x')],
        y: [real(point.y, '/layout/edges/' + presentationId + '/points/' + i + '/y')],
      });
    });
    roots.push(
      record(
        id,
        'UMLEdge',
        {
          modelElement: [element],
          source: [source.diagram],
          target: [target.diagram],
          waypoint,
          [owned]: labelIds.map(ref),
          isIcon: [false],
        },
        {
          kind,
          presentationId,
          occurrenceId,
          element,
          source: copy(source.diagram),
          target: copy(target.diagram),
        },
      ),
    );
    for (const [index, label] of edge!.labels.entries()) {
      spend();
      let type = 'UMLLabel',
        labelElement = element,
        labelKind: StructuralUmlDiEdgeBinding['kind'] = 'relationship-label';
      if (ends && label.position !== 'center') {
        const match = /^(source|target)-(primary|secondary)$/.exec(label.position);
        if (!match)
          fail(
            'structural-umldi-edge-label-role',
            'The measured Association caption has an unknown endpoint-role position.',
            '/layout/edges/' + presentationId + '/labels',
            'unsupported-capability',
            element,
          );
        const end = ends![match![1] === 'source' ? 0 : 1];
        if (!end)
          fail(
            'structural-umldi-edge-label-role',
            'A measured caption has no corresponding native end role.',
            '/layout/edges/' + presentationId + '/labels',
            'invalid-model',
            element,
          );
        labelElement = end!.end;
        if (!model.has(key(labelElement)))
          fail(
            'structural-umldi-edge-end-unresolved',
            'The caption endpoint has no real native Property.',
            '/projection/associations',
            'unresolved-resource',
            labelElement,
          );
        // Sections B.7.2 and B.7.23 depict the end Property itself.
        type = match![2] === 'primary' ? 'UMLAssociationEndLabel' : 'UMLMultiplicityLabel';
        labelKind = match![2] === 'primary' ? 'end-role' : 'end-multiplicity';
      } else if (label.position !== 'center')
        fail(
          'structural-umldi-edge-label-role',
          'A directed relationship caption has an unsupported source position.',
          '/layout/edges/' + presentationId + '/labels',
          'unsupported-capability',
          element,
        );
      if (label.width < 0 || label.height < 0)
        fail(
          'structural-umldi-edge-label-size',
          'Measured label sizes cannot be negative.',
          '/layout/edges/' + presentationId + '/labels',
        );
      const bounds = diagramDataValue('Bounds', {
        x: [real(label.x, '/labels/x')],
        y: [real(label.y, '/labels/y')],
        width: [real(label.width, '/labels/width')],
        height: [real(label.height, '/labels/height')],
      });
      record(
        labelIds[index]!,
        type,
        {
          modelElement: [labelElement],
          text: [label.lines.join('\n')],
          bounds: [bounds],
          isIcon: [false],
        },
        {
          kind: labelKind,
          presentationId,
          occurrenceId,
          element: labelElement,
          position: label.position,
        },
      );
    }
    handled.add(presentationId);
  };
  for (const b of projection.relationships) {
    spend();
    const native = model.get(key(b.element));
    if (!native)
      fail(
        'structural-umldi-edge-model-unresolved',
        'A native relationship binding has no model definition.',
        '/projection/relationships',
        'unresolved-resource',
        b.element,
      );
    if (
      native!.metaclass !== 'Generalization' &&
      !catalog.isSubtypeOf(native!.metaclass, 'Dependency')
    )
      continue;
    if (b.sources.length !== 1 || b.targets.length !== 1)
      fail(
        'structural-umldi-edge-directed-cardinality',
        'The selected directed projection must have exactly one native source and target.',
        '/projection/relationships',
        'invalid-model',
        b.element,
      );
    emit(
      b.presentationId,
      b.occurrenceId,
      b.element,
      endpoint(undefined, b.sourceOccurrenceId, b.sources[0]!),
      endpoint(undefined, b.targetOccurrenceId, b.targets[0]!),
      'relationship',
    );
  }
  for (const b of projection.associations ?? []) {
    spend();
    const native = model.get(key(b.association));
    if (!native)
      fail(
        'structural-umldi-edge-model-unresolved',
        'An Association binding has no native definition.',
        '/projection/associations',
        'unresolved-resource',
        b.association,
      );
    if (native!.metaclass !== 'Association' || b.ends.length !== 2) continue;
    emit(
      b.presentationId,
      b.occurrenceId,
      b.association,
      endpoint(b.ends[0]!.presentationId, b.ends[0]!.occurrenceId, b.ends[0]!.type),
      endpoint(b.ends[1]!.presentationId, b.ends[1]!.occurrenceId, b.ends[1]!.type),
      'association',
      b.ends,
    );
  }
  for (const binding of projection.associationClasses ?? []) {
    spend();
    const { associationClass: element, presentationId: box, relationshipPresentationId: path, occurrenceId, ends } = binding;
    if (model.get(key(element))?.metaclass !== 'AssociationClass' || ends.length !== 2) {
      fail('structural-umldi-compound-association-class', 'A compound classifier must bind a binary native AssociationClass.',
        '/projection/associationClasses', 'invalid-model', element);
    }
    const classifier = endpoint(box, occurrenceId, element);
    emit(path, occurrenceId, element,
      endpoint(ends[0]!.presentationId, ends[0]!.occurrenceId, ends[0]!.type),
      endpoint(ends[1]!.presentationId, ends[1]!.occurrenceId, ends[1]!.type),
      'association-class-relationship', ends);
    const links = (layout.associationClassLinks ?? []).filter(link => {
      spend();
      return layout.edges[link.edgeIndex]?.edge.id === path;
    });
    if (links.length !== 1) {
      fail('structural-umldi-compound-attachment', 'The native AssociationClass needs exactly one measured attachment.',
        '/layout/associationClassLinks', links.length ? 'invalid-model' : 'inconclusive', element);
    }
    const link = links[0]!;
    const attachment = binding.attachment;
    if (attachment.fromRelationship !== path || attachment.toClassifier !== box || attachment.direction !== 'undirected' ||
      attachment.canonicalModelObject !== false || link.classifier !== box) {
      fail('structural-umldi-compound-attachment-endpoints', 'Measured attachment roles must agree with the compound projection.',
        '/projection/associationClasses/attachment', 'invalid-model', element);
    }
    // UML 2.5.1 §B.7.16.3 permits a UMLDiagramElement at each UMLEdge end.
    // Use the measured Association path and Classifier shape as the ends.
    // Both records describe the same native AssociationClass.
    emit('attachment_' + path, occurrenceId, element,
      { diagram: ref('edge_' + path), element, presentationId: path, occurrenceId },
      classifier, 'association-class-attachment', undefined,
      { edge: { from: path, to: box }, points: link.points, labels: [] });
  }
  for (const b of projection.naryAssociations ?? []) {
    spend();
    if (
      model.get(key(b.association))?.metaclass !== 'Association' ||
      b.ends.length < 3 ||
      b.legs.length !== b.ends.length ||
      key(b.hub.nativeIdentity) !== key(b.association) ||
      b.hub.presentationId !== b.presentationId ||
      b.hub.canonicalModelObject !== false
    )
      fail(
        'structural-umldi-compound-hub-binding',
        'A nary hub must bind its real Association and one leg per native end.',
        '/projection/naryAssociations',
        'invalid-model',
        b.association,
      );
    const nodes = layout.nodes.filter((node) => {
      spend();
      return node.node.id === b.hub.presentationId;
    });
    const node = nodes[0],
      symbol = node?.compactSymbol;
    if (nodes.length !== 1 || !node || symbol?.shape !== 'diamond')
      fail(
        'structural-umldi-compound-hub-geometry',
        'A nary hub needs its exact measured diamond symbol.',
        '/layout/nodes',
        'inconclusive',
        b.association,
      );
    const measured = node!,
      diamond = symbol!;
    if (diamond.radius < 0 || measured.width < 0 || measured.height < 0)
      fail(
        'structural-umldi-compound-hub-size',
        'Measured hub sizes cannot be negative.',
        '/layout/nodes',
      );
    const hubId = 'hub_' + b.presentationId,
      labelId = hubId + '_name';
    const bounds = (x: number, y: number, width: number, height: number) =>
      diagramDataValue('Bounds', {
        x: [real(x, '/hub/x')],
        y: [real(y, '/hub/y')],
        width: [real(width, '/hub/width')],
        height: [real(height, '/hub/height')],
      });
    const hub = record(
      hubId,
      'UMLAssociationOrConnectorOrLinkShape',
      {
        modelElement: [b.association],
        kind: ['diamond'],
        isIcon: [false],
        bounds: [
          bounds(
            measured.x + measured.width / 2 - diamond.radius,
            measured.y + diamond.centerY - diamond.radius,
            diamond.radius * 2,
            diamond.radius * 2,
          ),
        ],
        [owned]: diamond.labelY === undefined ? [] : [ref(labelId)],
      },
      {
        kind: 'nary-hub',
        element: b.association,
        presentationId: b.presentationId,
        occurrenceId: b.occurrenceId,
      },
    );
    roots.push(hub);
    if (diamond.labelY !== undefined) {
      if (diamond.labelY < 0 || diamond.labelY > measured.height)
        fail(
          'structural-umldi-compound-hub-label',
          'The measured caption band lies outside its hub layout box.',
          '/layout/nodes',
        );
      record(
        labelId,
        'UMLLabel',
        {
          modelElement: [b.association],
          text: [
            measured.header
              .map((row) => {
                spend();
                return row.text;
              })
              .join('\n'),
          ],
          bounds: [
            bounds(
              measured.x,
              measured.y + diamond.labelY,
              measured.width,
              measured.height - diamond.labelY,
            ),
          ],
          isIcon: [false],
        },
        {
          kind: 'nary-name',
          element: b.association,
          presentationId: b.presentationId,
          occurrenceId: b.occurrenceId,
        },
      );
    }
    const ends = new Map<string, NativeAssociationEndBinding>();
    for (const end of b.ends) {
      spend();
      if (model.get(key(end.end))?.metaclass !== 'Property' || ends.has(key(end.end)))
        fail(
          'structural-umldi-compound-end-binding',
          'Nary ends need distinct real native Properties.',
          '/projection/naryAssociations/ends',
          'invalid-model',
          end.end,
        );
      ends.set(key(end.end), end);
    }
    const seen = new Set<string>();
    for (const leg of b.legs) {
      spend();
      const end = ends.get(key(leg.end));
      if (
        !end ||
        seen.has(key(leg.end)) ||
        end.occurrenceId !== leg.targetOccurrenceId ||
        end.presentationId !== leg.targetPresentationId
      )
        fail(
          'structural-umldi-compound-leg-binding',
          'Each leg must select one distinct real end and its exact classifier occurrence.',
          '/projection/naryAssociations/legs',
          'invalid-model',
          leg.end,
        );
      seen.add(key(leg.end));
      emit(
        leg.presentationId,
        b.occurrenceId,
        leg.end,
        {
          diagram: hub,
          element: b.association,
          presentationId: b.presentationId,
          occurrenceId: b.occurrenceId,
        },
        endpoint(leg.targetPresentationId, leg.targetOccurrenceId, end!.type),
        'nary-leg',
        [undefined, end!],
      );
    }
    // The diamond shape's pinned rule is narrower than the modeling
    // notation in §11.5.4. Keep the §B.7.3.4 violation explicit.
    sourceFacets.push({
      element: copy(b.association),
      diagram: hub,
      rule: { source: U, ref: 'UMLAssociationOrConnectorOrLinkShape-edge_association' },
      status: 'violated',
      reason:
        'The pinned UMLDI diamond rule requires two memberEnds. This Association has ' +
        b.ends.length + ' memberEnds.',
    });
  }
  const unmappedPresentations = layout.edges.flatMap((edge, i) => {
    spend();
    const id = edge.edge.id ?? '@layout-edge/' + i;
    return handled.has(id) ? [] : [id];
  });
  return immutableData({
    elements,
    roots,
    bindings,
    unmappedPresentations,
    sourceFacets,
  });
}
