import { GraphBuilder } from '../builder.js';
import { validate, validateSource } from '../compile.js';
import { DiagramError, type Diagnostic } from '../diagnostics.js';
import type { DiagramEdge, DiagramNode, GraphDiagram } from '../model.js';
import { isStateFrame } from '../registry.js';
import { inspectStatechart, portableScxmlEvent } from './scxml-statechart.js';
import { XmlWriter } from './xml.js';

export const scxmlProfiles = ['diagram', 'statechart'] as const;
export type ScxmlProfile = (typeof scxmlProfiles)[number];

export const scxmlNamespace = 'http://www.w3.org/2005/07/scxml';
export const inkstickScxmlNamespace = 'urn:inkstick:scxml:1';
export const maxScxmlBytes = 16_000_000;
export const maxScxmlDepth = 256;

export interface ScxmlOptions {
  profile?: ScxmlProfile;
  metadata?: boolean;
}

export interface ScxmlResult {
  xml: string;
  format: 'scxml';
  mimeType: 'application/scxml+xml';
  profile: ScxmlProfile;
  model: GraphDiagram;
  diagnostics: Diagnostic[];
  stateCount: number;
  transitionCount: number;
}

type StateOwner = string | undefined;
type TransitionRow = { edge: DiagramEdge; index: number };
const graphOnlyKinds = new Set([
  'initial', 'final', 'history', 'deep-history', 'choice', 'junction', 'fork', 'join',
  'entry-point', 'exit-point', 'terminate',
]);

function transitionCaption(edge: DiagramEdge): string {
  return [
    edge.trigger, edge.label,
    edge.guard === undefined ? undefined : '[' + edge.guard + ']',
    edge.effect === undefined ? undefined : '/ ' + edge.effect,
  ].filter(value => value !== undefined && value !== '').join(' ');
}

function describeNode(node: DiagramNode) {
  return {
    kind: node.kind, label: node.label, qualifiedName: node.qualifiedName,
    stereotype: node.stereotype, stereotypes: node.stereotypes, container: node.container,
    body: node.body, attributes: node.attributes, operations: node.operations, constraints: node.constraints,
  };
}

function describeTransition(edge: DiagramEdge) {
  return {
    id: edge.id, from: edge.from, to: edge.to, kind: edge.kind, label: edge.label,
    trigger: edge.trigger, guard: edge.guard, effect: edge.effect,
    sourceHistory: edge.sourceHistory, targetHistory: edge.targetHistory,
  };
}

/**
 * W3C SCXML 1.0 §§3.2–3.5 define the XML containers and transition roles.
 * The diagram profile preserves UML captions and vertices as passive data.
 * https://www.w3.org/TR/2015/REC-scxml-20150901/
 */
export function exportScxml(input: unknown, options: ScxmlOptions = {}): ScxmlResult {
  const profile = options.profile ?? 'diagram';
  if (!scxmlProfiles.includes(profile)) throw new RangeError('SCXML profile must be diagram or statechart.');
  if (options.metadata !== undefined && typeof options.metadata !== 'boolean')
    throw new RangeError('SCXML metadata must be a boolean.');

  const statechart = profile === 'statechart';
  const source = typeof input === 'string' ? validateSource(input) : undefined;
  const checked = source?.result ?? validate(input instanceof GraphBuilder ? input.build() : input);
  if (!checked.ok || !checked.diagram) throw new DiagramError(checked.diagnostics);
  const makeDiagnostic = (code: string, path: string, message: string, hint: string, severity: 'error' | 'warning'): Diagnostic =>
    ({ severity, code, path, message, hint });
  const combined = (extra: Diagnostic[]) => [
    ...checked.diagnostics, ...(source ? source.locate(extra) : extra),
  ];
  const reject = (code: string, path: string, message: string, hint: string): never => {
    throw new DiagramError(combined([makeDiagnostic(code, path, message, hint, 'error')]));
  };
  const model = checked.diagram;
  if (model.type !== 'state') return reject(
    'scxml-family', 'type', 'SCXML exports require a state diagram.',
    'Use SVG/PNG/PDF/text for another family, or author a state diagram.',
  );
  const diagram: GraphDiagram = model;
  // SCXML 1.0 §§3.3–3.5 enumerate executable state and transition
  // elements. Diagram Comments and their tethers use Inkstick extension
  // data on the root in both profiles.
  // https://www.w3.org/TR/2015/REC-scxml-20150901/
  const notes = diagram.nodes.filter(node => node.kind === 'note' || isStateFrame(node));
  const vertices = diagram.nodes.filter(node => node.kind !== 'note' && !isStateFrame(node));
  if (!vertices.length) return reject(
    'scxml-empty', 'nodes', 'SCXML requires at least one state vertex.',
    'Add a state; annotations and page metadata alone do not define a state machine.',
  );

  const nodes = new Map(diagram.nodes.map(node => [node.id, node]));
  const positions = new Map(diagram.nodes.map((node, index) => [node.id, index]));
  const path = (node: DiagramNode) => 'nodes.' + positions.get(node.id);
  const parent = (node: DiagramNode) => {
    let owner = node.parent;
    while (owner && isStateFrame(nodes.get(owner)!)) owner = nodes.get(owner)!.parent;
    return owner;
  };
  const children = new Map<StateOwner, DiagramNode[]>();
  const initials = new Map<StateOwner, DiagramNode>();
  const outgoing = new Map<string, TransitionRow[]>();
  for (const node of vertices) {
    const owner = parent(node);
    const siblings = children.get(owner) ?? [];
    children.set(owner, siblings);
    siblings.push(node);
    if (node.kind === 'initial' && !initials.has(owner)) initials.set(owner, node);
  }
  const parallel = (node: DiagramNode) => node.kind === 'state' &&
    (node.regionLayout !== undefined || (children.get(node.id) ?? []).filter(child => child.kind === 'region').length > 1);
  const warnings: Diagnostic[] = [];
  const warn = (code: string, path: string, message: string, hint: string) =>
    warnings.push(makeDiagnostic(code, path, message, hint, 'warning'));

  if (!statechart) for (const node of vertices) {
    if (node.kind === 'state' && node.container && !children.has(node.id)) warn(
      'scxml-empty-composite', path(node) + '.container',
      'An explicit empty UML composite has no compound SCXML state representation.',
      'Its scope intent is retained in ink:node annotations. Add a child State for executable statechart structure.',
    );
  }
  const hasOpaqueContent = vertices.some(node => graphOnlyKinds.has(node.kind) ||
    node.body.length || node.attributes.length || node.operations.length || node.constraints.length);
  if (!statechart && (hasOpaqueContent || diagram.edges.some(edge => edge.guard !== undefined || edge.effect !== undefined)))
    warn('scxml-diagram-only', '$', 'The diagram profile preserves UML graph data; it does not compile UML execution semantics.',
      'Use profile statechart for a verified event-only structural mapping. Opaque captions and special vertices remain annotated.');

  const transitions: TransitionRow[] = [];
  const historyDiagnostics: Diagnostic[] = [];
  for (const [index, edge] of diagram.edges.entries()) {
    if (edge.kind !== 'transition') continue;
    transitions.push({ edge, index });
    // SCXML 1.0 §3.10.2 requires an explicit default configuration.
    // Inkstick's diagram profile records an unresolved selector as data.
    // https://www.w3.org/TR/2015/REC-scxml-20150901/
    for (const field of ['sourceHistory', 'targetHistory'] as const) if (edge[field]) {
      historyDiagnostics.push(makeDiagnostic('scxml-composite-history', 'edges.' + index + '.' + field,
        'This composite History selector has no resolved Region restoration configuration.',
        'Use owned Region history vertices and explicit defaults for executable export. The diagram profile retains the selector as passive data.',
        statechart ? 'error' : 'warning'));
    }
    const rows = outgoing.get(edge.from) ?? [];
    outgoing.set(edge.from, rows);
    rows.push({ edge, index });
    const caption = transitionCaption(edge);
    if (!statechart && caption && !portableScxmlEvent(caption)) warn(
      'scxml-opaque-event', 'edges.' + index,
      'The graph caption is preserved as event text but is outside the portable SCXML event-name grammar.',
      'This graph profile can fail SCXML event schema validation. Use statechart with literal trigger names for a structural statechart export.',
    );
  }

  if (statechart) {
    const errors = [...historyDiagnostics, ...inspectStatechart({ vertices, transitions, outgoing, children, parent, path, parallel })];
    if (errors.length) throw new DiagramError(combined(errors));
  } else warnings.push(...historyDiagnostics);

  const initialFor = (owner: StateOwner) => {
    const initial = initials.get(owner);
    return initial && (statechart ? outgoing.get(initial.id)?.[0]?.edge.to : initial.id);
  };
  const initialAnnotation = (owner: StateOwner) => {
    const initial = statechart ? initials.get(owner) : undefined;
    return initial ? JSON.stringify({
      node: describeNode(initial), id: initial.id, edge: outgoing.get(initial.id)?.[0]?.edge,
    }) : undefined;
  };
  const writer = new XmlWriter({
    format: 'SCXML', maxBytes: maxScxmlBytes, maxDepth: maxScxmlDepth,
    invalid: at => reject('scxml-xml-character', at,
      'This display value contains a character forbidden by XML 1.0.',
      'Remove the control/unpaired surrogate before exporting XML.'),
  });
  function visit(node: DiagramNode, depth: number) {
    if (statechart && node.kind === 'initial') return;
    const history = statechart && (node.kind === 'history' || node.kind === 'deep-history');
    const tag = parallel(node) ? 'parallel' : history ? 'history'
      : statechart && node.kind === 'final' ? 'final' : 'state';
    const rows = outgoing.get(node.id) ?? [];
    const nested = (children.get(node.id) ?? []).filter(child => !statechart || child.kind !== 'initial');
    const attrs = writer.attributes({
      id: node.id, initial: tag === 'state' ? initialFor(node.id) : undefined,
      type: history ? node.kind === 'deep-history' ? 'deep' : 'shallow' : undefined,
      'ink:node': JSON.stringify(describeNode(node)), 'ink:initial': initialAnnotation(node.id),
    }, path(node));
    if (!rows.length && !nested.length) {
      writer.emit(depth, '<' + tag + attrs + '/>');
      return;
    }
    writer.emit(depth, '<' + tag + attrs + '>');
    for (const { edge, index } of rows) {
      const event = statechart ? history ? undefined : edge.trigger : transitionCaption(edge) || undefined;
      const attrs = writer.attributes({
        target: edge.to, event,
        'ink:edge': JSON.stringify(describeTransition(edge)),
      }, 'edges.' + index);
      writer.emit(depth + 1, '<transition' + attrs + '/>');
    }
    for (const child of nested) visit(child, depth + 1);
    writer.emit(depth, '</' + tag + '>');
  }

  const annotations = diagram.edges.filter(edge => edge.kind === 'annotation' || edge.kind === 'view-connection');
  writer.emit(0, '<?xml version="1.0" encoding="UTF-8"?>');
  writer.emit(0, '<scxml' + writer.attributes({
    xmlns: scxmlNamespace, 'xmlns:ink': inkstickScxmlNamespace, version: '1.0', datamodel: 'null',
    initial: initialFor(undefined), 'ink:profile': profile, 'ink:umlVersion': diagram.umlVersion,
    'ink:title': diagram.title || undefined,
    'ink:notes': notes.length ? JSON.stringify(notes) : undefined,
    'ink:annotations': annotations.length ? JSON.stringify(annotations) : undefined,
    'ink:initial': initialAnnotation(undefined),
    'ink:model': options.metadata ? JSON.stringify(diagram) : undefined,
    'ink:source': options.metadata && typeof input === 'string' ? input : undefined,
  }, '$') + '>');
  for (const node of children.get(undefined) ?? []) visit(node, 1);
  writer.emit(0, '</scxml>');
  return {
    xml: writer.toString(), format: 'scxml', mimeType: 'application/scxml+xml', profile,
    model: structuredClone(diagram), diagnostics: combined(warnings),
    stateCount: statechart ? vertices.filter(node => node.kind !== 'initial').length : vertices.length,
    transitionCount: transitions.length,
  };
}
