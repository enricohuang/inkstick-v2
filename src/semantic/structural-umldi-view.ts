import type { GraphLayout } from '../render/graph.js';
import { uml251DiagramCatalogProfile } from './diagram-catalog.js';
import {
  diagramElementRecord,
  diagramDataValue,
  type UmlDiagramDocument,
  type UmlDiagramElement,
  type UmlDiagramAtom,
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
import {
  structuralUmlDiClassifierFragments,
  type StructuralUmlDiClassifierFragments,
} from './structural-umldi-shapes.js';
import {
  structuralUmlDiEdgeFragments,
  type StructuralUmlDiEdgeFragments,
} from './structural-umldi-edges.js';
import {
  structuralUmlDiEndDecorationFragments,
  type StructuralUmlDiEndDecorationFragments,
} from './structural-umldi-end-decorations.js';
const U = 'http://www.omg.org/spec/UML/20161101/UMLDI.xmi',
  owned = U + '#UMLDiagramElement-ownedElement';
const key = (id: UmlModelIdentity) => JSON.stringify([id.resource, id.ref]);
export interface StructuralUmlDiContainerBinding extends NativePresentationBinding {
  readonly kind: 'container' | 'container-name';
  readonly diagram: UmlModelIdentity;
}
export interface StructuralUmlDiView {
  readonly document: UmlDiagramDocument;
  readonly viewId: string;
  readonly diagram: UmlModelIdentity;
  readonly presentations: readonly (NativePresentationBinding & {
    readonly diagram: UmlModelIdentity;
  })[];
  readonly bindings: {
    readonly classifiers: StructuralUmlDiClassifierFragments['bindings'];
    readonly relationships: StructuralUmlDiEdgeFragments['bindings'];
    readonly endDecorations: StructuralUmlDiEndDecorationFragments['bindings'];
    readonly containers: readonly StructuralUmlDiContainerBinding[];
  };
  readonly sourceFacets: StructuralUmlDiEdgeFragments['sourceFacets'];
  readonly validation: {
    readonly fullModelValidation: false;
    readonly fullDiagramInterchangeConformance: false;
  };
}

/** Private assembly from the exact projection and measured backend layout.
 * Native model ownership and explicit presentation containment remain separate. */
export function structuralUmlDiView(
  projection: NativeClassViewProjection,
  layout: GraphLayout,
  context: {
    readonly resource: string;
    readonly diagramId?: string;
    readonly consumeWork: () => void;
  },
): StructuralUmlDiView {
  const resource = context.resource,
    frameId = context.diagramId ?? 'view',
    spend = context.consumeWork;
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
        code: 'structural-umldi-view-' + code,
        message,
        path,
        hint: 'Use the same native Class projection and measured layout;resolve all model/occurrence/visual-parent identities instead of publishing a partial diagram.',
        ...(element ? { resourceUri: element.resource, elementId: element.ref } : {}),
      },
    ]);
  };
  spend();
  if (!semanticResourceUriSchema.safeParse(resource).success)
    fail(
      'resource',
      'The diagram resource must be absolute.',
      '/resource',
      'malformed-transport',
    );
  if (typeof frameId !== 'string' || !frameId.length)
    fail(
      'identity',
      'The diagram identity must be a nonempty String.',
      '/diagramId',
      'malformed-transport',
    );
  const ref = (id: string) => ({ resource, ref: id });
  const real = (value: number, path: string) => {
    if (!Number.isFinite(value))
      fail('finite', 'Measured view coordinates must be finite.', path);
    return { real: binary64Real(String(value))! };
  };
  const bounds = (x: number, y: number, width: number, height: number, path: string) => {
    if (width < 0 || height < 0) fail('size', 'Measured view sizes cannot be negative.', path);
    return diagramDataValue('Bounds', {
      x: [real(x, path + '/x')],
      y: [real(y, path + '/y')],
      width: [real(width, path + '/width')],
      height: [real(height, path + '/height')],
    });
  };
  const frameBounds = bounds(0, 0, layout.width, layout.height, '/layout');
  const model = new Map<string, UmlModelElement>(),
    native = new Map<string, NativePresentationBinding>(),
    projected = new Map(
      projection.diagram.nodes.map((n) => {
        spend();
        return [n.id, n] as const;
      }),
    );
  for (const r of projection.workspace.model.resources) {
    spend();
    for (const e of r.elements) {
      spend();
      model.set(key({ resource: r.uri, ref: e.id }), e);
    }
  }
  if (model.has(key(ref(frameId))))
    fail('identity', 'The diagram identity collides with a native definition.', '/diagramId');
  for (const b of projection.nodes) {
    spend();
    if (native.has(b.presentationId))
      fail(
        'node-binding',
        'A native presentation repeats.',
        '/projection/nodes',
        'invalid-model',
        b.element,
      );
    native.set(b.presentationId, b);
  }
  for (const node of layout.nodes) {
    spend();
    const b = native.get(node.node.id),
      source = projected.get(node.node.id);
    if (!b || !source)
      fail(
        'unbound-node',
        'A measured node has no exact native occurrence.',
        '/layout/nodes',
        'unresolved-resource',
      );
    if (source!.kind !== node.node.kind)
      fail(
        'node-kind',
        'Measured and projected node kinds differ.',
        '/layout/nodes',
        'unsupported-capability',
        b!.element,
      );
    if (source!.parent !== node.node.parent)
      fail(
        'parent',
        'Measured and projected visual parents differ.',
        '/layout/nodes',
        'invalid-model',
        b!.element,
      );
  }
  if ((layout.associationClassLinks?.length ?? 0) !== (projection.associationClasses?.length ?? 0)) {
    fail('compound-attachments', 'Every measured AssociationClass attachment needs a single native binding.',
      '/layout/associationClassLinks', 'invalid-model');
  }
  const classifiers = structuralUmlDiClassifierFragments(projection, layout, context),
    edges = structuralUmlDiEdgeFragments(projection, layout, classifiers, context);
  if (edges.unmappedPresentations.length)
    fail(
      'unmapped-edge',
      'Some measured relationships have no supported native mapping.',
      '/layout/edges',
      'unsupported-capability',
    );
  const decorations = structuralUmlDiEndDecorationFragments(projection, layout, { classifiers, edges }, context);
  const elements = new Map<string, UmlDiagramElement>(),
    roots = new Map<string, UmlModelIdentity>();
  const add = (e: UmlDiagramElement) => {
    spend();
    if (elements.has(e.id) || model.has(key(ref(e.id))))
      fail(
        'identity',
        'A diagram fragment identity repeats or collides with a native definition.',
        '/fragments',
      );
    elements.set(e.id, e);
  };
  for (const part of [classifiers, edges, decorations]) {
    for (const e of part.elements) add(e);
    for (const r of part.roots) {
      spend();
      if (r.resource !== resource || roots.has(r.ref))
        fail('identity', 'Root fragments have foreign or repeated identities.', '/fragments');
      roots.set(r.ref, r);
    }
  }
  const presentations = new Map<
      string,
      NativePresentationBinding & { diagram: UmlModelIdentity }
    >(),
    containers: StructuralUmlDiContainerBinding[] = [];
  for (const b of classifiers.bindings) {
    spend();
    if (b.kind === 'classifier')
      presentations.set(b.presentationId, {
        presentationId: b.presentationId,
        occurrenceId: b.occurrenceId,
        element: b.element,
        diagram: b.diagram,
      });
  }
  for (const b of edges.bindings) {
    spend();
    if (b.kind === 'nary-hub')
      presentations.set(b.presentationId, {
        presentationId: b.presentationId,
        occurrenceId: b.occurrenceId,
        element: b.element,
        diagram: b.diagram,
      });
  }
  const emit = (
    id: string,
    type: string,
    properties: Readonly<Record<string, readonly UmlDiagramAtom[]>>,
  ) => {
    add(diagramElementRecord(id, type, properties));
    return ref(id);
  };
  for (const node of layout.nodes) {
    spend();
    if (presentations.has(node.node.id)) continue;
    const b = native.get(node.node.id)!,
      e = model.get(key(b.element));
    if (node.node.kind !== 'package' || !e || !['Package', 'Model'].includes(e.metaclass))
      fail(
        'unmapped-node',
        'A measured node has no supported native classifier/container/hub mapping.',
        '/layout/nodes',
        'unsupported-capability',
        b.element,
      );
    const id = 'container_' + b.presentationId,
      nameId = 'container_name_' + b.presentationId;
    const diagram = emit(id, 'UMLShape', {
      modelElement: [b.element],
      bounds: [
        bounds(node.x, node.y, node.width, node.height, '/layout/nodes/' + b.presentationId),
      ],
      [owned]: [ref(nameId)],
      isIcon: [false],
    });
    emit(nameId, 'UMLNameLabel', {
      modeElement: [b.element],
      text: [
        node.header
          .map((row) => {
            spend();
            return row.text;
          })
          .join('\n'),
      ],
      bounds: [
        bounds(
          node.x,
          node.y,
          node.width,
          node.headerHeight,
          '/layout/nodes/' + b.presentationId + '/header',
        ),
      ],
      isIcon: [false],
    });
    roots.set(id, diagram);
    presentations.set(b.presentationId, { ...b, diagram });
    containers.push(
      { ...b, kind: 'container', diagram },
      { ...b, kind: 'container-name', diagram: ref(nameId) },
    );
  }
  if (presentations.size !== native.size)
    fail(
      'node-binding',
      'Some native occurrences have no measured presentation.',
      '/projection/nodes',
      'unresolved-resource',
    );
  const parents = new Map<string, string>();
  for (const node of layout.nodes) {
    spend();
    const parent = node.node.parent;
    if (parent === undefined) continue;
    if (!presentations.has(parent))
      fail(
        'parent',
        'An explicit visual parent has no native presentation.',
        '/layout/nodes/' + node.node.id + '/parent',
        'unresolved-resource',
      );
    parents.set(node.node.id, parent);
  }
  for (const start of presentations.keys()) {
    spend();
    const seen = new Set<string>();
    let current: string | undefined = start;
    while (current !== undefined) {
      spend();
      if (seen.has(current))
        fail(
          'parent-cycle',
          'Explicit visual containment contains a cycle.',
          '/layout/nodes',
          'invalid-model',
        );
      seen.add(current);
      current = parents.get(current);
    }
  }
  // UML 2.5.1 §B.8.9 relates two diagram elements. This ownership follows
  // the view's explicit parent, independently of native package containment.
  for (const [child, parent] of parents) {
    spend();
    const c = presentations.get(child)!.diagram,
      p = presentations.get(parent)!.diagram,
      e = elements.get(p.ref)!;
    const children = e.properties[owned] ?? [];
    elements.set(e.id, { ...e, properties: { ...e.properties, [owned]: [...children, c] } });
    roots.delete(c.ref);
  }
  if (elements.has(frameId))
    fail('identity', 'The diagram identity collides with a generated fragment.', '/diagramId');
  const frame = diagramElementRecord(frameId, 'UMLClassDiagram', {
    'http://www.omg.org/spec/DD/20131001/DI.xmi#Diagram-name': [
      projection.diagram.title ?? projection.viewId,
    ],
    [owned]: [...roots.values()],
    bounds: [frameBounds],
    isIcon: [false],
    isFrame: [false],
  });
  spend();
  return immutableData({
    document: {
      format: 'inkstick.uml-diagrams',
      version: 1,
      profile: uml251DiagramCatalogProfile,
      model: projection.workspace.model,
      resources: [{ uri: resource, elements: [frame, ...elements.values()] }],
    },
    viewId: projection.viewId,
    diagram: ref(frameId),
    presentations: [...presentations.values()],
    bindings: {
      classifiers: classifiers.bindings,
      relationships: edges.bindings,
      endDecorations: decorations.bindings,
      containers,
    },
    sourceFacets: edges.sourceFacets,
    validation: { fullModelValidation: false, fullDiagramInterchangeConformance: false },
  });
}
