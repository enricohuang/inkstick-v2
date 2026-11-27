import { createRequire } from 'node:module';
import type { ELK, ElkExtendedEdge, ElkNode } from 'elkjs/lib/elk-api.js';
import type { DiagramEdge, DiagramNode, GraphDiagram } from '../model.js';
import { notation } from '../registry.js';
import { getRenderingBackend, type RenderOptions } from './backend.js';
import { escapeXml, FONT_SIZE, LINE_HEIGHT, wrapMeasured, type TextMetrics } from './text.js';
import { Canvas, type Point } from './canvas.js';

const Elk = createRequire(import.meta.url)('elkjs/lib/elk.bundled.js') as { new(): ELK };

export interface PlacedNode {
  node: DiagramNode;
  x: number;
  y: number;
  width: number;
  height: number;
  header: { text: string; underline: boolean }[];
  headerHeight: number;
}

export interface PlacedEdge {
  edge: DiagramEdge;
  points: Point[];
}

export interface GraphLayout {
  width: number;
  height: number;
  nodes: PlacedNode[];
  edges: PlacedEdge[];
}

interface TextBlock {
  role: 'title' | 'description';
  x: number;
  y: number;
  width: number;
  height: number;
  lines: string[];
}

export interface DocumentLayout {
  width: number;
  height: number;
  body: { x: number; y: number; width: number; height: number };
  blocks: TextBlock[];
}

export function layoutGraph(diagram: GraphDiagram, options: RenderOptions = {}): Promise<GraphLayout> {
  return placeGraph(diagram, getRenderingBackend(options.renderer).text);
}

async function placeGraph(diagram: GraphDiagram, text: TextMetrics): Promise<GraphLayout> {
  if (!diagram.nodes.length) {
    const size = diagram.title || diagram.description ? 0 : 16;
    return { width: size, height: size, nodes: [], edges: [] };
  }

  const measurements = diagram.nodes.map(node => {
    const header = wrapMeasured(node.label ?? node.id, 340, text).map(value => ({ text: value, underline: false }));
    const width = Math.max(192, ...header.map(line => text.measure(line.text) + 40));
    const headerHeight = header.length * LINE_HEIGHT + 22;
    return { node, header, headerHeight, width, height: headerHeight + 80 };
  });
  const edgeDirection = diagram.edges[0]?.layout?.direction;
  const uniformDirection = diagram.edges.every(edge => edge.layout?.direction === edgeDirection) ? edgeDirection : undefined;
  const direction = uniformDirection ?? diagram.direction ?? notation[diagram.type].direction;
  const input: ElkNode = {
    id: 'root',
    children: measurements.map((node, index) => ({ id: `node-${index}`, width: node.width, height: node.height })),
    layoutOptions: {
      'elk.algorithm': 'layered',
      'elk.direction': direction.toUpperCase(),
      'elk.edgeRouting': 'ORTHOGONAL',
      'elk.padding': '[top=40,left=48,bottom=40,right=48]',
      'elk.spacing.nodeNode': String(diagram.spacing),
      'elk.layered.spacing.nodeNodeBetweenLayers': String(diagram.spacing + 36),
      'elk.layered.considerModelOrder.strategy': 'NODES_AND_EDGES',
      'elk.randomSeed': String(diagram.seed),
    },
  };
  const ids = new Map(diagram.nodes.map((node, index) => [node.id, `node-${index}`]));
  // ELK ids are private to the layout pass. Reversal for placement must
  // never swap the model's specific and general endpoints.
  input.edges = diagram.edges.map((edge, index) => ({
    id: `edge-${index}`, sources: [ids.get(edge.from)!], targets: [ids.get(edge.to)!],
  }));
  const result = await new Elk().layout(input);
  const boxes = new Map(result.children?.map(node => [node.id, node]));
  const routes = new Map(result.edges?.map(edge => [edge.id, edge]));
  const nodes = measurements.map((node, index) => {
    const box = boxes.get(`node-${index}`);
    if (!box) throw new Error(`Layout omitted class "${node.node.id}".`);
    return { ...node, x: box.x ?? 0, y: box.y ?? 0 };
  });
  const edges = diagram.edges.map((edge, index) => ({
    edge,
    points: edgePoints(routes.get(`edge-${index}`)),
  }));
  return { width: Math.ceil(result.width ?? 0), height: Math.ceil(result.height ?? 0), nodes, edges };
}

function edgePoints(result: ElkExtendedEdge | undefined): Point[] {
  const section = result?.sections?.[0];
  if (!section) throw new Error(`Layout omitted the route for "${result?.id ?? 'edge'}".`);
  return [section.startPoint, ...(section.bendPoints ?? []), section.endPoint];
}

function documentLayout(diagram: GraphDiagram, layout: GraphLayout, text: TextMetrics): DocumentLayout {
  const width = Math.ceil(Math.max(
    layout.width, ...[diagram.title, diagram.description].filter(Boolean)
      .map(value => Math.min(480, text.measure(value, 24) + 48)),
  ));
  const blocks: TextBlock[] = [];
  let y = 0;
  for (const [role, value, size] of [
    ['title', diagram.title, 24], ['description', diagram.description, FONT_SIZE],
  ] as const) {
    if (!value) continue;
    const lines = wrapMeasured(value, Math.max(1, width - 32), text, size);
    const height = lines.length * (size + 9) + 16;
    blocks.push({ role, x: 16, y, width: width - 32, height, lines });
    y += height;
  }
  const body = { x: (width - layout.width) / 2, y, width: layout.width, height: layout.height };
  return { width, height: y + layout.height, body, blocks };
}

export async function renderGraph(diagram: GraphDiagram, options: RenderOptions = {}) {
  const backend = getRenderingBackend(options.renderer);
  const layout = await placeGraph(diagram, backend.text);
  const document = documentLayout(diagram, layout, backend.text);
  const canvas = new Canvas(backend, diagram.seed);
  for (const block of document.blocks) {
    const size = block.role === 'title' ? 24 : FONT_SIZE;
    const align = block.role === 'title' ? diagram.titleAlignment : 'center';
    const x = align === 'left' ? block.x : align === 'right' ? block.x + block.width : block.x + block.width / 2;
    block.lines.forEach((line, index) => canvas.text(line, x, block.y + 8 + index * (size + 9), size, align));
  }
  canvas.group(`transform="translate(${document.body.x} ${document.body.y})"`, () => {
    layout.edges.forEach(({ edge, points }, index) => {
      // UML 2.5.1 §9.2.4.2 puts the hollow triangle at the general Classifier.
      // The route ends at that classifier even when it runs leftward or upward.
      const marker = edge.kind === 'generalization' ? 'triangle' : 'none';
      canvas.group(`data-edge="${escapeXml(edge.id ?? String(index))}" data-kind="${edge.kind}" data-source-marker="none" data-target-marker="${marker}"`, () => {
        canvas.arrow(points, marker, `edge-${index}`);
      });
    });
    for (const node of layout.nodes) {
      canvas.group(`data-node="${escapeXml(node.node.id)}" data-kind="${node.node.kind}"`, () => {
        canvas.rectangle(node.x, node.y, node.width, node.height, node.node.id);
        node.header.forEach(({ text }, index) => canvas.text(text, node.x + node.width / 2, node.y + 11 + index * LINE_HEIGHT));
        const separator = node.y + node.headerHeight;
        canvas.line([{ x: node.x, y: separator }, { x: node.x + node.width, y: separator }], `${node.node.id}:header`);
      });
    }
  });
  const { width, height } = document;
  return { svg: canvas.svg(width, height), width, height, layout, document };
}
