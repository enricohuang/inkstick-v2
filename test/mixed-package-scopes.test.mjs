import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, render, rendererNames } from '@inkstick/core';

const example = await readFile(new URL('../examples/mixed-package-scopes.ink', import.meta.url), 'utf8');

test('multiline stencil scopes retain their brace origins, children and graphical links', () => {
  const result = compileText(example);
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  assert.equal(result.input.type, 'package');
  assert.deepEqual(result.input.nodes.map(({ id, kind, parent, descriptionShape, container }) =>
    [id, kind, parent, descriptionShape, container]), [
    ['Intake', 'group', undefined, 'component', undefined],
    ['Counters', 'package', 'Intake', undefined, true],
    ['Manifest', 'group', undefined, 'artifact', true],
    ['Archive', 'package', undefined, undefined, true],
  ]);
  assert.deepEqual(result.input.edges.map(({ kind, from, to, navigation }) => [kind, from, to, navigation]), [
    ['view-connection', 'Intake', 'Manifest', 'target'], ['view-connection', 'Manifest', 'Archive', 'target'],
  ]);
  assert.deepEqual(result.sourceMap['nodes.0.descriptionShape'], { line: 2, column: 1 });
  assert.deepEqual(result.sourceMap['nodes.2.container'], { line: 5, column: 42 });
});

for (const [keyword, family] of [['component', 'component'], ['artifact', 'deployment']]) {
  test(`nested ${keyword} retains its typed description reader and solid dependency`, () => {
    const result = compileText(`package Vault {\n  ${keyword} Manifest\n}\nManifest --> Vault`);
    assert.ok(result.ok, JSON.stringify(result.diagnostics));
    assert.equal(result.input.type, family);
    assert.equal(result.input.nodes[1].kind, keyword);
    assert.equal(result.input.nodes[1].parent, 'Vault');
    assert.equal(result.input.edges[0].kind, 'dependency');
    assert.equal(result.input.edges[0].style.line, 'solid');
  });
}

test('native braces and mixing refusals point to their physical tokens', () => {
  const refused = [
    ['class Manifest\npackage "Receipt vault" as Vault\nManifest --> Vault', 'The Class reader requires package brace bodies.', 2, 28],
    ['class Manifest\npackage Vault', 'Packages in a class diagram require a brace body.', 2, 9],
    ['package Vault {}\n  artifact Manifest', 'A visual container in Class/Object source requires a brace body.', 2, 3],
    ['component Manifest {}\npackage Vault {}', 'This visual scope requires separate brace lines in the Class reader.', 1, 20],
    ['package Vault {}\nusecase Manifest', 'Mixed classifiers/objects and description/state elements require allowmixing.', 2, 1],
  ];
  for (const [source, message, line, column] of refused) {
    const result = compileText(source);
    assert.equal(result.ok, false, source);
    const [diagnostic] = result.diagnostics;
    assert.deepEqual([diagnostic.code, diagnostic.message, diagnostic.location], ['text-syntax', message, { line, column }]);
  }
});

test('explicit reader extensions preserve flat Package and inline visual options', () => {
  const classifier = compileText('diagram class\nclass Manifest\npackage Vault\ncomponent Panel {}\nManifest --> Panel');
  assert.ok(classifier.ok, JSON.stringify(classifier.diagnostics));
  assert.equal(classifier.input.nodes[2].descriptionShape, 'component');
  assert.equal(classifier.input.edges[0].kind, 'view-connection');
  const component = compileText('diagram component\ncomponent Manifest\npackage Vault {}\nManifest --> Vault');
  assert.ok(component.ok);
  assert.equal(component.input.nodes[0].kind, 'component');
  assert.equal(component.input.edges[0].kind, 'dependency');
  const useCase = compileText('diagram use-case\nusecase Manifest\npackage Vault {}\nManifest --> Vault');
  assert.ok(useCase.ok);
  assert.equal(useCase.input.edges[0].kind, 'view-connection');
});

for (const renderer of rendererNames) {
  test(`${renderer} renders both stencil shapes from native scope source`, async () => {
    const result = await render(example, { renderer });
    assert.match(result.svg, /data-description-shape="component"/);
    assert.match(result.svg, /data-description-shape="artifact"/);
    assert.match(result.svg, /attach receipt/);
  });
}
