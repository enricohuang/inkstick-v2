import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, render, rendererNames } from '@inkstick/core';

const base = 'class Crate\nclass Seal\nCrate -- Seal\n(Crate, Seal) ';
const positions = result => result.diagnostics.map(({ code, location }) => [code, location.line, location.column]);

test('bracketed options are diagnosed at the opening with direction origins preserved', () => {
  const result = compileText(base + '..[#tomato]left..> Checklist : inspection');
  assert.equal(result.ok, true);
  assert.deepEqual(positions(result), [['text-attachment-layout-noop', 4, 26], ['text-attachment-style-noop', 4, 17]]);
  assert.deepEqual(result.input.edges[0].associationAttachment, { node: 'Checklist', label: 'inspection', navigation: 'target' });
  const glued = compileText(base + '..[hidden]Checklist');
  assert.deepEqual(positions(glued), [['text-attachment-style-noop', 4, 17]]);
  assert.equal(glued.input.edges[0].associationClass, 'Checklist');
  const invalid = compileText(base + '..[thickness=0].. Checklist');
  assert.equal(invalid.ok, false);
  assert.deepEqual(positions(invalid), [['text-syntax', 4, 18]]);
  assert.match(invalid.diagnostics[0].message, /positive integer/);
});

test('the compact Class example retains exactly the measured tether without options', async () => {
  const source = await readFile(new URL('../examples/association-tuple-brackets.ink', import.meta.url), 'utf8');
  const plain = source.replace('left[#tomato]', '');
  for (const renderer of rendererNames) {
    const authored = await render(source, { renderer });
    const ordinary = await render(plain, { renderer });
    assert.equal(authored.svg, ordinary.svg);
    assert.match(authored.svg, /data-association-class="Checklist"/);
  }
});
