import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { compileText, createMemoryIncludeResolver, extractDiagramMetadata, parseText, render } from '@inkstick/core';

const example = await readFile(new URL('../examples/source-legacy-endpoint-names.ink', import.meta.url), 'utf8');

test('literal classic alias names allocate safe IDs while preserving exact qualified-name segments', async () => {
  const model = parseText(example);
  assert.deepEqual(model.nodes.map(node => [node.id, node.label, node.qualifiedName]), [
    ['_legacy_1', '', undefined],
    ['_legacy_2', '核对申请', ['审核']],
    ['_legacy_3', 'Prepare receipt', ['records.archive']],
    ['_legacy_4', 'Retain a copy', ['42']],
    ['_legacy_5', '', undefined],
  ]);
  assert.deepEqual(model.edges.map(edge => [edge.from, edge.to]), [
    ['_legacy_1', '_legacy_2'], ['_legacy_2', '_legacy_3'], ['_legacy_3', '_legacy_4'], ['_legacy_4', '_legacy_5'],
  ]);
  for (const renderer of ['inkstick','excalidraw']) {
    const { svg } = await render(example, { renderer, metadata: true });
    assert.deepEqual(extractDiagramMetadata(svg).model, model);
    assert.match(svg, /Prepare receipt/);
  }
});

test('supplementary names, keywords with dots and unaliased labels keep distinct grammar roles', () => {
  const text = '(*) --> "Review" as 𝒜42\n𝒜42 --> "Archive" as if.stage\nif.stage --> "legal-review notes"\n--> (*)';
  const parsed = compileText(text);
  assert.equal(parsed.ok, true);
  const model = parseText(text);
  assert.deepEqual(model.nodes.filter(node => node.qualifiedName).map(node => node.qualifiedName), [['𝒜42'], ['if.stage']]);
  assert.equal(model.nodes[3].label, 'legal-review notes');
  assert.equal(parsed.sourceMap['nodes.1.qualifiedName.0'].column, text.indexOf('𝒜42') + 1);
});

test('ASCII underscore aliases reserve canonical IDs and report the physical include location', () => {
  const source = '  (*) --> "Print receipt" as _legacy_1\n_legacy_1 --> (*)';
  const include = createMemoryIncludeResolver({ actions: source });
  const result = compileText('!include actions', { include });
  assert.equal(result.ok, true);
  assert.deepEqual(result.input.nodes.map(node => node.id), ['_legacy_2','_legacy_1','_legacy_3']);
  const warning = result.diagnostics.find(row => row.code === 'legacy-alias-extension');
  assert.equal(warning.location.file, 'actions');
  assert.equal(warning.location.column, source.indexOf('_legacy_1') + 1);
});

test('malformed alias punctuation is diagnosed at the first disallowed unit', () => {
  for (const name of ['step-name', 'a😀', 'a/b', 'a:b', 'a b']) {
    const text = `(*) --> "Audit" as ${name}\n--> (*)`;
    const result = compileText(text);
    assert.equal(result.ok, false);
    assert.equal(result.diagnostics[0].code, 'text-syntax');
    const invalid = name === 'a b' ? 'b' : name.match(/[-😀/:]/u)[0];
    assert.equal(result.diagnostics[0].location.column, text.indexOf(invalid, text.indexOf(' as ')) + 1);
  }
});
