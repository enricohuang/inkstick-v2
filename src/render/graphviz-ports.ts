import type { ElkNode, ElkPoint, ElkPort } from 'elkjs/lib/elk-api.js';

type Side = 'NORTH' | 'EAST' | 'SOUTH' | 'WEST';
const sideOf = (port: ElkPort) => (port.layoutOptions?.['elk.port.side'] ?? 'EAST') as Side;
const isHorizontal = (side: Side) => side === 'NORTH' || side === 'SOUTH';

/** UML 2.5.1 §11.3.4 presents ports on the owned boundary. Distribute
 * measured squares along that side; an existing fixed coordinate, such as
 * a Map key row, keeps its exact attachment and skips the distribution.
 * https://www.omg.org/spec/UML/2.5.1/PDF */
export function placeGraphvizPorts(node: ElkNode): ElkNode {
  if (!node.ports?.length) return node;
  const sides = new Map<Side, ElkPort[]>();
  for (const port of node.ports) {
    if (port.x !== undefined && port.y !== undefined) continue;
    const side = sideOf(port);
    const occupants = sides.get(side) ?? [];
    occupants.push(port);
    sides.set(side, occupants);
  }
  const placed = new Map<string, ElkPort>();
  for (const [side, ports] of sides) {
    const horizontal = isHorizontal(side);
    const along = horizontal ? node.width ?? 0 : node.height ?? 0;
    const across = horizontal ? node.height ?? 0 : node.width ?? 0;
    for (const [index, port] of ports.entries()) {
      const width = port.width ?? 0, height = port.height ?? 0;
      const border = Number(port.layoutOptions?.['elk.port.borderOffset'] ?? 0);
      const center = (index + 1) * along / (ports.length + 1);
      const normal = side === 'EAST' || side === 'SOUTH' ? across + border : -(horizontal ? height : width) - border;
      const x = horizontal ? center - width / 2 : normal;
      const y = horizontal ? normal : center - height / 2;
      const labels = port.labels?.map(label => ({ ...label,
        x: horizontal ? (width - (label.width ?? 0)) / 2 : side === 'EAST' ? width + 6 : -(label.width ?? 0) - 6,
        y: horizontal ? side === 'SOUTH' ? height + 6 : -(label.height ?? 0) - 6 : (height - (label.height ?? 0)) / 2,
      }));
      placed.set(port.id, { ...port, x, y, labels });
    }
  }
  return { ...node, ports: node.ports.map(port => placed.get(port.id) ?? port) };
}

export function portTip(port: ElkPort): ElkPoint {
  const side = sideOf(port);
  const width = port.width ?? 0, height = port.height ?? 0;
  return { x: (port.x ?? 0) + (side === 'EAST' ? width : side === 'WEST' ? 0 : width / 2),
    y: (port.y ?? 0) + (side === 'SOUTH' ? height : side === 'NORTH' ? 0 : height / 2) };
}

/** The caption and square reserve space in Graphviz's numeric footprint.
 * The measurement supplied to the drawing backend remains the body size. */
export function portOutsets(node: ElkNode) {
  let left = 0, right = 0, top = 0, bottom = 0;
  for (const port of node.ports ?? []) {
    const boxes = [{ ...port, x: 0, y: 0 }, ...port.labels ?? []];
    for (const box of boxes) {
      const x = (port.x ?? 0) + (box.x ?? 0), y = (port.y ?? 0) + (box.y ?? 0);
      left = Math.max(left, -x);
      right = Math.max(right, x + (box.width ?? 0) - (node.width ?? 0));
      top = Math.max(top, -y);
      bottom = Math.max(bottom, y + (box.height ?? 0) - (node.height ?? 0));
    }
  }
  return { left, right, top, bottom };
}
