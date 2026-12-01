import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, render, rendererNames } from '@inkstick/core';

const prefix = 'class Origin\nclass Relay\nOrigin -- Relay\n(Origin, Relay) .. ';

test('attachment suffixes retain the box identity and the physical warning markers', () => {
  const parsed = compileText(prefix + 'Checklist #back:unknown <<audit>> : Review');
  assert.equal(parsed.ok, true);
  assert.deepEqual(parsed.input.edges[0].associationAttachment, { node: 'Checklist', label: 'Review' });
  assert.deepEqual(parsed.diagnostics.map(item => [item.code, item.location.column]), [
    ['text-relationship-paint-noop', 36], ['text-relationship-paint-noop', 31],
    ['text-attachment-style-noop', 46], ['text-attachment-style-noop', 30],
  ]);
  const glued = compileText(prefix + 'Checklist#teal:Review');
  assert.deepEqual(glued.input.edges[0].associationAttachment, { node: 'Checklist', label: 'Review' });
  assert.equal(glued.diagnostics[0].location.column, 29);
  const invalid = compileText(prefix + 'Checklist<<>>');
  assert.equal(invalid.ok, false);
  assert.match(invalid.diagnostics[0].message, /standalone empty relationship stereotype/);
  assert.equal(invalid.diagnostics[0].location.column, 29);
});

test('the published suffix example draws the same tether as its plain source form', async () => {
  const source = await readFile(new URL('../examples/association-tuple-trailers.ink', import.meta.url), 'utf8');
  for (const renderer of rendererNames) {
    const styled = await render(source, { renderer });
    const plain = await render(source.replace(' #teal <<audit>>', ''), { renderer });
    assert.equal(styled.svg, plain.svg);
    assert.match(styled.svg, /Review empty return/);
  }
});
