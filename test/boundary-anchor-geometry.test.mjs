import assert from 'node:assert/strict';
import test from 'node:test';
import { render, rendererNames } from '@inkstick/core';

const axes = {
  east: ['x', 'y', 'width', 'height', 1], west: ['x', 'y', 'width', 'height', -1],
  north: ['y', 'x', 'height', 'width', -1], south: ['y', 'x', 'height', 'width', 1],
};

function handoff(side, { shape = 'rectangle', provider = 'elk', rankConstraint = true, aspectRatio, hidden = false } = {}) {
  const owner = shape === 'package' ? { kind: 'package', ...(hidden && { style: { packageFrame: false } }) }
    : { kind: 'group', descriptionShape: shape };
  return {
    type: 'deployment',
    layoutOptions: { engine: provider, ...(aspectRatio !== undefined && { aspectRatio }) },
    nodes: [
      { id: 'Area', ...owner, container: true, ports: [{ id: 'gate', notation: 'boundary', side, label: 'Drop point' }] },
      { id: 'Rack', kind: 'package', parent: 'Area' },
      { id: 'Tray', kind: 'component', parent: 'Rack' },
      { id: 'Street', kind: 'component' },
    ],
    edges: [
      { id: 'unload', from: 'Area.gate', to: 'Tray', kind: 'view-connection', navigation: 'target', rankConstraint },
      { id: 'deliver', from: 'Street', to: 'Area.gate', kind: 'view-connection', navigation: 'target', rankConstraint },
    ],
  };
}

function checkRoute(points, port, inward, end) {
  const [axis, cross, width, extent, sign] = axes[port.side];
  const [tip, adjacent] = end === 'from' ? points : [...points].reverse();
  const expected = port[axis] + ((sign > 0) === !inward ? port[width] : 0);
  assert.equal(tip[axis], expected);
  assert.equal(tip[cross], port[cross] + port[extent] / 2);
  assert.equal(adjacent[cross], tip[cross]);
  assert.ok((adjacent[axis] - tip[axis]) * sign * (inward ? -1 : 1) > 0);
  assert.ok(points.slice(1).every((point, index) =>
    Math.abs(point.x - points[index].x) < 1e-6 || Math.abs(point.y - points[index].y) < 1e-6));
}

test('outer and inner routes occupy opposite faces on all four sides after aspect expansion', async () => {
  for (const renderer of rendererNames) for (const side of Object.keys(axes)) {
    const result = await render(handoff(side, { aspectRatio: 1.6 }), { renderer });
    const owner = result.layout.nodes.find(n => n.node.id === 'Area');
    const [port] = owner.ports;
    const [axis, , width, , sign] = axes[side];
    assert.equal(port[axis] + (sign < 0 ? port[width] : 0), owner[axis] + (sign > 0 ? owner[width] : 0));
    const inward = result.layout.edges.find(e => e.edge.id === 'unload');
    const outward = result.layout.edges.find(e => e.edge.id === 'deliver');
    checkRoute(inward.points, port, true, 'from');
    checkRoute(outward.points, port, false, 'to');
    assert.equal(outward.edge.navigation, 'target');
    assert.ok(port.caption.width > 0);
  }
});

test('stack side reception uses its inset face and follows each layout provider', async () => {
  for (const renderer of rendererNames) for (const provider of ['elk', 'graphviz']) for (const side of ['west', 'east']) {
    const result = await render(handoff(side, { shape: 'stack', provider }), { renderer });
    const owner = result.layout.nodes.find(n => n.node.id === 'Area');
    const [port] = owner.ports;
    assert.equal(side === 'west' ? port.x + port.width : port.x,
      side === 'west' ? owner.x + 14 : owner.x + owner.width - 14);
    checkRoute(result.layout.edges[0].points, port, true, 'from');
    checkRoute(result.layout.edges[1].points, port, false, 'to');
    assert.match(result.svg, /data-description-stack="true"/);
  }
});

test('a hidden tabbed Package retains a route using its own layout footprint', async () => {
  for (const renderer of rendererNames) {
    const result = await render(handoff('north', { shape: 'package', hidden: true, rankConstraint: false }), { renderer });
    const owner = result.layout.nodes.find(n => n.node.id === 'Area');
    const [port] = owner.ports;
    assert.equal(port.y + port.height, owner.y);
    checkRoute(result.layout.edges[0].points, port, true, 'from');
    checkRoute(result.layout.edges[1].points, port, false, 'to');
    assert.match(result.svg, /data-port-owner="Area" data-port="gate"/);
  }
});

test('storage and visible Package anchors follow the ellipse and tab shoulder', async () => {
  for (const renderer of rendererNames) {
    const storage = await render(handoff('north', { shape: 'storage' }), { renderer });
    const vessel = storage.layout.nodes.find(node => node.node.id === 'Area');
    const [inlet] = vessel.ports;
    const rx = vessel.width / 2, ry = vessel.height / 2;
    const offset = (inlet.x + inlet.width / 2 - vessel.x - rx) / rx;
    const ellipseTop = vessel.y + ry * (1 - Math.sqrt(1 - offset ** 2));
    assert.ok(Math.abs(inlet.y + inlet.height - ellipseTop) < 0.15);
    assert.ok(inlet.y + inlet.height > vessel.y + 1);

    const input = handoff('north', { shape: 'package', provider: 'graphviz' });
    const edge = input.edges[1];
    [edge.from, edge.to] = [edge.to, edge.from];
    const packed = await render(input, { renderer });
    const owner = packed.layout.nodes.find(node => node.node.id === 'Area');
    const [port] = owner.ports;
    assert.ok(port.x + port.width / 2 - owner.x > 90);
    assert.equal(port.y + port.height, owner.y + 18);
    checkRoute(packed.layout.edges[1].points, port, false, 'from');
    assert.equal(packed.layout.edges[1].edge.navigation, 'target');
  }
});

test('cut-corner contacts share the exact straight segment used by the frame', async () => {
  const model = {
    type: 'deployment', nodes: [{
      id: 'Window', kind: 'group', descriptionShape: 'frame', style: { cornerCut: 100 },
      ports: ['first', 'second', 'third', 'fourth'].map(id => ({ id, side: 'north', notation: 'boundary' })),
    }], edges: [],
  };
  for (const renderer of rendererNames) {
    const { layout, svg } = await render(model, { renderer });
    const [owner] = layout.nodes;
    const cut = Math.min(owner.width, owner.height) / 2;
    const [first, second] = owner.ports;
    const alongFrame = first.x + first.width / 2 - owner.x;
    assert.ok(alongFrame < cut);
    assert.ok(Math.abs(first.y + first.height - owner.y - (cut - alongFrame)) < 1e-6);
    assert.equal(second.y + second.height, owner.y);
    assert.match(svg, /data-description-shape="frame"/);
  }
});

test('long relationship captions stay inside the owner and clear its contained shapes', async () => {
  const firstLine = 'Measure and record the storage requirements';
  const secondLine = 'Individually assigned custody';
  for (const renderer of rendererNames) for (const side of Object.keys(axes)) {
    for (const [provider, hidden] of [['elk', false], ['graphviz', true]]) {
      const model = handoff(side, { shape: 'package', provider, hidden, rankConstraint: !hidden });
      model.edges[0].label = `${firstLine}\n${secondLine}`;
      if (hidden) [model.edges[0].from, model.edges[0].to] = [model.edges[0].to, model.edges[0].from];
      const { layout, svg } = await render(model, { renderer });
      const owner = layout.nodes.find(node => node.node.id === 'Area');
      const child = layout.nodes.find(node => node.node.id === 'Rack');
      const [label] = layout.edges[0].labels;
      assert.ok(label.x >= owner.x && label.y >= owner.y + owner.headerHeight);
      assert.ok(label.x + label.width <= owner.x + owner.width && label.y + label.height <= owner.y + owner.height);
      assert.ok(label.x + label.width <= child.x || label.x >= child.x + child.width ||
        label.y + label.height <= child.y || label.y >= child.y + child.height);
      assert.match(svg, /Individually assigned custody/);
      checkRoute(layout.edges[0].points, owner.ports[0], true, hidden ? 'to' : 'from');
    }
  }
});

test('exterior relationships clear a measured two-line port caption in either rank mode', async () => {
  for (const renderer of rendererNames) for (const side of Object.keys(axes)) {
    for (const provider of ['elk', 'graphviz']) for (const rankConstraint of [true, false]) {
      const model = {
        type: 'deployment', layoutOptions: { engine: provider }, nodes: [
          { id: 'Cart', kind: 'component' },
          { id: 'Area', kind: 'group', descriptionShape: 'rectangle', ports: [
            { id: 'gate', notation: 'boundary', side, label: 'Double-check custody\n审核并转交记录' },
          ] },
        ], edges: [{ from: 'Cart', to: 'Area.gate', kind: 'view-connection', navigation: 'target', rankConstraint }],
      };
      const { layout } = await render(model, { renderer });
      const [port] = layout.nodes.find(node => node.node.id === 'Area').ports;
      const [edge] = layout.edges;
      const { x, y, width, height } = port.caption;
      for (let index = 1; index < edge.points.length; index++) {
        const a = edge.points[index - 1], b = edge.points[index];
        const crossed = a.x === b.x
          ? a.x > x && a.x < x + width && Math.max(a.y, b.y) > y && Math.min(a.y, b.y) < y + height
          : a.y > y && a.y < y + height && Math.max(a.x, b.x) > x && Math.min(a.x, b.x) < x + width;
        assert.equal(crossed, false, [renderer, provider, side, rankConstraint].join(' '));
      }
      checkRoute(edge.points, port, false, 'to');
      assert.equal(edge.edge.navigation, 'target');
    }
  }
});
