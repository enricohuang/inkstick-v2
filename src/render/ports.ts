import type { ElkPort } from 'elkjs/lib/elk-api.js';
import type { DiagramNode, Port } from '../model.js';
import type { DrawingSurface, Point } from './canvas.js';
import { componentGutter, componentView } from './component.js';
import { escapeXml, wrapMeasured, type TextMetrics } from './text.js';

const portSize = 10;
const captionSize = 13;
const captionLeading = 18;

export interface PlacedPort extends Port, Point {
  width: number;
  height: number;
  caption?: Point & { lines: string[]; width: number; height: number };
}

export function portLayoutInput(node: DiagramNode, ids: Map<string, string>, text: TextMetrics): ElkPort[] {
  const owner = ids.get(node.id)!;
  return node.ports.map((port, index) => {
    const id = `${owner}:port-${index}`;
    ids.set(`${node.id}.${port.id}`, id);
    const rows = port.label ? wrapMeasured(port.label, 180, text, captionSize) : [];
    const gutter = port.side === 'west' && componentView(node) === 'uml1' ? componentGutter : 0;
    // UML 2.5.1 `11.3.4 places the square across the owner boundary.
    // ELK 0.12 Port Side and Port Border Offset keep that binding in the
    // compound layout. A classic Component's west wall starts at its gutter.
    return {
      id, width: portSize, height: portSize,
      layoutOptions: { 'elk.port.side': port.side.toUpperCase(), 'elk.port.borderOffset': String(-portSize / 2 - gutter) },
      ...(rows.length && { labels: [{
        text: rows.join('\n'), width: Math.max(...rows.map(row => text.measure(row, captionSize))),
        height: rows.length * captionLeading,
      }] }),
    };
  });
}

export function placedPorts(node: DiagramNode, layout: readonly ElkPort[], position: Point, ids: ReadonlyMap<string, string>): PlacedPort[] {
  const located = new Map(layout.map(port => [port.id, port]));
  return node.ports.map(port => {
    const box = located.get(ids.get(`${node.id}.${port.id}`)!);
    if (box?.x === undefined || box.y === undefined) throw new Error(`Layout omitted port "${node.id}.${port.id}".`);
    const x = position.x + box.x;
    const y = position.y + box.y;
    const label = box.labels?.[0];
    return {
      ...port, x, y, width: box.width ?? portSize, height: box.height ?? portSize,
      ...(label?.text && {
        caption: {
          lines: label.text.split('\n'),
          x: x + (label.x ?? 0), y: y + (label.y ?? 0),
          width: label.width ?? 0, height: label.height ?? captionLeading,
        },
      }),
    };
  });
}

export function drawPorts(canvas: DrawingSurface, owner: string, ports: readonly PlacedPort[]): void {
  for (const port of ports) {
    canvas.group(`data-port-owner="${escapeXml(owner)}" data-port="${escapeXml(port.id)}"`, () => {
      canvas.rectangle(port.x, port.y, port.width, port.height, `${owner}.${port.id}`);
      port.caption?.lines.forEach((line, index) => {
        const { x, y } = port.caption!;
        canvas.text(line, x, y + index * captionLeading, captionSize, 'left');
      });
    });
  }
}
