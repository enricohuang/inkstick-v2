import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { diagram, parseModel, render, rendererNames, validateModel } from '@inkstick/core';

const example = JSON.parse(await readFile(new URL('../examples/profile.json', import.meta.url), 'utf8'));

test('a Stereotype definition can describe multiple candidate Extensions', () => {
  const profile = diagram('profile', { title: example.title })
    .node('stereotype', 'audit', 'Audited', { attributes: ['owner: String'], constraints: ['owner is specified'] })
    .node('stereotype', 'critical', 'Critical')
    .node('metaclass', 'class', 'Class').node('metaclass', 'component', 'Component')
    .connect('audit', 'class', 'extension').connect('audit', 'component', 'extension')
    .connect('critical', 'audit', 'generalization').build();
  assert.deepEqual(profile, parseModel(example));
});

test('an Extension validates its semantic endpoint roles', () => {
  const reversed = { ...example, edges: [{ kind: 'extension', from: 'class', to: 'audit' }] };
  assert.equal(validateModel(reversed).diagnostics[0].code, 'profile-extension');
  assert.equal(validateModel(reversed).diagnostics[0].path, 'edges.0');
});

for (const renderer of rendererNames) test(`Profile definition notation in ${renderer}`, async () => {
  const { layout, svg } = await render(example, { renderer });
  assert.equal(layout.nodes[0].header[0].text, '«stereotype»');
  assert.equal(layout.nodes[2].header[0].text, '«metaclass»');
  assert.match(svg, /owner is specified/);
  assert.equal((svg.match(/data-kind="extension" data-source-marker="none" data-target-marker="triangle-filled"/g) ?? []).length, 2);
  assert.match(svg, /data-kind="generalization" data-source-marker="none" data-target-marker="triangle"/);
});
