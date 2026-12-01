import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, render, rendererNames } from '@inkstick/core';

const base = 'class Parcel\nclass Scan\nScan -- Parcel\n';

test('a written left-facing tether head preserves physical slots and primary direction', () => {
  const result = compileText(base + '(Parcel, Scan) <..|> Review');
  assert.equal(result.ok, true);
  const [edge] = result.input.edges;
  assert.deepEqual([edge.from, edge.to, edge.kind], ['Scan', 'Parcel', 'association']);
  assert.deepEqual(edge.associationAttachment, {
    node: 'Review', navigation: 'source', endNotation: { target: 'generalization' },
  });
  for (const field of ['navigation', 'endNotation'])
    assert.deepEqual(result.sourceMap['edges.0.associationAttachment.' + field], { line: 4, column: 16 });
});

test('the interface tuple is runnable with three glyphs in both renderers', async () => {
  const example = await readFile(new URL('../examples/association-tuple-markers.ink', import.meta.url), 'utf8');
  const result = compileText(example);
  assert.equal(result.ok, true);
  assert.deepEqual(result.input.edges[0].associationAttachment.interfaces, {
    source: 'provided', middle: 'assembly-both', target: 'required',
  });
  assert.deepEqual(result.sourceMap['edges.0.associationAttachment.interfaces'], { line: 6, column: 16 });
  for (const renderer of rendererNames) {
    const { svg } = await render(example, { renderer });
    assert.match(svg, /data-association-class="Review"/);
    for (const slot of ['source', 'middle', 'target']) assert.match(svg, new RegExp('data-association-interface="' + slot + '"'));
  }
});

test('solid Object tether markers remain separate from its Instance link', () => {
  const result = compileText('object Parcel\nobject Scan\nobject Review\n(Parcel, Scan) o--* Review');
  assert.equal(result.ok, true);
  assert.deepEqual(result.input.edges[0], {
    from: 'Parcel', to: 'Scan', kind: 'link', associationAttachment: {
      node: 'Review', style: { line: 'solid' }, endNotation: { source: 'aggregation', target: 'composition' },
    },
  });
});
