import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, render } from '@inkstick/core';

test('inline State paint follows the measured stencil and ordinary caption roles', async () => {
  const source = await readFile(new URL('../examples/source-state-stencil-paints.ink', import.meta.url), 'utf8');
  const result = compileText(source);
  assert.equal(result.ok, true);
  const [, request, review, confirm, send] = result.input.nodes;
  assert.deepEqual(request.style, { background: 'aliceblue' });
  assert.deepEqual(review.style, {
    background: { kind: 'linear-gradient', from: 'gold', to: 'peachpuff', direction: 'vertical' },
    line: 'dashed', color: '#000080',
  });
  assert.equal(confirm.style, undefined);
  assert.equal(send.style.background.kind, 'linear-gradient');
  assert.deepEqual(result.diagnostics.map(row => [row.code, row.location.line]), [['text-state-symbol-noop', 5]]);
  for (const renderer of ['inkstick', 'excalidraw']) {
    const { svg } = await render(result.input, { renderer });
    assert.ok(svg.includes('data-state-symbol="input-pin"'));
    assert.ok(svg.includes('data-state-symbol="expansion-output"'));
    assert.match(svg, /<linearGradient\b/);
    assert.match(svg, /#f0f8ff/i);
  }
});

test('boundary colors keep source columns while a later declaration clears its earlier paint', () => {
  const style = compileText('state Intake {\n state Request <<inputPin>> #back:aliceblue;line:navy;text:purple\n}');
  assert.equal(style.ok, true);
  const pin = style.input.nodes[1];
  assert.deepEqual(pin.style, { background: '#f0f8ff' });
  assert.deepEqual(pin.headerTextStyle, { color: '#800080' });
  assert.equal(style.diagnostics[0].code, 'text-state-symbol-noop');
  assert.equal(style.sourceMap['nodes.1.style.color'], undefined);
  assert.equal(style.sourceMap['nodes.1.style.background'].column, 35);
  const cleared = compileText('state Render #red\nstate Render #text:purple : entry / reserve\nstate Render');
  assert.deepEqual(cleared.input.nodes[0].body, ['entry / reserve']);
  assert.equal(cleared.input.nodes[0].style, undefined);
  assert.equal(cleared.input.nodes[0].headerTextStyle, undefined);
  assert.equal(cleared.sourceMap['nodes.0.headerTextStyle.color'], undefined);
  const badStroke = compileText('state Render #red ##[fast]');
  assert.deepEqual(badStroke.diagnostics.map(row => [row.code, row.location.column]), [['text-syntax', 21]]);
});
