import type { DiagramOptions, EdgeOptions, GraphDiagram, GraphInput, GraphType, NodeKind, NodeOptions } from './model.js';
import { defaultRelation } from './registry.js';
import { parseModel } from './validate.js';

/** Collect authored model data and apply the same defaults and checks as JSON. */
export class GraphBuilder {
  private readonly data: GraphInput & Required<Pick<GraphInput, 'edges'>>;

  constructor(type: GraphType, options: DiagramOptions = {}) {
    this.data = { ...options, type, nodes: [], edges: [] };
  }

  node(kind: NodeKind, id: string, label = id, options: NodeOptions = {}): this {
    this.data.nodes.push({ id, kind, label, ...options });
    return this;
  }

  class(id: string, label = id, options: NodeOptions = {}): this {
    return this.node('class', id, label, options);
  }

  connect(from: string, to: string, kind = defaultRelation(this.data.type), options: EdgeOptions = {}): this {
    this.data.edges.push({ from, to, kind, ...options });
    return this;
  }

  associate(from: string, to: string, options: EdgeOptions = {}): this {
    return this.connect(from, to, 'association', options);
  }

  inherit(child: string, parent: string, options: EdgeOptions = {}): this {
    return this.connect(child, parent, 'generalization', options);
  }

  emptyView(): this {
    this.data.emptyView = true;
    return this;
  }

  build(): GraphDiagram {
    return parseModel(this.data);
  }

  toJSON(): GraphDiagram {
    return this.build();
  }
}

export function diagram(type: GraphType, options: DiagramOptions = {}): GraphBuilder {
  return new GraphBuilder(type, options);
}
