import assert from 'node:assert/strict';
import test from 'node:test';
import { combineSourceCatalogs, compileText, createMemorySourceCatalog, preprocessText, preprocessTextAsync } from '@inkstick/core';

const first = createMemorySourceCatalog({ themes: { Dock: 'title Dock' }, standardLibraries: {
  parcel: { version: '3', source: 'Parcel examples', modules: { 'receipt.iuml': 'class Receipt' } },
} });
const second = createMemorySourceCatalog({ themes: { Yard: 'title Yard' }, standardLibraries: {
  parcel: { version: '1', modules: {} }, archive: { version: '2', modules: {} },
} });
const catalog = combineSourceCatalogs(first, second);

test('catalog queries provide JSON names and first-provider detail records', async () => {
  const source = 'libraries=%get_all_stdlib()\nthemes=%get_all_theme()\ndetails=%get_all_stdlib(detailed)';
  for (const result of [preprocessText(source, {catalog}), await preprocessTextAsync(source, {catalog})]) {
    assert.equal(result.ok, true);
    const [library, themes, details] = result.value.source.split('\n').map(row => JSON.parse(row.slice(row.indexOf('=') + 1)));
    assert.deepEqual(library, ['archive', 'parcel']);
    assert.ok(themes.includes('Dock') && themes.includes('Yard'));
    assert.deepEqual(details.parcel, { name: 'parcel', version: '3', source: 'Parcel examples' });
    assert.deepEqual(details.archive, { name: 'archive', version: '2', source: '' });
  }
});

test('catalog details work as typed expressions in normal source compilation', () => {
  const source = `!$catalog = %get_all_stdlib(%false())
!$names = %get_all_stdlib()
title $names[0] $catalog.parcel.version
!include <parcel/receipt>`;
  const result = compileText(source, { catalog });
  assert.equal(result.ok, true);
  assert.equal(result.input.title, 'archive 3');
  assert.equal(result.input.nodes[0].id, 'Receipt');
  const empty = compileText('title %get_all_stdlib()\nclass Receipt');
  assert.equal(empty.input.title, '[]');
});

test('catalog query arity errors point to the authored call', () => {
  for (const builtin of ['%get_all_theme(1)', '%get_all_stdlib(1,2)']) {
    const result = compileText(`title ${builtin}\nclass Host`);
    assert.equal(result.ok, false);
    assert.equal(result.diagnostics[0].code, 'text-syntax');
    assert.equal(result.diagnostics[0].location.line, 1);
    assert.equal(result.diagnostics[0].location.column, 7);
  }
});
