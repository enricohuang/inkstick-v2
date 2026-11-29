import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, exportXmi, render, rendererNames } from '@inkstick/core';

const example = await readFile(new URL('../examples/folded-description-source.ink', import.meta.url), 'utf8');

test('File and Folder declarations form named scopes inside a typed Package', () => {
  const result = compileText(example);
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  assert.equal(result.input.type, 'deployment');
  assert.deepEqual(result.input.nodes.map(({ id, kind, parent, descriptionShape }) =>
    [id, kind, parent, descriptionShape]), [
    ['Archive', 'package', undefined, 'package'], ['Shelf', 'group', 'Archive', 'folder'],
    ['Docket', 'group', 'Shelf', 'file'], ['Slip', 'group', undefined, 'file'],
  ]);
  assert.deepEqual(result.input.nodes[2].qualifiedName, ['Archive', 'Shelf', 'Docket']);
  assert.deepEqual(result.input.edges[0], {
    from: 'Slip', to: 'Docket', kind: 'view-connection', label: 'file the signed copy',
    navigation: 'target', layout: { direction: 'right' },
  });
  assert.deepEqual(result.sourceMap['nodes.0.label'], { line: 2, column: 9 });
  assert.deepEqual(result.sourceMap['nodes.2.descriptionShape'], { line: 4, column: 5 });
  assert.equal(exportXmi(result.input).packageCount, 1);
});

for (const [shape, open] of [['file', 13], ['folder', 15]]) {
  test(`${shape} chooses visual scope or leaf from the surrounding declarations`, () => {
    const leaf = compileText(`${shape} "Review queue"`);
    assert.ok(leaf.ok);
    assert.equal(leaf.input.type, 'deployment');
    assert.deepEqual(leaf.input.nodes[0].qualifiedName, ['Review queue']);
    const scope = compileText(`${shape} Docket {\n}`);
    assert.ok(scope.ok);
    assert.equal(scope.input.type, 'class');
    assert.equal(scope.input.nodes[0].container, true);
    assert.deepEqual(scope.sourceMap['nodes.0.container'], { line: 1, column: open });
    const rejected = compileText(`class Clerk\n  ${shape} Docket`);
    assert.equal(rejected.diagnostics[0].message, 'A visual container in Class/Object source requires a brace body.');
    assert.deepEqual(rejected.diagnostics[0].location, { line: 2, column: 3 });
  });
}

test('ordinary Package scope and Sequence participant aliases retain their readers', () => {
  const packageSource = 'package Ledger {\nfolder Entry {\n}\n}';
  const native = compileText(packageSource);
  const explicit = compileText('diagram package\n' + packageSource);
  assert.ok(native.ok && explicit.ok);
  assert.equal(native.input.nodes[0].descriptionShape, undefined);
  assert.equal(explicit.input.nodes[0].descriptionShape, 'package');
  const sequence = compileText('participant File\nFile -> 17');
  assert.ok(sequence.ok);
  assert.equal(sequence.input.type, 'sequence');
});

test('State view connections retain their graphical ends and literal caption', () => {
  const native = compileText('state Ready\nfolder Archive {\n}\nReady --> Archive');
  assert.equal(native.diagnostics[0].message, 'Mixed classifiers/objects and description/state elements require allowmixing.');
  assert.deepEqual(native.diagnostics[0].location, { line: 1, column: 1 });
  const source = 'diagram state\nstate Ready\nfolder Archive {\n}\nReady --> Archive : [keep the copy]';
  const explicit = compileText(source);
  assert.ok(explicit.ok, JSON.stringify(explicit.diagnostics));
  const { from, to, kind, label, guard } = explicit.input.edges[0];
  assert.deepEqual([from, to, kind, label, guard], ['Ready', 'Archive', 'view-connection', '[keep the copy]', undefined]);
});

for (const renderer of rendererNames) {
  test(`${renderer} renders folded source with all three measured outlines`, async () => {
    const { svg } = await render(example, { renderer });
    for (const shape of ['file', 'folder', 'package']) assert.ok(svg.includes(`data-description-fold="${shape}"`));
    assert.match(svg, /Signed docket/);
  });
}
