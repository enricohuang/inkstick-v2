import type { GraphLayout } from '../render/graph.js';
import {
  diagramElementRecord,
  diagramDataValue,
  type UmlDiagramElement,
  type UmlDiagramAtom,
} from './diagram-resources.js';
import { immutableData } from './immutable.js';
import type { UmlModelIdentity } from './ownership.js';
import type { NativeClassViewProjection } from './project-class.js';
import type { NativeAssociationBinding } from './association-captions.js';
import type { StructuralUmlDiClassifierFragments } from './structural-umldi-shapes.js';
import type { StructuralUmlDiEdgeFragments } from './structural-umldi-edges.js';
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
export interface StructuralUmlDiEndDecorationBinding {
  readonly kind: 'qualifier-box' | 'qualifier' | 'ownership-dot';
  readonly diagram: UmlModelIdentity;
  readonly element: UmlModelIdentity;
  readonly association: UmlModelIdentity;
  readonly endProperty: UmlModelIdentity;
  readonly occurrenceId: string;
  readonly presentationId: string;
  readonly relationshipPresentationId: string;
  readonly endpointOccurrenceId: string;
  readonly endpointPresentationId: string;
  readonly position: 'source' | 'target';
  readonly rowIndex?: number;
  readonly memberKey?: string;
  readonly owner?: UmlModelIdentity;
  readonly qualified?: boolean;
}
export interface StructuralUmlDiEndDecorationFragments {
  readonly elements: readonly UmlDiagramElement[];
  readonly roots: readonly UmlModelIdentity[];
  readonly bindings: readonly StructuralUmlDiEndDecorationBinding[];
}

/**
 * UML 2.5.1 Annex B §§B.7.22 and B.7.30 provide generic label and
 * shape records. One label holds the measured qualifier box's text,
 * and its row bindings point to the actual native Properties.
 */
export function structuralUmlDiEndDecorationFragments(
  projection: NativeClassViewProjection,
  layout: GraphLayout,
  fragments: {
    readonly classifiers: StructuralUmlDiClassifierFragments;
    readonly edges: StructuralUmlDiEdgeFragments;
  },
  context: { readonly resource: string; readonly consumeWork: () => void },
): StructuralUmlDiEndDecorationFragments {
  const resource = context.resource,
    spend = context.consumeWork;
  const fail = (
    code: string,
    message: string,
    path = '/projection/associations',
    category: SemanticDiagnosticCategory = 'invalid-model',
    element?: UmlModelIdentity,
  ): never => {
    throw new SemanticDataError([
      {
        severity: 'error',
        category,
        code: 'structural-umldi-decoration-' + code,
        message,
        path,
        hint: 'Use exact native end/qualifier identities and the same measured view/backend fragments;do not infer ownership from arrows or graphic position.',
        ...(element ? { resourceUri: element.resource, elementId: element.ref } : {}),
      },
    ]);
  };
  spend();
  if (!semanticResourceUriSchema.safeParse(resource).success)
    fail(
      'resource',
      'The decoration resource must be absolute.',
      '/resource',
      'malformed-transport',
    );
  if (projection.workspace.model.umlVersion !== '2.5.1')
    fail(
      'version',
      'Decorations require exact native UML2.5.1.',
      '/model/umlVersion',
      'unsupported-capability',
    );
  const model = new Map<string, UmlModelElement>(),
    ids = new Set<string>();
  for (const r of projection.workspace.model.resources) {
    spend();
    for (const e of r.elements) {
      spend();
      model.set(key({ resource: r.uri, ref: e.id }), e);
    }
  }
  for (const records of [fragments.classifiers.elements, fragments.edges.elements])
    for (const e of records) {
      spend();
      if (ids.has(e.id))
        fail('fragment-identity', 'Existing diagram fragment identities repeat.', '/fragments');
      ids.add(e.id);
    }
  const native = new Map<string, NativeAssociationBinding>();
  for (const b of projection.associations ?? []) {
    spend();
    if (native.has(b.presentationId))
      fail(
        'edge-binding',
        'A native Association presentation is ambiguous.',
        '/projection/associations',
        'invalid-model',
        b.association,
      );
    if (
      b.ends.length !== 2 ||
      !['Association', 'AssociationClass'].includes(
        model.get(key(b.association))?.metaclass ?? '',
      )
    )
      fail(
        'edge-binding',
        'End decorations need a real binary native Association binding.',
        '/projection/associations',
        'invalid-model',
        b.association,
      );
    native.set(b.presentationId, b);
  }
  const edgeBindings = new Map<string, StructuralUmlDiEdgeFragments['bindings'][number]>();
  for (const b of fragments.edges.bindings) {
    spend();
    if (!['association', 'association-class-relationship'].includes(b.kind)) continue;
    if (
      b.diagram.resource !== resource ||
      !ids.has(b.diagram.ref) ||
      edgeBindings.has(b.presentationId)
    )
      fail(
        'edge-fragment',
        'Association edge fragments are missing,foreign or ambiguous.',
        '/fragments/edges',
        'invalid-model',
        b.element,
      );
    edgeBindings.set(b.presentationId, b);
  }
  const classifiers = new Map<string, StructuralUmlDiClassifierFragments['bindings'][number]>();
  for (const b of fragments.classifiers.bindings) {
    spend();
    if (b.kind !== 'classifier') continue;
    if (
      b.diagram.resource !== resource ||
      !ids.has(b.diagram.ref) ||
      classifiers.has(b.presentationId)
    )
      fail(
        'classifier-fragment',
        'Classifier fragments are missing,foreign or ambiguous.',
        '/fragments/classifiers',
        'invalid-model',
        b.element,
      );
    classifiers.set(b.presentationId, b);
  }
  const resolve = (index: number) => {
    spend();
    const id = layout.edges[index]?.edge.id,
      b = id === undefined ? undefined : native.get(id);
    if (!b)
      return fail(
        'edge-binding',
        'A measured decoration has no exact native Association occurrence.',
        '/layout/decorations',
        'unresolved-resource',
      );
    return b;
  };
  const qualifiers = new Map<string, NonNullable<GraphLayout['qualifiers']>[number]>(),
    dots = new Map<string, NonNullable<GraphLayout['ownershipDots']>[number]>();
  for (const q of layout.qualifiers ?? []) {
    spend();
    resolve(q.edgeIndex);
    const k = q.edgeIndex + ':' + q.end;
    if (!['from', 'to'].includes(q.end) || qualifiers.has(k))
      fail(
        'qualifier-geometry',
        'Qualifier geometry roles repeat or are unknown.',
        '/layout/qualifiers',
      );
    qualifiers.set(k, q);
  }
  for (const dot of layout.ownershipDots ?? []) {
    spend();
    resolve(dot.edgeIndex);
    const k = dot.edgeIndex + ':' + (dot.end === 'source' ? 'from' : 'to');
    if (!['source', 'target'].includes(dot.end) || dots.has(k))
      fail(
        'dot-geometry',
        'Ownership-dot geometry roles repeat or are unknown.',
        '/layout/ownershipDots',
      );
    dots.set(k, dot);
  }
  const elements: UmlDiagramElement[] = [],
    roots: UmlModelIdentity[] = [],
    bindings: StructuralUmlDiEndDecorationBinding[] = [];
  const ref = (id: string) => ({ resource, ref: id });
  const real = (value: number) => {
    if (!Number.isFinite(value))
      fail('finite', 'Decoration bounds must be finite.', '/layout/decorations');
    return { real: binary64Real(String(value))! };
  };
  const bounds = (x: number, y: number, width: number, height: number) => {
    if (width < 0 || height < 0)
      fail('size', 'Decoration sizes cannot be negative.', '/layout/decorations');
    return diagramDataValue('Bounds', {
      x: [real(x)],
      y: [real(y)],
      width: [real(width)],
      height: [real(height)],
    });
  };
  const record = (
    id: string,
    type: string,
    properties: Readonly<Record<string, readonly UmlDiagramAtom[]>>,
  ) => {
    spend();
    if (ids.has(id) || model.has(key(ref(id))))
      fail(
        'generated-identity',
        'A generated decoration ID collides with an existing definition.',
        '/fragments',
      );
    ids.add(id);
    elements.push(diagramElementRecord(id, type, properties));
    return ref(id);
  };
  const handledQualifiers = new Set<string>(),
    handledDots = new Set<string>();
  for (const [edgeIndex, placed] of layout.edges.entries()) {
    spend();
    const b = placed.edge.id === undefined ? undefined : native.get(placed.edge.id);
    if (!b) continue;
    const edge = edgeBindings.get(b.presentationId);
    if (
      !edge ||
      key(edge.element) !== key(b.association) ||
      edge.occurrenceId !== b.occurrenceId
    )
      fail(
        'edge-fragment',
        'The decoration occurrence has no exact native edge fragment.',
        '/fragments/edges',
        'unresolved-resource',
        b.association,
      );
    for (const [n, position] of ['source', 'target'].entries()) {
      spend();
      const end = b.ends[n]!,
        slot = edgeIndex + ':' + (n === 0 ? 'from' : 'to'),
        q = qualifiers.get(slot),
        dot = dots.get(slot),
        rows = end.qualifiers ?? [];
      const classifier = classifiers.get(end.presentationId);
      if (
        !classifier ||
        classifier.occurrenceId !== end.occurrenceId ||
        key(classifier.element) !== key(end.type)
      )
        fail(
          'classifier-fragment',
          'The decorated endpoint has no exact classifier occurrence.',
          '/fragments/classifiers',
          'unresolved-resource',
          end.end,
        );
      const base = {
        association: copy(b.association),
        endProperty: copy(end.end),
        occurrenceId: b.occurrenceId,
        presentationId: b.presentationId,
        relationshipPresentationId: b.presentationId,
        endpointOccurrenceId: end.occurrenceId,
        endpointPresentationId: end.presentationId,
        position: position as 'source' | 'target',
      };
      if (Boolean(q) !== Boolean(rows.length))
        fail(
          'qualifier-binding',
          'Measured qualifier box and native qualifier rows disagree.',
          '/layout/qualifiers',
          'inconclusive',
          end.end,
        );
      if (q) {
        if (q.owner !== end.presentationId)
          fail(
            'qualifier-owner',
            'Qualifier geometry belongs to a different endpoint occurrence.',
            '/layout/qualifiers',
            'invalid-model',
            end.end,
          );
        const nativeQualifiers: UmlModelIdentity[] = [],
          seen = new Set<string>();
        for (const [i, row] of rows.entries()) {
          spend();
          if (
            model.get(key(row.qualifier))?.metaclass !== 'Property' ||
            seen.has(key(row.qualifier))
          )
            fail(
              'qualifier-property',
              'Qualifier labels need distinct real native Properties.',
              '/projection/associations/qualifiers',
              'unresolved-resource',
              row.qualifier,
            );
          if (
            row.rowIndex !== i ||
            row.relationshipPresentationId !== b.presentationId ||
            row.occurrenceId !== b.occurrenceId ||
            key(row.end) !== key(end.end) ||
            row.endpointOccurrenceId !== end.occurrenceId ||
            row.endpointPresentationId !== end.presentationId
          )
            fail(
              'qualifier-order',
              'Qualifier row order/end/occurrence binding is inconsistent.',
              '/projection/associations/qualifiers',
              'invalid-model',
              row.qualifier,
            );
          seen.add(key(row.qualifier));
          nativeQualifiers.push(copy(row.qualifier));
        }
        const id = 'decoration_' + b.presentationId + '_' + position + '_qualifier',
          labelId = id + '_text',
          rectangle = bounds(q.x, q.y, q.width, q.height);
        const box = record(id, 'UMLShape', {
          modelElement: [end.end],
          bounds: [rectangle],
          [owned]: [ref(labelId)],
          isIcon: [false],
        });
        const label = record(labelId, 'UMLLabel', {
          modelElement: nativeQualifiers,
          bounds: [rectangle],
          text: [
            q.lines
              .map((line) => {
                spend();
                return line;
              })
              .join('\n'),
          ],
          isIcon: [false],
        });
        roots.push(box);
        bindings.push({ ...base, kind: 'qualifier-box', diagram: box, element: copy(end.end) });
        for (const row of rows) {
          spend();
          bindings.push({
            ...base,
            kind: 'qualifier',
            diagram: label,
            element: copy(row.qualifier),
            presentationId: row.presentationId,
            rowIndex: row.rowIndex,
            memberKey: row.memberKey,
          });
        }
        handledQualifiers.add(slot);
      }
      const requested = b.ownershipDots && end.ownership?.dot === true;
      if (Boolean(dot) !== requested)
        fail(
          'dot-binding',
          'Measured dot presence disagrees with the selected native ownership binding.',
          '/layout/ownershipDots',
          'inconclusive',
          end.end,
        );
      if (dot) {
        if (
          dot.owner !== end.presentationId ||
          dot.qualified !== Boolean(q) ||
          end.ownership?.kind !== 'classifier' ||
          !model.has(key(end.ownership.owner))
        )
          fail(
            'dot-owner',
            'The measured dot does not match its native ownership/endpoint binding.',
            '/layout/ownershipDots',
            'invalid-model',
            end.end,
          );
        if (!(dot.diameter > 0))
          fail('size', 'Measured dot diameter must be positive.', '/layout/ownershipDots');
        const d = dot.diameter,
          id = 'decoration_' + b.presentationId + '_' + position + '_ownership',
          shape = record(id, 'UMLShape', {
            modelElement: [end.end],
            bounds: [bounds(dot.center.x - d / 2, dot.center.y - d / 2, d, d)],
            isIcon: [false],
          });
        roots.push(shape);
        bindings.push({
          ...base,
          kind: 'ownership-dot',
          diagram: shape,
          element: copy(end.end),
          owner: copy(end.ownership!.owner),
          qualified: dot.qualified,
        });
        handledDots.add(slot);
      }
    }
  }
  if (handledQualifiers.size !== qualifiers.size || handledDots.size !== dots.size)
    fail(
      'unmapped',
      'Some measured end decorations have no native binding.',
      '/layout/decorations',
      'unresolved-resource',
    );
  return immutableData({ elements, roots, bindings });
}
