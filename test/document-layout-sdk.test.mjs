import assert from 'node:assert/strict';
import test from 'node:test';
import { getRenderingBackend, layoutDocument, parseText, render } from '@inkstick/core';

test('direct SDK composition uses the same body map as each renderer', async () => {
  const diagram = parseText('title Gate occupancy\ncaption Loading yard\nclass Gate\nclass Depot\nGate -- Depot');
  for (const renderer of ['inkstick', 'excalidraw']) {
    const drawn = await render(diagram, { renderer });
    const back = getRenderingBackend(renderer, diagram.textFormat);
    const measured = layoutDocument(diagram, drawn.layout.width, drawn.layout.height, back);
    assert.deepEqual(measured, drawn.document);
    assert.equal(measured.body.width, drawn.layout.width);
    assert.equal(measured.body.height, drawn.layout.height);
    assert.deepEqual(measured.blocks.map(block => block.kind), ['title', 'caption']);
    for (const block of measured.blocks) {
      assert.equal(block.role, block.kind);
      assert.ok(block.size > 0 && block.lineHeight > 0);
    }
  }
});

test('page-only specimens compose without a fake family body', () => {
  const diagram = parseText('title Measures\nlegend\nGate A\nendlegend');
  const result = layoutDocument(diagram, 0, 0, getRenderingBackend());
  assert.equal(result.body.width, 0);
  assert.equal(result.body.height, 0);
  assert.ok(result.width > 0 && result.height > 0);
  assert.ok(result.blocks.some(block => block.role === 'legend'));
});
