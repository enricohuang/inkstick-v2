import assert from 'node:assert/strict';
import test from 'node:test';
import { diagram, getUmlBackend, parseModel, render, validateModel } from '@inkstick/core';
import { legacyImplementation } from '../examples/legacy-implementation.mjs';

const roles = graph => graph.edges.map(edge => ({ from: edge.from, to: edge.to, ...edge.implementationBinding }));
const node = (id, kind, fields) => ({ id, kind, ...fields });
const binding = (kind, from, to, metadata) => ({
  from, to, kind: 'dependency', implementationBinding: { kind, ...metadata },
});
const nodes = [node('host', 'device'), node('app', 'component'), node('record', 'class'), node('file', 'artifact')];

test('legacy builder nesting authors three resolved roles with stable endpoint directions', () => {
  for (const edition of ['1.4', '1.5']) {
    const result = legacyImplementation(edition);
    assert.deepEqual(roles(result), [
      { from: 'console', to: 'workstation', kind: 'deployment' },
      { from: 'ticket', to: 'console', kind: 'residence', visibility: 'public' },
      { from: 'binary', to: 'console', kind: 'implementation' },
    ]);
    assert.ok(result.edges.every(edge => edge.style.hidden && edge.label === ''));
    const flatPresentation = structuredClone(result);
    delete flatPresentation.nodes.find(item => item.id === 'ticket').parent;
    assert.deepEqual(roles(parseModel(flatPresentation)), roles(result));
  }
});

test('placement lowers through a visual group and stops at a Package', () => {
  const builder = diagram('deployment', { umlVersion: '1.5' }).component('app')
    .within('app', b => b.node('group', 'visual').within('visual', b => b.class('ticket'))
      .package('namespace').within('namespace', b => b.class('receipt')));
  const result = builder.build();
  assert.deepEqual(roles(result), [{ from: 'ticket', to: 'app', kind: 'residence', visibility: 'public' }]);
  assert.deepEqual(builder.build(), result);
  assert.equal(parseModel({ type: 'deployment', umlVersion: '1.5',
    nodes: [node('host', 'device'), node('app', 'component', { parent: 'host' })] }).edges.length, 0);
  assert.equal(diagram('deployment').device('host').within('host', b => b.artifact('file')).build().edges.length, 0);
});

test('explicit legacy relationships have defaults and replace corresponding implicit placements', () => {
  const result = diagram('deployment', { umlVersion: '1.4' }).device('host')
    .within('host', b => b.component('app').within('app', b => b.class('ticket').artifact('file')))
    .deploy('app', 'host').implementArtifact('file', 'app').reside('ticket', 'app', 'private').build();
  assert.deepEqual(result.edges.map(edge => edge.label), ['«deploy»', '«implement»', '«reside»']);
  assert.equal(result.edges[2].implementationBinding.visibility, 'private');
  assert.equal(getUmlBackend('1.4').rules.implementation, getUmlBackend('1.5').rules.implementation);
  assert.equal(getUmlBackend('2.4.1').rules.implementation, getUmlBackend('2.5.1').rules.implementation);
});

test('legacy binding diagnostics retain the violated field and kind independently of its caption', () => {
  const graph = { umlVersion: '1.5', type: 'deployment', nodes };
  for (const [edge, code, path] of [
    [binding('deployment', 'file', 'host'), 'deployment-unit', 'edges.0.from'],
    [binding('implementation', 'file', 'record'), 'artifact-implementation-target', 'edges.0.to'],
    [binding('residence', 'record', 'app', { visibility: 'package' }), 'component-residence-visibility', 'edges.0.implementationBinding.visibility'],
  ]) {
    const result = validateModel({ ...graph, edges: [{ ...edge, label: 'On-site only' }] });
    assert.equal(result.ok, false);
    assert.ok(result.diagnostics.some(item => item.code === code && item.path === path && item.hint));
  }
  const duplicated = binding('deployment', 'app', 'host');
  const result = validateModel({ ...graph, edges: [duplicated, duplicated] });
  assert.ok(result.diagnostics.some(item => item.code === 'implementation-binding-duplicate' && item.path === 'edges.1.implementationBinding'));
});

test('legacy Component features and modern ElementResidence are refused', () => {
  const legacy = validateModel({ type: 'deployment', umlVersion: '1.5',
    nodes: [node('app', 'component', { attributes: ['id: String'] })] });
  assert.ok(legacy.diagnostics.some(item => item.code === 'component-legacy-feature' && item.path === 'nodes.0'));
  const modern = validateModel({ type: 'class', nodes: [node('record', 'class'), node('component', 'class')],
    edges: [binding('residence', 'record', 'component')] });
  assert.ok(modern.diagnostics.some(item => item.code === 'uml-version-feature' && item.path === 'edges.0.implementationBinding'));
});

test('implicit bindings retain layout records and omit arrows in both renderers', async () => {
  const model = legacyImplementation();
  for (const renderer of ['inkstick', 'excalidraw']) {
    const result = await render(model, { renderer });
    assert.equal(result.layout.edges.length, model.edges.length);
    assert.ok(result.layout.edges.every(placed => placed.edge.style.hidden));
    assert.doesNotMatch(result.svg, /data-edge="/);
    assert.match(result.svg, /Dispatch ticket/);
  }
});
