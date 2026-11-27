import type { z } from 'zod';
import {
  MessageSchema, type DiagramOptions, type EdgeOptions, type GraphDiagram, type GraphInput,
  type GraphType, type MessageEndpoint, type NodeKind, type NodeOptions, type ParticipantSchema,
  type SequenceDiagram, type SequenceInput,
} from './model.js';
import { defaultRelation } from './registry.js';
import { parseModel } from './validate.js';

/** Collect authored model data and apply the same defaults and checks as JSON. */
export class GraphBuilder {
  private parent?: string;
  private readonly data: GraphInput & Required<Pick<GraphInput, 'edges'>>;

  constructor(type: GraphType, options: DiagramOptions = {}) {
    this.data = { ...options, type, nodes: [], edges: [] };
  }

  node(kind: NodeKind, id: string, label = id, options: NodeOptions = {}): this {
    this.data.nodes.push({ id, kind, label, ...(this.parent && { parent: this.parent }), ...options });
    return this;
  }

  class(id: string, label = id, options: NodeOptions = {}): this {
    return this.node('class', id, label, options);
  }

  object(id: string, label = id, options: NodeOptions = {}): this {
    return this.node('object', id, label, options);
  }

  interface(id: string, label = id, options: NodeOptions = {}): this {
    return this.node('interface', id, label, options);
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

  depend(client: string, supplier: string, options: EdgeOptions = {}): this {
    return this.connect(client, supplier, 'dependency', options);
  }

  deploy(unit: string, location: string, options: EdgeOptions = {}): this {
    return this.connect(unit, location, 'dependency', { ...options, implementationBinding: { kind: 'deployment' } });
  }

  implementArtifact(artifact: string, element: string, options: EdgeOptions = {}): this {
    return this.connect(artifact, element, 'dependency', { ...options, implementationBinding: { kind: 'implementation' } });
  }

  emptyView(): this {
    this.data.emptyView = true;
    return this;
  }

  build(): GraphDiagram {
    return parseModel(this.data) as GraphDiagram;
  }

  toJSON(): GraphDiagram {
    return this.build();
  }
}

type SequenceOptions = Omit<SequenceInput, 'type' | 'participants' | 'events'>;
type ParticipantOptions = Omit<z.input<typeof ParticipantSchema>, 'id' | 'label'>;
type MessageOptions = Omit<z.input<typeof MessageSchema>, 'type' | 'from' | 'to' | 'label'>;

export class SequenceBuilder {
  private readonly data: SequenceInput;

  constructor(options: SequenceOptions = {}) {
    this.data = { ...options, type: 'sequence', participants: [], events: [] };
  }

  participant(id: string, label = id, options: ParticipantOptions = {}): this {
    this.data.participants.push({ id, label, ...options });
    return this;
  }

  message(from: MessageEndpoint, to: MessageEndpoint, label: string, options: MessageOptions = {}): this {
    this.data.events.push(MessageSchema.parse({ type: 'message', from, to, label, ...options }));
    return this;
  }

  emptyView(): this {
    this.data.emptyView = true;
    return this;
  }

  build(): SequenceDiagram {
    return parseModel(this.data) as SequenceDiagram;
  }

  toJSON(): SequenceDiagram {
    return this.build();
  }
}

export function diagram(type: 'sequence', options?: SequenceOptions): SequenceBuilder;
export function diagram(type: GraphType, options?: DiagramOptions): GraphBuilder;
export function diagram(type: 'sequence' | GraphType, options: SequenceOptions | DiagramOptions = {}): SequenceBuilder | GraphBuilder {
  return type === 'sequence' ? new SequenceBuilder(options) : new GraphBuilder(type, options);
}
