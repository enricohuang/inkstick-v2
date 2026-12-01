import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { compileText, parseText, render, rendererNames } from '@inkstick/core';

const source = await readFile(new URL('../examples/source-package-frame-suppression.ink', import.meta.url), 'utf8');
const stencil = 'package Tools {\n  class Wrench\n}';

test('source suppression retains child and dependency geometry with a located native warning', async () => {
  const result = compileText(source);
  assert.ok(result.ok);
  assert.deepEqual(result.diagnostics.map(d => [d.code, d.path, d.location.line, d.location.column]),
    [['text-native-render-failure', 'nodes.0.style.packageFrame', 2, 24]]);
  assert.equal(result.input.nodes.find(node => node.id === 'Counter').style.packageFrame, false);
  assert.deepEqual(result.input.nodes.find(node => node.id === 'Records').style, { packageStyle: 'folder' });
  for (const renderer of rendererNames) {
    const { layout, svg } = await render(parseText(source), { renderer });
    assert.equal(layout.nodes.find(({ node }) => node.id === 'Counter').header.length, 0);
    assert.match(svg, /Loan receipt/);
    assert.deepEqual(layout.edges.map(({ edge }) => [edge.from, edge.to]), [['Counter', 'Records']]);
  }
});

test('suppressed legacy stencils lower to hidden frames for nonempty unreferenced Packages', () => {
  for (const variant of ['artifact', 'storage', 'agent']) {
    const result = compileText('skinparam packageStyle ' + variant + '\n' + stencil);
    assert.ok(result.ok);
    assert.equal(result.diagnostics.length, 0);
    assert.equal(result.input.nodes[0].style.packageFrame, false);
  }
});

test('a suppressed word used as a single label selects the ordinary visible Package', () => {
  const result = compileText('skinparam packageStyle storage\npackage Tools <<Artifact>> {}');
  assert.ok(result.ok);
  assert.equal(result.input.nodes[0].style.packageStyle, 'package');
  assert.equal(result.input.nodes[0].style.packageFrame, undefined);
  assert.equal(result.diagnostics.length, 0);
});
