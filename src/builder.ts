import type { GraphLayoutEngine } from './layout-engines.js';
import type { z } from 'zod';
import {
  MessageSchema, type ConditionalChain, type FlowAnchor, type FlowJump, type DescriptionShape, type DiagramOptions, type EdgeOptions, type ViewConnectionOptions, type GraphDiagram, type GraphInput, type MainframeOptions,
  type ExternalMessageEndpoint, type GraphType, type MapEntry, type MessageEndpoint,
  type SequenceEvent, type NodeKind, type NodeOptions, type PageBorder, type ParticipantSchema,
  type SequenceDiagram, type SequenceDividerOptions, type SequenceDuration, type SequenceInput, type SequenceFrameOptions, type SequenceGroupOptions, type SequenceNoteOptions, type SequenceNumberingEvent, type SequenceOperand,
  type SequenceReferenceOptions, type Style,
  type TimingDiagram, type TimingInput, type TimingPoint, type Visibility, type ViewRuleSchema,
} from './model.js';
import { classifierNotationDefinitions, type ClassifierNotation } from './classifier-notations.js';
import type { ClassifierSymbol } from './classifier-symbols.js';
import type { StateSymbol } from './state-symbols.js';
import { defaultRelation } from './registry.js';
import { descriptionShapeDefinitions } from './description-shapes.js';
import { jsonData } from './json-data.js';
import { lowerLegacyImplementationPlacement } from './implementation-policy.js';
import { parseModel } from './validate.js';

/** Collect authored model data and apply the same defaults and checks as JSON. */
export class GraphBuilder {
  private parent?: string;
  private readonly data: GraphInput & Required<Pick<GraphInput, 'edges'>>;

  constructor(type: GraphType, options: DiagramOptions = {}) {
    this.data = { ...options, type, nodes: [], edges: [] };
  }

  traceLayout(enabled = true): this {
    this.data.exportOptions = { ...this.data.exportOptions,layoutTrace:enabled };
    return this;
  }

  layoutEngine(engine: GraphLayoutEngine): this {
    this.data.layoutOptions = { ...this.data.layoutOptions, engine };
    return this;
  }

  groupInheritance(threshold = 2): this {
    this.data.layoutOptions = { ...this.data.layoutOptions, groupInheritance: threshold };
    return this;
  }

  together(members: readonly string[]): this {
    (this.data.layoutGroups ??= []).push({ members: [...members] });
    return this;
  }

  conditionalChain(decisions: readonly string[], layout?: ConditionalChain['layout']): this {
    (this.data.conditionalChains ??= []).push({ decisions: [...decisions], ...(layout && { layout }) });
    return this;
  }

  partitionGroup(id: string, parent?: string): this {
    (this.data.partitionGroups ??= []).push({ id, ...(parent && { parent }) });
    return this;
  }

  /** Record an unpainted workflow position in the current scope. */
  flowAnchor(id: string, options: Omit<FlowAnchor, 'id'> = {}): this {
    (this.data.flowAnchors ??= []).push({ id, ...(this.parent && { parent: this.parent }), ...options });
    return this;
  }

  flowJump(from: string, to: string, options: Omit<FlowJump, 'from' | 'to'> = {}): this {
    (this.data.flowJumps ??= []).push({ from, to, ...options });
    return this;
  }

  balanceInterfaceLabels(enabled = true): this {
    this.data.layoutOptions = { ...this.data.layoutOptions, balanceInterfaceLabels: enabled };
    return this;
  }

  aspectRatio(width: number, height = 1): this {
    this.data.layoutOptions = { ...this.data.layoutOptions, aspectRatio: width / height };
    return this;
  }

  view(rule: z.input<typeof ViewRuleSchema>): this {
    (this.data.viewRules ??= []).push(rule);
    return this;
  }

  node(kind: NodeKind, id: string, label = ['synchronization', 'split', 'split-merge'].includes(kind) ? '' : id,
    options: NodeOptions = {}): this {
    this.data.nodes.push({ id, kind, label, ...(this.parent && { parent: this.parent }), ...options });
    return this;
  }

  class(id: string, label = id, options: NodeOptions = {}): this {
    return this.node('class', id, label, options);
  }

  classifier(notation: ClassifierNotation, id: string, label = id, options: NodeOptions = {}): this {
    return this.node(classifierNotationDefinitions[notation].kind, id, label, { ...options, classifierNotation: notation });
  }

  object(id: string, label = id, options: NodeOptions = {}): this {
    return this.node('object', id, label, options);
  }

  map(id: string, label = id, entries: MapEntry[] = [], options: NodeOptions = {}): this {
    return this.object(id, label, { ...options, objectNotation: 'map', mapEntries: entries });
  }

  json(id: string, label = id, value: unknown = null, options: NodeOptions = {}): this {
    return this.object(id, label, { ...options, objectNotation: 'json', jsonData: jsonData(value) });
  }

  association(id: string, label = id, options: NodeOptions = {}): this {
    return this.node('association', id, label, options);
  }

  associationClass(id: string, label = id, options: NodeOptions = {}): this {
    return this.node('association-class', id, label, options);
  }

  bindAssociationClass(classifier: string, association: string): this {
    return this.connect(classifier, association, 'association-class-binding');
  }

  classifierSymbol(symbol: ClassifierSymbol, id: string, label = id, options: NodeOptions = {}): this {
    if (symbol === 'circle') return this.interface(id, label, { ...options, interfaceNotation: 'circle', classifierSymbol: symbol });
    return this.association(id, label, { ...options, classifierSymbol: symbol });
  }

  interface(id: string, label = id, options: NodeOptions = {}): this {
    return this.node('interface', id, label, options);
  }

  /** A graph Comment owns a caption and a stable view identity. */
  note(id: string, label: string, options: NodeOptions = {}): this {
    return this.node('note', id, label, options);
  }

  actor(id: string, label = id, options: NodeOptions = {}): this {
    return this.node('actor', id, label, options);
  }

  usecase(id: string, label = id, options: NodeOptions = {}): this {
    return this.node('usecase', id, label, options);
  }

  process(id: string, label = id, options: NodeOptions = {}): this {
    return this.node('process', id, label, options);
  }

  decision(id: string, label = '', options: NodeOptions = {}): this {
    return this.node('decision', id, label, options);
  }

  action(id: string, label = id, options: NodeOptions = {}): this {
    return this.node('action', id, label, options);
  }

  state(id: string, label = id, options: NodeOptions = {}): this {
    return this.node('state', id, label, options);
  }

  stateSymbol(symbol: StateSymbol, id: string, label = id, options: NodeOptions = {}): this {
    if (symbol === 'entry-point' || symbol === 'exit-point') return this.node(symbol, id, label, options);
    return this.state(id, label, { ...options, stateNotation: symbol });
  }

  connector(id: string, label = id, options: NodeOptions = {}): this {
    return this.node('flow-connector', id, label, options);
  }

  synchronization(id: string, options: NodeOptions = {}): this {
    return this.node('synchronization', id, '', options);
  }

  objectNode(id: string, label = id, options: NodeOptions = {}): this {
    return this.node('object-node', id, label, options);
  }

  initial(id = 'start', options: NodeOptions = {}): this {
    return this.node('initial', id, '', options);
  }

  final(id = 'end', options: NodeOptions = {}): this {
    return this.node('final', id, '', options);
  }

  component(id: string, label = id, options: NodeOptions = {}): this {
    return this.node('component', id, label, options);
  }

  description(shape: DescriptionShape, id: string, label = id, options: NodeOptions = {}): this {
    return this.node(descriptionShapeDefinitions[shape].kind, id, label, { ...options, descriptionShape: shape });
  }

  part(id: string, label = id, options: NodeOptions = {}): this {
    return this.node('part', id, label, options);
  }

  device(id: string, label = id, options: NodeOptions = {}): this {
    return this.node('device', id, label, options);
  }

  artifact(id: string, label = id, options: NodeOptions = {}): this {
    return this.node('artifact', id, label, options);
  }

  package(id: string, label = id, options: NodeOptions = {}): this {
    return this.node('package', id, label, options);
  }

  region(id: string, label = id, options: NodeOptions = {}): this {
    return this.node('region', id, label, options);
  }

  swimlane(id: string, label = id, options: NodeOptions = {}): this {
    this.node('swimlane', id, label, options);
    (this.data.swimlanes ??= []).push(id);
    return this;
  }

  group(id: string, label: string, body: (builder: this) => void, options: NodeOptions = {}): this {
    return this.node('group', id, label, options).within(id, body);
  }

  within(parent: string, body: (builder: this) => void): this {
    const previous = this.parent;
    this.parent = parent;
    try {
      body(this);
    } finally {
      this.parent = previous;
    }
    return this;
  }

  connect(from: string, to: string, kind = defaultRelation(this.data.type), options: EdgeOptions = {}): this {
    this.data.edges.push({ from, to, kind, ...options });
    return this;
  }

  associate(from: string, to: string, options: EdgeOptions = {}): this {
    return this.connect(from, to, 'association', options);
  }

  viewConnect(from: string, to: string, options: ViewConnectionOptions = {}): this {
    return this.connect(from, to, 'view-connection', options);
  }

  link(from: string, to: string, options: EdgeOptions = {}): this {
    return this.connect(from, to, 'link', options);
  }

  inherit(child: string, parent: string, options: EdgeOptions = {}): this {
    return this.connect(child, parent, 'generalization', options);
  }

  aggregate(whole: string, part: string, options: EdgeOptions = {}): this {
    return this.connect(whole, part, 'aggregation', options);
  }

  compose(whole: string, part: string, options: EdgeOptions = {}): this {
    return this.connect(whole, part, 'composition', options);
  }

  assemble(provider: string, consumer: string, options: EdgeOptions = {}): this {
    return this.connect(provider, consumer, 'assembly', options);
  }

  realize(implementation: string, contract: string, options: EdgeOptions = {}): this {
    return this.connect(implementation, contract, 'realization', options);
  }

  /** UML 2.5.1 §§10.5.6 and 10.5.6.4 type the client as a
   * BehavioredClassifier and its supplier as the Interface contract.
   * The model's validator checks those roles after all nodes exist.
   * https://www.omg.org/spec/UML/2.5.1/PDF */
  implement(implementation: string, contract: string, options: EdgeOptions = {}): this {
    return this.realize(implementation, contract, { ...options, realizationType: 'interface' });
  }

  depend(client: string, supplier: string, options: EdgeOptions = {}): this {
    return this.connect(client, supplier, 'dependency', options);
  }

  deploy(unit: string, location: string, options: EdgeOptions = {}): this {
    return this.connect(unit, location, 'dependency', { ...options, implementationBinding: { kind: 'deployment' } });
  }

  implementArtifact(artifact: string, element: string, options: EdgeOptions = {}): this {
    return this.connect(artifact, element, 'dependency', { ...options, implementationBinding: { kind: 'implementation' } });
  }

  reside(element: string, component: string, visibility: Visibility = 'public', options: EdgeOptions = {}): this {
    return this.connect(element, component, 'dependency', {
      ...options, implementationBinding: { kind: 'residence', visibility },
    });
  }

  emptyView(): this {
    this.data.emptyView = true;
    return this;
  }

  pageBorder(border: PageBorder): this {
    this.data.pageStyle = { ...this.data.pageStyle, border };
    return this;
  }

  mainframe(label: string, options: MainframeOptions = {}): this {
    this.data.mainframe = { label, ...options };
    return this;
  }

  build(): GraphDiagram {
    return parseModel(lowerLegacyImplementationPlacement(this.data).input) as GraphDiagram;
  }

  toJSON(): GraphDiagram {
    return this.build();
  }
}

type SequenceOptions = Omit<SequenceInput, 'type' | 'participants' | 'events'>;
type ParticipantOptions = Omit<z.input<typeof ParticipantSchema>, 'id' | 'label'>;
type MessageOptions = Omit<z.input<typeof MessageSchema>, 'type' | 'from' | 'to' | 'label'>;
type ExternalMessageOptions = MessageOptions & Partial<Pick<ExternalMessageEndpoint, 'side' | 'short'>>;

export class SequenceBuilder {
  private readonly data: SequenceInput;

  constructor(options: SequenceOptions = {}) {
    this.data = { ...options, type: 'sequence', participants: [], events: [] };
  }

  participant(id: string, label = id, options: ParticipantOptions = {}): this {
    this.data.participants.push({ id, label, ...options });
    return this;
  }

  box(participants: string[], label?: string, style?: Style): this {
    this.data.boxes = [...(this.data.boxes ?? []), {
      participants,
      ...(label !== undefined && { label }),
      ...(style && { style }),
    }];
    return this;
  }

  message(from: MessageEndpoint, to: MessageEndpoint, label: string, options: MessageOptions = {}): this {
    this.data.events.push(MessageSchema.parse({ type: 'message', from, to, label, ...options }));
    return this;
  }

  /** UML 2.5.1 §17.4.4.1 fixes the known send and receive ends for
   * lost and found Messages. PlantUML “Incoming and outgoing
   * messages” and “Short arrows” supply independent visual side and
   * reach choices. Keep these details on the external end only.
   * https://www.omg.org/spec/UML/2.5.1/PDF
   * https://plantuml.com/sequence-diagram */
  incoming(to: string, label: string, { side = 'left', short, ...options }: ExternalMessageOptions = {}): this {
    return this.message({ kind: 'boundary', side, ...(short !== undefined && { short }) }, to, label, options);
  }

  outgoing(from: string, label: string, { side = 'right', short, ...options }: ExternalMessageOptions = {}): this {
    return this.message(from, { kind: 'boundary', side, ...(short !== undefined && { short }) }, label, options);
  }

  found(to: string, label: string, { side = 'left', short, ...options }: ExternalMessageOptions = {}): this {
    return this.message({ kind: 'found', side, ...(short !== undefined && { short }) }, to, label, options);
  }

  lost(from: string, label: string, { side = 'right', short, ...options }: ExternalMessageOptions = {}): this {
    return this.message(from, { kind: 'lost', side, ...(short !== undefined && { short }) }, label, options);
  }

  numbering(options: Omit<Extract<SequenceNumberingEvent, { action: 'start' }>, 'type' | 'action'> = {}): this {
    this.data.events.push({ type: 'numbering', action: 'start', ...options });
    return this;
  }

  stopNumbering(): this {
    this.data.events.push({ type: 'numbering', action: 'stop' });
    return this;
  }

  resumeNumbering(options: Omit<Extract<SequenceNumberingEvent, { action: 'resume' }>, 'type' | 'action'> = {}): this {
    this.data.events.push({ type: 'numbering', action: 'resume', ...options });
    return this;
  }

  incrementNumbering(field = 0): this {
    this.data.events.push({ type: 'numbering', action: 'increment', field });
    return this;
  }

  activate(participant: string, style?: Style, execution?: string): this {
    this.data.events.push({ type: 'activate', participant, ...(style && { style }), ...(execution === undefined ? {} : { execution }) });
    return this;
  }

  deactivate(participant: string, execution?: string): this {
    this.data.events.push({ type: 'deactivate', participant, ...(execution === undefined ? {} : { execution }) });
    return this;
  }

  space(height = 40, options: { point?: string } = {}): this {
    this.data.events.push({ type: 'space', height, ...options });
    return this;
  }

  pageBreak(title?: string): this {
    this.data.events.push({ type: 'page-break', ...(title !== undefined && { title }) });
    return this;
  }

  destroy(participant: string): this {
    this.data.events.push({ type: 'destroy', participant });
    return this;
  }

  reference(over: string | string[], label: string, options: SequenceReferenceOptions = {}): this {
    this.data.events.push({ ...options, type: 'reference', over: typeof over === 'string' ? [over] : over, label });
    return this;
  }

  note(over: string | string[], label: string, options: SequenceNoteOptions = {}): this {
    this.data.events.push({ ...options, type: 'note', over: typeof over === 'string' ? [over] : over, label });
    return this;
  }

  mainframe(label: string, options: MainframeOptions = {}): this {
    this.data.mainframe = { label, ...options };
    return this;
  }

  divider(label: string, appearance?: Style | SequenceDividerOptions): this {
    const options = appearance && ('style' in appearance || 'labelStyle' in appearance || 'bandStyle' in appearance)
      ? appearance : appearance && { style: appearance as Style };
    this.data.events.push({ type: 'divider', label, ...options });
    return this;
  }

  duration(from: string, to: string, label = '', style?: SequenceDuration['style']): this {
    this.data.events.push({ type: 'duration', from, to, label, ...(style && { style }) });
    return this;
  }

  delay(label = '…', style?: Style): this {
    this.data.events.push({ type: 'delay', label, ...(style && { style }) });
    return this;
  }

  section(label = '', style?: SequenceOperand['style']): this {
    this.data.events.push({ type: 'section', label, ...(style && { style }) });
    return this;
  }

  partition(label: string, build: (builder: SequenceBuilder) => void, options: SequenceGroupOptions = {}): this {
    return this.group(label, build, { ...options, notation: 'partition' });
  }

  group(label: string, build: (builder: SequenceBuilder) => void, options?: string | SequenceGroupOptions): this {
    const body = new SequenceBuilder();
    build(body);
    const heading = typeof options === 'string' ? { secondaryLabel: options } : options;
    this.data.events.push({ type: 'group', label, ...heading, events: body.data.events });
    return this;
  }

  fragment(
    operator: Extract<SequenceEvent, { type: 'fragment' }>['operator'],
    operands: (Omit<SequenceOperand, 'events'> & { build: (builder: SequenceBuilder) => void })[],
    options?: string | (SequenceFrameOptions & { label?: string; viewOnly?: true; parallel?: boolean }),
  ): this {
    this.data.events.push({
      type: 'fragment', operator, ...(typeof options === 'string' ? { label: options } : options),
      operands: operands.map(({ build, guard, style }) => {
        const body = new SequenceBuilder();
        build(body);
        return { ...(guard !== undefined && { guard }), ...(style !== undefined && { style }), events: body.data.events };
      }),
    });
    return this;
  }

  emptyView(): this {
    this.data.emptyView = true;
    return this;
  }

  pageBorder(border: PageBorder): this {
    this.data.pageStyle = { ...this.data.pageStyle, border };
    return this;
  }

  build(): SequenceDiagram {
    return parseModel(this.data) as SequenceDiagram;
  }

  toJSON(): SequenceDiagram {
    return this.build();
  }
}

type TimingOptions = Omit<TimingInput, 'type' | 'tracks' | 'constraints'>;

export class TimingBuilder {
  private readonly data: TimingInput & Required<Pick<TimingInput, 'constraints' | 'messages' | 'notes'>>;

  constructor(options: TimingOptions) {
    this.data = { ...options, type: 'timing', tracks: [], constraints: [], messages: options.messages ?? [], notes: options.notes ?? [] };
  }

  track(id: string, label: string, states: string[], initial: TimingInput['tracks'][number]['initial'], style?: Style): this {
    return this.signal({ id, label, states, initial, ...(style && { style }) });
  }

  signal(track: TimingInput['tracks'][number]): this {
    this.data.tracks.push(track);
    return this;
  }

  change(track: string, at: number, state: TimingInput['tracks'][number]['initial'], style?: Style): this {
    const signal = this.data.tracks.find(candidate => candidate.id === track);
    if (!signal) throw new Error(`Declare track "${track}" before adding changes.`);
    (signal.changes ??= []).push({ at, state, ...(style && { style }) });
    return this;
  }

  constraint(from: TimingPoint, to: TimingPoint, label: string, style?: NonNullable<TimingInput['constraints']>[number]['style']): this {
    this.data.constraints.push({ from, to, label, ...(style && { style }) });
    return this;
  }

  message(message: NonNullable<TimingInput['messages']>[number]): this {
    this.data.messages.push(message);
    return this;
  }

  note(note: NonNullable<TimingInput['notes']>[number]): this {
    this.data.notes.push(note);
    return this;
  }

  highlight(highlight: NonNullable<TimingInput['highlights']>[number]): this {
    (this.data.highlights ??= []).push(highlight);
    return this;
  }

  pageBorder(border: PageBorder): this {
    this.data.pageStyle = { ...this.data.pageStyle, border };
    return this;
  }

  mainframe(label: string, options: MainframeOptions = {}): this {
    this.data.mainframe = { label, ...options };
    return this;
  }

  build(): TimingDiagram {
    return parseModel(this.data) as TimingDiagram;
  }

  toJSON(): TimingDiagram {
    return this.build();
  }
}

export function diagram(type: 'sequence', options?: SequenceOptions): SequenceBuilder;
export function diagram(type: 'timing', options: TimingOptions): TimingBuilder;
export function diagram(type: GraphType, options?: DiagramOptions): GraphBuilder;
export function diagram(type: 'sequence' | 'timing' | GraphType, options: SequenceOptions | TimingOptions | DiagramOptions = {}): SequenceBuilder | TimingBuilder | GraphBuilder {
  if (type === 'sequence') return new SequenceBuilder(options);
  if (type === 'timing') return new TimingBuilder(options as TimingOptions);
  return new GraphBuilder(type, options);
}
