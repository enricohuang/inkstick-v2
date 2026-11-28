import assert from 'node:assert/strict';
import test from 'node:test';
import { render, validateModel } from '@inkstick/core';
import { legacyActivity } from '../examples/legacy-behavior.mjs';

const edge = (from, to, extra = {}) => ({ from, to, kind: 'transition', ...extra });
const has = (input, code, path) => validateModel(input).diagnostics.some(item =>
  item.code === code && (path === undefined || path === item.path));

function legacyState() {
  return {
    umlVersion: '1.4', type: 'state', nodes: [
      { id: 'root', kind: 'state', container: true, regionLayout: 'side-by-side' },
      { id: 'gate', kind: 'state' }, { id: 'divide', kind: 'fork' },
      { id: 'door', kind: 'region', parent: 'root' },
      { id: 'light', kind: 'region', parent: 'root' },
      { id: 'locked', kind: 'state', parent: 'door' },
      { id: 'dark', kind: 'state', parent: 'light' },
    ], edges: [edge('gate', 'divide'), edge('divide', 'locked'), edge('divide', 'dark')],
  };
}

test('legacy State forks use distinct regions regardless of arrangement', () => {
  const graph = legacyState();
  assert.equal(validateModel(graph).ok, true);
  graph.nodes[0].regionLayout = 'stacked';
  assert.equal(validateModel(graph).ok, true);
  graph.nodes[6].parent = 'door';
  assert.ok(has(graph, 'state-synchronization-region', 'edges.2.to'));
});

test('legacy initial, history and final vertices retain edition-specific degree and owner checks', () => {
  const graph = { umlVersion: '1.5', type: 'state', nodes: [
    { id: 'A', kind: 'state' }, { id: 'I', kind: 'initial' }, { id: 'H', kind: 'history' }, { id: 'H2', kind: 'history' },
    { id: 'F', kind: 'final' },
  ], edges: [edge('A', 'I'), edge('H', 'A', { trigger: 'resume' }), edge('F', 'A')] };
  assert.ok(has(graph, 'state-initial-incoming', 'edges.0.to'));
  assert.ok(has(graph, 'state-composite-vertex', 'nodes.3.kind'));
  assert.ok(has(graph, 'state-pseudostate-trigger', 'edges.1.trigger'));
  assert.ok(has(graph, 'state-final-outgoing', 'edges.2.from'));
});

test('UML 2 State fork guards and legacy Activity fork guards follow different rules', () => {
  const state = legacyState();
  state.umlVersion = '2.5.1';
  state.edges[1].guard = 'ready';
  assert.ok(has(state, 'state-synchronization-transition', 'edges.1.guard'));
  const activity = legacyActivity();
  assert.equal(validateModel(activity).ok, true);
  assert.ok(activity.edges.some(item => item.guard === 'Label provided'));
});

test('legacy ActivityGraphs require opaque entry actions and well-nested fork/join convergence', () => {
  const input = legacyActivity();
  input.nodes.find(node => node.id === 'label').label = '';
  input.edges = input.edges.filter(row => !(row.from === 'weight' && row.to === 'confirm'));
  assert.ok(has(input, 'activity-entry-action', 'nodes.2.label'));
  assert.ok(has(input, 'activity-fork-convergence', 'nodes.1.kind'));
  input.umlVersion = '2.5.1';
  assert.ok(!has(input, 'activity-entry-action'));
  assert.ok(!has(input, 'activity-fork-convergence'));
});

test('both renderer policies preserve the selected legacy Activity model and guard caption', async () => {
  const model = legacyActivity();
  for (const renderer of ['inkstick', 'excalidraw']) {
    const { svg } = await render(model, { renderer });
    assert.match(svg, /Check barcode/);
    assert.match(svg, /Label provided/);
  }
  assert.equal(model.umlVersion, '1.5');
});
