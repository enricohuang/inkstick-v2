import type { DiagramEdge, DiagramNode, GraphDiagram } from '../model.js';
import { graphCommentBody, graphCommentTethers } from './xmi-comments.js';
import type { XmiContext } from './xmi-context.js';
import { planStructuralXmi, type StructuralRelationship } from './xmi-structural-plan.js';
import {
  inkstickXmiNamespace, legacyXmiUmlNamespace, modernXmiNamespace, modernXmiUmlNamespace, xmiIdentity,
  type StructuralXmiFamily, type StructuralXmiResult,
} from './xmi-types.js';

const nodeId = (id: string) => xmiIdentity('node', id);
const edgeId = (edge: DiagramEdge, index: number) => xmiIdentity('edge', edge.id ?? '@' + index);
function nodeData(node: DiagramNode) {
  const { style, ...data } = node;
  return data;
}
function edgeData(edge: DiagramEdge) {
  const { style, layout, ...data } = edge;
  return data;
}
type Carrier = Omit<StructuralXmiResult, 'xml' | 'format' | 'mimeType' | 'diagnostics' | 'dialect'>;

export function serializeStructuralXmi(context: XmiContext<GraphDiagram>): Carrier {
  const { model, dialect, options, source, diagnose, plain, attrs, emit } = context;
  const legacy = dialect === 'argo';
  const plan = planStructuralXmi(context);
  if (!plan.entities.length) diagnose('xmi-structural-empty', 'nodes', 'This structural diagram has no exportable semantic entity.',
    'Declare a classifier or Package; annotations and visual groups alone do not form a structural XMI model.', 'error');
  diagnose('xmi-structural-projection', 'umlVersion',
    `The ${dialect} structural carrier uses ${legacy ? 'XMI 1.1 / UML 1.4' : 'XMI 2.1 / UML 2.4.1'} while the declared model remains UML ${model.umlVersion}.`,
    'Source profile and consumer serialization are independent. Selected typed identities and passive annotations do not prove complete metamodel or application-import conformance.');

  const element = (role: string, kind: string) => legacy ? 'UML:' + kind : role;
  const start = (depth: number, role: string, kind: string, fields: Record<string, string | undefined>, path: string) =>
    emit(depth, '<' + element(role, kind) + attrs(legacy ? fields : { 'xmi:type': 'uml:' + kind, ...fields }, path) + '>');
  const end = (depth: number, role: string, kind: string) => emit(depth, '</' + element(role, kind) + '>');
  const identity = (id: string) => ({ [legacy ? 'xmi.id' : 'xmi:id']: id });
  const annotate = (depth: number, value: unknown, path: string) => {
    if (legacy) {
      emit(depth, '<UML:ModelElement.taggedValue>');
      emit(depth + 1, '<UML:TaggedValue' + attrs({ tag: 'inkstick', value: JSON.stringify(value) }, path) + '/>');
      emit(depth, '</UML:ModelElement.taggedValue>');
    } else {
      emit(depth, '<xmi:Extension extender="Inkstick">');
      emit(depth + 1, '<ink:data' + attrs({ value: JSON.stringify(value) }, path) + '/>');
      emit(depth, '</xmi:Extension>');
    }
  };
  const reference = (depth: number, role: string, id: string, path: string) => {
    emit(depth, '<UML:' + role + '>');
    emit(depth + 1, '<UML:' + plan.byId.get(id)!.kind + attrs({ 'xmi.idref': nodeId(id) }, path) + '/>');
    emit(depth, '</UML:' + role + '>');
  };

  const associationEnds = (edge: DiagramEdge, id: string, path: string, depth: number) => {
    if (legacy) emit(depth + 1, '<UML:Association.connection>');
    for (const [side, participant, role, multiplicity] of [
      ['source', nodeId(edge.from), edge.sourceRole, edge.sourceMultiplicity],
      ['target', nodeId(edge.to), edge.targetRole, edge.targetMultiplicity],
    ] as const) {
      const multiplicityPath = path + '.' + side + 'Multiplicity';
      const aggregation = side !== 'source' ? undefined : edge.kind === 'composition' ? 'composite'
        : edge.kind === 'aggregation' ? legacy ? 'aggregate' : 'shared' : undefined;
      const endDepth = depth + (legacy ? 2 : 1);
      const kind = legacy ? 'AssociationEnd' : 'Property';
      const endId = id + '_' + side;
      start(endDepth, 'ownedEnd', kind, {
        ...identity(endId), name: role, type: legacy ? undefined : participant,
        participant: legacy ? participant : undefined, association: id, aggregation,
        isNavigable: legacy ? String(navigable(edge, side)) : undefined,
      }, path);
      if (multiplicity !== undefined) writeMultiplicity(context, legacy, endDepth, endId, multiplicityPath, multiplicity);
      end(endDepth, 'ownedEnd', kind);
    }
    if (legacy) emit(depth + 1, '</UML:Association.connection>');
  };
  const relationship = ({ edge, index, kind, role }: StructuralRelationship, depth: number) => {
    const path = 'edges.' + index;
    const id = edgeId(edge, index), source = nodeId(edge.from), target = nodeId(edge.to);
    const fields = { ...identity(id), name: edge.label ? plain(edge.label) : undefined,
      ...relationshipAttributes(kind, legacy, edge, id, source, target) };
    start(depth, role, kind, fields, path);
    annotate(depth + 1, edgeData(edge), path);
    if (legacy && ['Dependency', 'Abstraction', 'Permission'].includes(kind)) {
      reference(depth + 1, 'Dependency.client', edge.from, path);
      reference(depth + 1, 'Dependency.supplier', edge.to, path);
      if (kind !== 'Dependency') {
        emit(depth + 1, '<UML:ModelElement.stereotype>');
        emit(depth + 2, '<UML:Stereotype' + attrs({ 'xmi.idref': 'inkstick_' + (kind === 'Abstraction' ? 'realize' : 'import') }, path) + '/>');
        emit(depth + 1, '</UML:ModelElement.stereotype>');
      }
    }
    if (kind === 'Association') associationEnds(edge, id, path, depth);
    end(depth, role, kind);
  };
  const legacyBindings = (id: string, depth: number) => {
    for (const { edge, index, kind } of plan.bindings) {
      const path = 'edges.' + index;
      if (kind === 'deployment') {
        if (edge.from === id) reference(depth, 'Component.deploymentLocation', edge.to, path);
        if (edge.to === id) reference(depth, 'Node.deployedComponent', edge.from, path);
      } else if (kind === 'implementation' && edge.to === id) {
        reference(depth, 'Component.implementation', edge.from, path);
      } else if (kind === 'residence' && edge.to === id) {
        emit(depth, '<UML:Component.residentElement>');
        emit(depth + 1, '<UML:ElementResidence' + attrs({
          'xmi.id': edgeId(edge, index), visibility: edge.implementationBinding!.visibility ?? 'public',
          resident: nodeId(edge.from), container: nodeId(edge.to),
        }, path) + '/>');
        emit(depth, '</UML:Component.residentElement>');
      }
    }
  };
  const children = new Map<string | undefined, typeof plan.entities>();
  const tethers = graphCommentTethers(model, plan.notes);
  const indices = new Map(model.nodes.map((node, index) => [node.id, index]));
  const availableTargets = new Set([...plan.byId.keys(), ...plan.notes.map(note => note.id)]);
  const relationsById = new Map(plan.relationships.flatMap(row => row.edge.id ? [[row.edge.id, edgeId(row.edge, row.index)] as const] : []));
  const bindingsById = new Map(plan.bindings.flatMap(row => row.edge.id ? [[row.edge.id, nodeId(row.edge.to)] as const] : []));
  const comments = (depth: number) => {
    for (const note of plan.notes) {
      const path = 'nodes.' + indices.get(note.id);
      const refs = [...(tethers.get(note.id) ?? [])].flatMap(target => {
        if (availableTargets.has(target)) return [nodeId(target)];
        diagnose('xmi-structural-comment-target', path, 'This note target has no typed identity in the structural carrier.',
          'The exact annotation remains in tagged data. Visual groups and unresolved ports do not become Classifiers.');
        return [];
      });
      const attachment = note.attachment;
      if (attachment && 'edge' in attachment) {
        const reference = relationsById.get(attachment.edge);
        const legacyBinding = bindingsById.get(attachment.edge);
        if (reference) refs.push(reference);
        else if (legacyBinding) {
          refs.push(legacyBinding);
          diagnose('xmi-implementation-comment-target', path, 'This Comment resolves to the containing Component or Node.',
            'The underlying legacy binding has no separate ModelElement identity. The exact edge attachment remains in tagged data.');
        } else diagnose('xmi-structural-comment-target', path, 'This note references a relationship without an emitted typed carrier.',
          'The original edge attachment remains in tagged data.');
      }
      const body = graphCommentBody(model, note);
      // UML 2.4.1 Superstructure §7.3.9 and UML 1.4 §2.5.2.11.
      // The owning Model supplies the Comment identity. Each tether adds
      // a reference to an already emitted Element, with no Association.
      // https://www.omg.org/spec/UML/2.4.1/Superstructure/PDF
      // https://www.omg.org/spec/UML/1.4/PDF
      start(depth, 'ownedComment', 'Comment', {
        ...identity(nodeId(note.id)), body: legacy ? body : undefined,
        annotatedElement: refs.join(' ') || undefined,
      }, path);
      annotate(depth + 1, nodeData(note), path);
      if (!legacy) emit(depth + 1, '<body>' + context.writer.escape(body, path) + '</body>');
      end(depth, 'ownedComment', 'Comment');
    }
  };
  const ownedRelations = new Map<string | undefined, StructuralRelationship[]>();
  for (const row of plan.entities) {
    const siblings = children.get(row.owner) ?? [];
    siblings.push(row);
    children.set(row.owner, siblings);
  }
  for (const row of plan.relationships) {
    const siblings = ownedRelations.get(row.owner) ?? [];
    siblings.push(row);
    ownedRelations.set(row.owner, siblings);
  }
  const visit = (owner: string | undefined, depth: number) => {
    for (const { node, index, kind, role } of children.get(owner) ?? []) {
      const path = 'nodes.' + index;
      start(depth, role, kind, {
        ...identity(nodeId(node.id)), name: plain(node.label ?? node.id), visibility: node.visibility,
        isAbstract: ['Package', 'Object'].includes(kind) || node.abstract === undefined ? undefined : String(node.abstract),
      }, path);
      annotate(depth + 1, nodeData(node), path);
      if (legacy) {
        legacyBindings(node.id, depth + 1);
        if (children.has(node.id)) {
          emit(depth + 1, '<UML:Namespace.ownedElement>');
          visit(node.id, depth + 2);
          emit(depth + 1, '</UML:Namespace.ownedElement>');
        }
      } else {
        visit(node.id, depth + 1);
        for (const row of ownedRelations.get(node.id) ?? []) relationship(row, depth + 1);
      }
      end(depth, role, kind);
    }
  };

  const title = plain(model.title || 'Inkstick');
  const snapshot = {
    version: model.version, umlVersion: model.umlVersion, type: model.type,
    nodes: model.nodes.map(nodeData), edges: model.edges.map(edgeData),
  };
  emit(0, '<?xml version="1.0" encoding="UTF-8"?>');
  if (legacy) {
    emit(0, '<XMI' + attrs({ 'xmi.version': '1.1', 'xmlns:UML': legacyXmiUmlNamespace, 'xmlns:ink': inkstickXmiNamespace }, '$') + '>');
    emit(1, '<XMI.header>');
    emit(2, '<XMI.metamodel xmi.name="UML" xmi.version="1.4"/>');
    emit(1, '</XMI.header>');
    emit(1, '<XMI.content>');
    emit(2, '<UML:Model xmi.id="inkstick_model"' + attrs({ name: title }, '$') + '>');
    annotate(3, snapshot, '$');
    emit(3, '<UML:Namespace.ownedElement>');
    for (const [kind, name] of [['Abstraction', 'realize'], ['Permission', 'import']]) {
      if (plan.relationships.some(row => row.kind === kind)) emit(4, '<UML:Stereotype' +
        attrs({ 'xmi.id': 'inkstick_' + name, name, baseClass: kind }, '$') + '/>');
    }
    visit(undefined, 4);
    for (const row of plan.relationships) relationship(row, 4);
    comments(4);
    emit(3, '</UML:Namespace.ownedElement>');
    emit(2, '</UML:Model>');
    emit(1, '</XMI.content>');
    if (options.metadata) {
      emit(1, '<XMI.extensions xmi.extender="Inkstick">');
      emit(2, '<ink:metadata' + attrs({ model: JSON.stringify(model), source }, '$') + '/>');
      emit(1, '</XMI.extensions>');
    }
    emit(0, '</XMI>');
  } else {
    emit(0, '<uml:Model' + attrs({
      'xmlns:uml': modernXmiUmlNamespace, 'xmlns:xmi': modernXmiNamespace, 'xmlns:ink': inkstickXmiNamespace,
      'xmi:version': '2.1', 'xmi:id': 'inkstick_model', name: title,
    }, '$') + '>');
    annotate(1, snapshot, '$');
    visit(undefined, 1);
    for (const row of ownedRelations.get(undefined) ?? []) relationship(row, 1);
    comments(1);
    if (options.metadata) {
      emit(1, '<xmi:Extension extender="Inkstick">');
      emit(2, '<ink:metadata' + attrs({ model: JSON.stringify(model), source }, '$') + '/>');
      emit(1, '</xmi:Extension>');
    }
    emit(0, '</uml:Model>');
  }
  const packageCount = plan.entities.filter(row => row.kind === 'Package').length;
  return {
    family: model.type as StructuralXmiFamily, model,
    serialization: legacy ? { xmiVersion: '1.1', umlVersion: '1.4' } : { xmiVersion: '2.1', umlVersion: '2.4.1' },
    entityCount: plan.entities.length,
    classifierCount: plan.entities.filter(row => row.kind !== 'Package' && row.kind !== 'Object').length,
    packageCount, relationshipCount: plan.relationships.length + plan.bindings.length, commentCount: plan.notes.length,
  };
}

function navigable(edge: DiagramEdge, side: 'source' | 'target') {
  return edge.navigation === 'both' || edge.navigation === side ||
    (side === 'target' && edge.kind === 'directed-association' && edge.navigation === undefined);
}

function relationshipAttributes(kind: string, legacy: boolean, edge: DiagramEdge, id: string, source: string, target: string): Record<string, string | undefined> {
  switch (kind) {
    case 'Generalization': return legacy ? { child: source, parent: target } : { specific: source, general: target };
    case 'Include': return legacy ? { base: source, addition: target } : { includingCase: source, addition: target };
    case 'PackageImport': return { importingNamespace: source, importedPackage: target, visibility: 'public' };
    case 'PackageMerge': return { receivingPackage: source, mergedPackage: target };
    case 'InterfaceRealization': return { client: source, supplier: target, implementingClassifier: source, contract: target };
    // UML 2.5.1 §§19.5.4.4 and 19.5.9.4. The drawing points from the
    // deployed unit to its location. The native Deployment client is
    // the location, while a Manifestation client is the Artifact itself.
    case 'Deployment': return { client: target, supplier: source, location: target, deployedArtifact: source };
    case 'Manifestation': return { client: source, supplier: target, utilizedElement: target };
    case 'Dependency':
    case 'Realization': return legacy ? {} : { client: source, supplier: target };
    case 'Association': {
      if (legacy) return {};
      const ends = ['source', 'target'] as const;
      return {
        memberEnd: ends.map(side => id + '_' + side).join(' '),
        navigableOwnedEnd: ends.filter(side => navigable(edge, side)).map(side => id + '_' + side).join(' ') || undefined,
      };
    }
    default: return {};
  }
}

function writeMultiplicity(
  context: XmiContext<GraphDiagram>, legacy: boolean, depth: number, id: string, path: string, value: string,
): void {
  const { attrs, emit, diagnose } = context;
  const match = /^(\d+)(?:\.\.(\d+|\*))?$/.exec(value);
  const lower = value === '*' ? '0' : match?.[1];
  const upper = value === '*' ? '*' : match?.[2] ?? match?.[1];
  const max = 2147483647n;
  if (lower === undefined || upper === undefined || BigInt(lower) > max ||
      (upper !== '*' && (BigInt(upper) > max || BigInt(upper) < BigInt(lower)))) {
    diagnose('xmi-structural-multiplicity', path, 'This literal multiplicity has no selected numeric range mapping; it remains annotated.',
      'Use a nonnegative 32-bit integer, ordered n..m/n..* range or * for typed bounds.');
    return;
  }
  if (legacy) {
    emit(depth + 1, '<UML:AssociationEnd.multiplicity>');
    emit(depth + 2, '<UML:Multiplicity>');
    emit(depth + 3, '<UML:Multiplicity.range>');
    emit(depth + 4, '<UML:MultiplicityRange' + attrs({ lower, upper: upper === '*' ? '-1' : upper }, path) + '/>');
    emit(depth + 3, '</UML:Multiplicity.range>');
    emit(depth + 2, '</UML:Multiplicity>');
    emit(depth + 1, '</UML:AssociationEnd.multiplicity>');
  } else {
    emit(depth + 1, '<lowerValue' + attrs({ 'xmi:type': 'uml:LiteralInteger', 'xmi:id': id + '_lower', value: lower }, path) + '/>');
    emit(depth + 1, '<upperValue' + attrs({ 'xmi:type': 'uml:LiteralUnlimitedNatural', 'xmi:id': id + '_upper', value: upper }, path) + '/>');
  }
}
