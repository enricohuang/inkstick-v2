import assert from 'node:assert/strict';
import test from 'node:test';
import { builtinThemeNames, compileText, createMemorySourceCatalog, preprocessText, render } from '@inkstick/core';

test('the complete named palette inventory is available to text and SDK callers', () => {
  assert.ok(Object.isFrozen(builtinThemeNames));
  assert.equal(builtinThemeNames.length, 44);
  assert.equal(builtinThemeNames[0], '_none_');
  assert.equal(builtinThemeNames.at(-1), 'vibrant');
  const listing = preprocessText('%get_all_theme()');
  assert.equal(listing.ok, true);
  assert.deepEqual(JSON.parse(listing.value.source), builtinThemeNames);
  const features = preprocessText('%feature("theme"),%feature("Style"),%feature("missing")');
  assert.equal(features.value.source, '1,1,0');
});

test('stock imports use ordinary page rules and expand their message helpers', async () => {
  const source = '!theme bluegray\nDriver -> Loader: $success("Slot confirmed")';
  const compilation = compileText(source);
  assert.ok(compilation.ok, JSON.stringify(compilation.diagnostics));
  assert.equal(compilation.diagnostics.length, 0);
  assert.match(compilation.input.events[0].label, /<color:#B5BD00>Slot confirmed<\/color>/);
  const result = await render(source);
  assert.equal(compilation.input.events[0].from, 'Driver');
  assert.equal(compilation.input.events[0].to, 'Loader');
  assert.match(result.svg, /#B5BD00/i);
});

test('explicit catalogs can shadow a built-in name without changing the inventory', () => {
  const catalog = createMemorySourceCatalog({ themes: { bluegray: 'title Explicit blue' } });
  const result = compileText('!theme bluegray\nclass Host', { catalog });
  assert.equal(result.input.title, 'Explicit blue');
  assert.equal(result.sourceMap.title.file, 'theme:///bluegray/puml-theme-bluegray.puml');
  const listing = preprocessText('%get_all_theme()', { catalog });
  assert.deepEqual(JSON.parse(listing.value.source), builtinThemeNames);
});
