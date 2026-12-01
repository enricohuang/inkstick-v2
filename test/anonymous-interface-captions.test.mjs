import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { compileText, render, rendererNames } from '@inkstick/core';

const example = await readFile(new URL('../examples/anonymous-interface-captions.ink', import.meta.url), 'utf8');

test('quoted end captions follow semantic endpoints and preserve source positions', () => {
  const result = compileText(example);
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  const [edge, reverse] = result.input.edges;
  assert.deepEqual([edge.sourceRole, edge.targetRole, edge.sourceMultiplicity, edge.targetMultiplicity],
    ['1', '2', undefined, undefined]);
  assert.equal(edge.label, 'verify >');
  assert.deepEqual(edge.labelPresentation, { visibility: 'public' });
  assert.equal(edge.labelDirection, undefined);
  assert.equal(reverse.label, '< accept');
  assert.equal(reverse.labelDirection, undefined);
  assert.deepEqual(result.sourceMap['edges.0.targetRole'], { line: 3, column: 8 });
  assert.deepEqual(result.sourceMap['edges.0.sourceRole'], { line: 3, column: 17 });
});

test('captions can supply the other end and retain text alignment escapes', () => {
  const result = compileText('class Post\nReader "dock" ()- Post : inspect\\ltransfer "parcel"');
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  const [edge] = result.input.edges;
  assert.equal(edge.targetRole, 'dock');
  assert.equal(edge.sourceRole, 'parcel');
  assert.equal(edge.label, 'inspect\ntransfer');
  assert.equal(edge.style.text.alignment, 'left');
});

test('one ignored endpoint stereotype has a located warning and leaves interface style selection empty', () => {
  const parsed = compileText(example);
  assert.ok(parsed.ok);
  assert.deepEqual(parsed.diagnostics.map(item => [item.code, item.location.line, item.location.column]), [
    ['text-notation-noop', 4, 10],
  ]);
  assert.ok(parsed.input.nodes.every(node => node.stereotype === undefined));
  assert.ok(parsed.input.nodes.every(node => node.spot === undefined));
  const styled = compileText('skinparam circleBackgroundColor<<Manual>> red\nclass Transfer\n' +
    'Reader <<Manual>> ()- Transfer');
  assert.ok(styled.ok);
  assert.equal(styled.input.styleRules, undefined);
  assert.deepEqual(styled.diagnostics.map(item => [item.code, item.location.line]), [
    ['text-style-noop', 1], ['text-notation-noop', 3],
  ]);
  const repeated = compileText('class Transfer\nReader <<Manual>> ()- Transfer <<Other>>');
  assert.ok(!repeated.ok);
  assert.equal(repeated.diagnostics[0].code, 'text-syntax');
  assert.equal(repeated.diagnostics[0].location.column, 32);
});

test('both styles display numeric roles and literal angle characters on the measured stems', async () => {
  for (const renderer of rendererNames) {
    const drawing = await render(example, { renderer });
    const dom = new DOMParser().parseFromString(drawing.svg, 'image/svg+xml');
    const runs = Array.from(dom.getElementsByTagName('text')).map(item => item.textContent);
    for (const value of ['1', '2', 'verify >', '< accept']) assert.ok(runs.includes(value), JSON.stringify(runs));
  }
});
