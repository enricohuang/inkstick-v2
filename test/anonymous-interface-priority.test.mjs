import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, parseText, render, rendererNames } from '@inkstick/core';

const example = await readFile(new URL('../examples/anonymous-object-interface.ink', import.meta.url), 'utf8');

test('Object and Map owners retain their kinds and supply generic Realization clients', () => {
  const model = parseText(example);
  assert.equal(model.type, 'class');
  assert.equal(model.nodes[0].kind, 'object');
  assert.deepEqual(model.edges.map(edge => [edge.from, edge.kind, edge.realizationType]), [
    ['Station', 'realization', undefined], ['Station', 'realization', undefined],
  ]);
  assert.equal(model.nodes[1].label, 'newpage');
  const map = parseText('map Bay {\n  dock => 4\n}\nInspection ()-- Bay');
  assert.equal(map.nodes[0].objectNotation, 'map');
  assert.equal(map.edges[0].kind, 'realization');
  assert.equal(map.edges[0].linkNotation, undefined);
});

test('command words can caption a stem except a bare left remove or restore selector', () => {
  const source = 'class Station\nport ()- Station\nnewpage ()- Station\n' +
    'title ()- Station\nskinparam ()- Station\nremove ()- Missing\nrestore ()- Station\n' +
    '"remove" ()- Station\nStation -() restore';
  const result = compileText(source);
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  assert.equal(result.input.title, undefined);
  assert.deepEqual(result.input.nodes.slice(1).map(node => node.label), [
    'port', 'newpage', 'title', 'skinparam', '"remove"', 'restore',
  ]);
  assert.deepEqual(result.diagnostics.map(item => [item.code, item.location.line, item.location.column]), [
    ['text-notation-noop', 6, 1], ['text-notation-noop', 7, 1],
  ]);
});

test('inferred Class views require mixing for visual owners and preserve explicit reader boundaries', () => {
  const valid = parseText('allowmixing\nrectangle Station\nReader ()- Station');
  assert.equal(valid.type, 'class');
  assert.equal(valid.edges[0].kind, 'view-connection');
  const invalid = compileText('node Station\nReader ()- Station');
  assert.ok(!invalid.ok);
  assert.equal(invalid.diagnostics[0].code, 'text-syntax');
  assert.equal(invalid.diagnostics[0].location.line, 1);
  const explicit = compileText('diagram deployment\nnode Station\nReader ()- Station');
  assert.ok(!explicit.ok);
  assert.equal(explicit.diagnostics[0].code, 'text-unsupported');
  assert.equal(explicit.diagnostics[0].location.line, 3);
});

test('the Object-owned stems render as unheaded lines in both styles', async () => {
  for (const renderer of rendererNames) {
    const image = await render(example, { renderer });
    assert.equal((image.svg.match(/data-kind="realization" data-source-marker="none" data-target-marker="none"/g) ?? []).length, 2);
    assert.match(image.svg, />Sorting station</);
    assert.match(image.svg, />newpage</);
  }
});
