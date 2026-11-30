import { graphCommentBody } from './xmi-comments.js';
import { memberLine } from '../members.js';
import type { DiagramEdge, DiagramNode, GraphDiagram, Member } from '../model.js';
import { packageVersion } from '../package-version.js';
import type { XmiContext } from './xmi-context.js';
import {
  inkstickXmiNamespace, legacyXmiUmlNamespace, xmiIdentity,
  type ClassXmiResult, type ObjectXmiResult, type XmiDialect,
} from './xmi-types.js';

interface LegacyDialect {
  packages: boolean;
  relationships: boolean;
  namespace: boolean;
  referencedGeneralization: boolean;
  participant: 'type' | 'participant';
}

// PlantUML “Support of XMI” (https://plantuml.com/xmi) documents the
// classifier-only, StarUML and ArgoUML selections. The script dialect adds
// a second participant attribute spelling for consumers of the XML.
const dialects: Record<XmiDialect, LegacyDialect> = {
  standard: { packages: false, relationships: false, namespace: false, referencedGeneralization: false, participant: 'type' },
  star: { packages: false, relationships: true, namespace: true, referencedGeneralization: false, participant: 'type' },
  argo: { packages: true, relationships: true, namespace: false, referencedGeneralization: true, participant: 'type' },
  script: { packages: true, relationships: true, namespace: false, referencedGeneralization: true, participant: 'participant' },
};

function semanticNode(node: DiagramNode) {
  const { style, ...value } = node;
  return value;
}

function semanticEdge(edge: DiagramEdge) {
  const { style, layout, ...value } = edge;
  return value;
}

function memberEntries(node: DiagramNode): { key: string; member: Member; operation: boolean }[] {
  return [
    ...node.attributes.map((member, index) => ({ key: 'attributes.' + index, member, operation: false })),
    ...node.operations.map((member, index) => ({ key: 'operations.' + index, member, operation: true })),
    ...node.body.map((value, index) => {
      const style = node.bodyPresentations?.[index];
      const member = style ? { name: value, ...style, display: style.display ?? value } : value;
      const operation = style?.displayKind === undefined
        ? ['enumeration', 'object'].includes(node.kind) && value.includes('(')
        : style.displayKind === 'method';
      return { key: 'body.' + index, member, operation };
    }),
  ];
}

type ClassCarrier = Pick<ClassXmiResult, 'family' | 'model' | 'serialization' | 'classifierCount' | 'relationshipCount'>
  | Pick<ObjectXmiResult, 'family' | 'model' | 'serialization' | 'classifierCount' | 'objectCount' | 'relationshipCount'>;
const explicitRelations = new Set([
  'association', 'directed-association', 'aggregation', 'composition', 'generalization', 'dependency', 'realization', 'link',
]);
const isClassifier = (node: DiagramNode) => node.kind !== 'package' && node.kind !== 'group' && node.kind !== 'note';
const asBoolean = (value: boolean | undefined) => value === undefined ? undefined : String(value);

/** UML 1.4 §§2.5.2.3, 2.5.2.5 and 2.5.2.10 define Association, AssociationEnd
 * and Classifier. These consumer projections keep legacy identities and
 * retain authored UML versions and opaque signatures in passive tags. */
export function serializeClassXmi(context: XmiContext<GraphDiagram>): ClassCarrier {
  const { model, dialect, options, source, diagnose, attrs, emit, plain } = context;
  const policy = dialects[dialect];
  const nodes = new Map(model.nodes.map(node => [node.id, node]));
  const indices = new Map(model.nodes.map((node, index) => [node.id, index]));
  const nodeId = (id: string) => xmiIdentity('node', id);
  const edgeId = (index: number) => xmiIdentity('edge', model.edges[index]!.id ?? '@' + index);
  const tag = (depth: number, data: unknown, path: string) => {
    emit(depth, '<UML:ModelElement.taggedValue>');
    emit(depth + 1, '<UML:TaggedValue' + attrs({ tag: 'inkstick', value: JSON.stringify(data) }, path) + '/>');
    emit(depth, '</UML:ModelElement.taggedValue>');
  };
  const feature = (node: DiagramNode, member: Member, key: string, operation: boolean, depth: number) => {
    const structured = typeof member === 'string' ? undefined : member;
    const path = `nodes.${indices.get(node.id)}.${key}`;
    const identity = xmiIdentity('member', node.id + '\0' + key);
    let name = plain(memberLine(member, operation).text);
    if (structured?.visibility) name = name.replace(/^[+\-#~]\s*/, '');
    const kind = operation ? 'Operation' : 'Attribute';
    emit(depth, '<UML:' + kind + attrs({
      'xmi.id': identity, name, visibility: structured?.visibility, isStatic: asBoolean(structured?.static),
      isAbstract: asBoolean(structured?.abstract), ownerScope: structured?.static ? 'classifier' : undefined,
    }, path) + '>');
    tag(depth + 1, { key, member }, path);
    emit(depth, '</UML:' + kind + '>');
  };

  const classifiers = model.nodes.filter(isClassifier);
  const admittedNode = (node: DiagramNode) => isClassifier(node) || (policy.packages && node.kind === 'package');
  diagnose('xmi-legacy-projection', 'umlVersion',
    `The ${dialect} dialect serializes a UML 1.4 class-view carrier (XMI 1.1), while the declared model remains UML ${model.umlVersion}.`,
    'Consumer dialect and source UML version are separate. Passive annotations retain original kinds/signatures; this is not a full UML metamodel migration.');
  if (model.type === 'object') diagnose('xmi-object-carrier', 'type',
    'Object views use legacy Class/Attribute carriers; canonical instances,slot values and links remain Object data.',
    'Read original kinds and values in tagged data/metadata. This is a display interchange carrier,not resolved UML InstanceSpecification or Link ownership. Map/JSON panels remain passive annotated display carriers.');
  if (classifiers.some(node => !['class', 'interface'].includes(node.kind))) diagnose('xmi-class-view', 'nodes',
    'Legacy consumer classifiers preserve enumeration/datatype/instance and mixed-view identities through annotated Class carriers.',
    'Read inkstick tagged values for the original kinds; full typed UML 2 interchange and instance/association ownership are separate capabilities.');
  if (classifiers.some(node => node.templateParameters?.length || node.ports.length) ||
      model.edges.some(edge => edge.sourceQualifiers?.length || edge.targetQualifiers?.length || edge.associationClass))
    diagnose('xmi-extended-model', 'nodes',
      'Templates, ports, qualifier keys and association-class bindings remain passive canonical data in this legacy class-view export.',
      'The legacy carrier does not resolve formal type/binding/end ownership; original data is retained in tagged values.');
  if (!policy.relationships && model.edges.length) diagnose('xmi-relations-omitted', 'edges',
    'The standard dialect exports classifiers and features without relationships.',
    'Choose star, argo or script for relationships. Canonical edges remain in the result and passive model annotations.');

  const packageOwner = (node: DiagramNode): string | undefined => {
    let parent = node.parent;
    while (parent) {
      const owner = nodes.get(parent)!;
      if (owner.kind === 'package') return parent;
      parent = owner.parent;
    }
    return undefined;
  };
  const children = new Map<string | undefined, DiagramNode[]>();
  for (const node of model.nodes.filter(admittedNode)) {
    const owner = policy.packages ? packageOwner(node) : undefined;
    const siblings = children.get(owner) ?? [];
    siblings.push(node);
    children.set(owner, siblings);
  }
  const visit = (node: DiagramNode, depth: number) => {
    const path = `nodes.${indices.get(node.id)}`;
    const packageNode = node.kind === 'package';
    const kind = packageNode ? 'Package' : 'Class';
    emit(depth, '<UML:' + kind + attrs({
      'xmi.id': nodeId(node.id), name: plain(node.label ?? node.id), visibility: node.visibility,
      ...(!packageNode && { isInterface: node.kind === 'interface' ? 'true' : undefined, isAbstract: asBoolean(node.abstract) }),
    }, path) + '>');
    tag(depth + 1, semanticNode(node), path);
    if (!packageNode) {
      emit(depth + 1, '<UML:Classifier.feature>');
      for (const entry of memberEntries(node))
        feature(node, entry.member, entry.key, model.type !== 'object' && entry.operation, depth + 2);
      emit(depth + 1, '</UML:Classifier.feature>');
    }
    const owned = children.get(node.id);
    if (owned?.length) {
      emit(depth + 1, '<UML:Namespace.ownedElement>');
      for (const child of owned) visit(child, depth + 2);
      emit(depth + 1, '</UML:Namespace.ownedElement>');
    }
    emit(depth, '</UML:' + kind + '>');
  };

  const packageIds = new Set(policy.packages
    ? model.nodes.filter(node => node.kind === 'package').map(node => nodeId(node.id)) : []);
  const reference = (depth: number, role: string, id: string, path: string) => {
    const kind = packageIds.has(id) ? 'Package' : 'Class';
    emit(depth, '<UML:' + role + '>');
    emit(depth + 1, '<UML:' + kind + attrs({ 'xmi.idref': id }, path) + '/>');
    emit(depth, '</UML:' + role + '>');
  };

  let relationshipCount = 0;
  const relation = (edge: DiagramEdge, index: number, depth: number) => {
    if (edge.kind === 'association-class-binding' || edge.kind === 'annotation') return;
    const path = `edges.${index}`;
    const owner = (id: string) => nodes.get(id) ?? nodes.get(id.slice(0, id.lastIndexOf('.')));
    const from = owner(edge.from);
    const to = owner(edge.to);
    if (!explicitRelations.has(edge.kind)) {
      diagnose('xmi-view-relation', path, 'This connection has no typed legacy class-relationship projection; it remains passive data.',
        'Read the canonical edge annotation; view connections do not become UML associations.');
      return;
    }
    if (!from || !to) {
      diagnose('xmi-endpoint', path, 'An endpoint has no exportable owner identity.', 'Use a declared classifier or owned port.', 'error');
      return;
    }
    if (!admittedNode(from) || !admittedNode(to)) {
      diagnose('xmi-view-relation', path, 'This relation involves a visual group or annotation; it remains passive data.',
        'Read the canonical model/edge tagged values for presentation-only connections.');
      return;
    }
    const identity = edgeId(index), source = nodeId(from.id), target = nodeId(to.id);
    const namespace = policy.namespace ? 'inkstick_model' : undefined;
    if (edge.kind === 'generalization') {
      emit(depth, '<UML:Generalization' + attrs({
        'xmi.id': identity, name: plain(edge.label ?? ''), namespace,
        ...(!policy.referencedGeneralization && { child: source, parent: target }),
      }, path) + '>');
      tag(depth + 1, semanticEdge(edge), path);
      if (policy.referencedGeneralization) {
        reference(depth + 1, 'Generalization.child', source, path);
        reference(depth + 1, 'Generalization.parent', target, path);
      }
      emit(depth, '</UML:Generalization>');
    } else if (edge.kind === 'dependency' || edge.kind === 'realization') {
      const kind = edge.kind === 'realization' ? 'Abstraction' : 'Dependency';
      emit(depth, '<UML:' + kind + attrs({ 'xmi.id': identity, name: edge.label ? plain(edge.label) : undefined, namespace }, path) + '>');
      tag(depth + 1, semanticEdge(edge), path);
      reference(depth + 1, 'Dependency.client', source, path);
      reference(depth + 1, 'Dependency.supplier', target, path);
      if (edge.kind === 'realization') {
        emit(depth + 1, '<UML:ModelElement.stereotype>');
        emit(depth + 2, '<UML:Stereotype' + attrs({ 'xmi.idref': 'inkstick_realize' }, path) + '/>');
        emit(depth + 1, '</UML:ModelElement.stereotype>');
      }
      emit(depth, '</UML:' + kind + '>');
    } else {
      emit(depth, '<UML:Association' + attrs({ 'xmi.id': identity, name: edge.label ? plain(edge.label) : undefined, namespace }, path) + '>');
      tag(depth + 1, semanticEdge(edge), path);
      emit(depth + 1, '<UML:Association.connection>');
      for (const [end, participant, role, multiplicity] of [
        ['source', source, edge.sourceRole, edge.sourceMultiplicity],
        ['target', target, edge.targetRole, edge.targetMultiplicity],
      ] as const) {
        const navigable = edge.navigation === 'both' || edge.navigation === end ||
          (end === 'target' && edge.kind === 'directed-association' && edge.navigation === undefined);
        const aggregation = end === 'source'
          ? edge.kind === 'composition' ? 'composite' : edge.kind === 'aggregation' ? 'aggregate' : undefined : undefined;
        emit(depth + 2, '<UML:AssociationEnd' + attrs({
          'xmi.id': identity + '_' + end, association: identity, [policy.participant]: participant,
          name: role, multiplicity, aggregation, isNavigable: String(navigable),
        }, path) + '>');
        if (policy.participant === 'type') emit(depth + 3, '<UML:AssociationEnd.participant/>');
        emit(depth + 2, '</UML:AssociationEnd>');
      }
      emit(depth + 1, '</UML:Association.connection>');
      emit(depth, '</UML:Association>');
    }
    relationshipCount++;
  };

  emit(0, '<?xml version="1.0" encoding="UTF-8"?>');
  emit(0, '<XMI' + attrs({ 'xmi.version': '1.1', 'xmlns:UML': legacyXmiUmlNamespace, 'xmlns:ink': inkstickXmiNamespace }, '$') + '>');
  emit(1, '<XMI.header>');
  emit(2, '<XMI.documentation>');
  emit(3, '<XMI.exporter>Inkstick</XMI.exporter>');
  emit(3, '<XMI.exporterVersion>' + packageVersion + '</XMI.exporterVersion>');
  emit(2, '</XMI.documentation>');
  emit(2, '<XMI.metamodel xmi.name="UML" xmi.version="1.4"/>');
  emit(1, '</XMI.header>');
  emit(1, '<XMI.content>');
  emit(2, '<UML:Model' + attrs({ 'xmi.id': 'inkstick_model', name: model.title ? plain(model.title) : 'Inkstick' }, '$') + '>');
  tag(3, {
    version: 1, umlVersion: model.umlVersion, dialect, title: model.title, description: model.description,
    omittedNodes: model.nodes.filter(node => !admittedNode(node)).map(semanticNode), edges: model.edges.map(semanticEdge),
  }, '$');
  emit(3, '<UML:Namespace.ownedElement>');
  for (const node of children.get(undefined) ?? []) visit(node, 4);
  if (policy.relationships) {
    if (model.edges.some(edge => edge.kind === 'realization'))
      emit(4, '<UML:Stereotype xmi.id="inkstick_realize" name="realize" baseClass="Abstraction"/>');
    model.edges.forEach((edge, index) => relation(edge, index, 4));
  }
  // UML 1.4 §2.5.2.11. Comments have their own carrier; drawing tethers
  // remain in the passive snapshot for these Class/Object dialects.
  // https://www.omg.org/spec/UML/1.4/PDF
  for (const note of model.nodes.filter(node => node.kind === 'note')) {
    const path = 'nodes.' + indices.get(note.id);
    emit(4, '<UML:Comment' + attrs({
      'xmi.id': nodeId(note.id), body: graphCommentBody(model, note),
    }, path) + '>');
    tag(5, semanticNode(note), path);
    emit(4, '</UML:Comment>');
  }
  emit(3, '</UML:Namespace.ownedElement>');
  emit(2, '</UML:Model>');
  emit(1, '</XMI.content>');
  if (options.metadata) {
    emit(1, '<XMI.extensions xmi.extender="Inkstick">');
    emit(2, '<ink:metadata' + attrs({ model: JSON.stringify(model), source }, '$') + '/>');
    emit(1, '</XMI.extensions>');
  }
  emit(0, '</XMI>');
  const common = {
    serialization: { xmiVersion: '1.1' as const, umlVersion: '1.4' as const },
    model, classifierCount: classifiers.length, relationshipCount,
  };
  return model.type === 'object'
    ? { ...common, family: 'object', objectCount: classifiers.filter(node => node.kind === 'object').length }
    : { ...common, family: 'class' };
}
