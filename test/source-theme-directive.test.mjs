import assert from 'node:assert/strict';
import test from 'node:test';
import { compileText, compileTextAsync, createMemorySourceCatalog, preprocessText } from '@inkstick/core';

const catalog = createMemorySourceCatalog({
  themes: { Harbor: { source: '!include caption.iuml', modules: { 'caption.iuml': 'title Harbor review\nskinparam BackgroundColor #f0f8fc' } } },
  standardLibraries: { palette: { modules: { 'styles/puml-theme-yard.puml': 'title Yard release' } } },
});

test('theme selection expands arguments once and retains relative source origins', () => {
  const source = '!$chosen = "Harbor"\n!theme $chosen\n!theme _none_\nclass Host';
  const result = compileText(source, { catalog });
  assert.equal(result.ok, true);
  assert.equal(result.input.title, 'Harbor review');
  assert.equal(result.input.styleRules.find(rule => rule.selector.target === 'page').style.background, '#f0f8fc');
  const origin = result.sourceMap.title;
  assert.equal(origin.file, 'theme:///Harbor/caption.iuml');
  assert.deepEqual(origin.expansionTrace.map(row => row.line), [2, 1]);
  const none = compileText('!theme _none_\nclass Host');
  assert.equal(none.ok, true);
  assert.equal(none.input.styleRules, undefined);
});

test('theme source can come from a standard-library location, quoted directory or URL', async () => {
  const standard = compileText('!theme yard from <palette/styles>\nclass Host', { catalog });
  assert.equal(standard.input.title, 'Yard release');
  const calls = [];
  const include = request => {
    calls.push(request.target);
    return { id: request.target, source: 'title Installed style' };
  };
  const local = compileText('!theme Review from "local themes"\nclass Host', { include });
  assert.equal(local.input.title, 'Installed style');
  const remote = await compileTextAsync('!theme Dock from https://example.org/styles\nclass Host', { include: async request => include(request) });
  assert.equal(remote.input.title, 'Installed style');
  assert.deepEqual(calls, ['local themes/puml-theme-Review.puml', 'https://example.org/styles/puml-theme-Dock.puml']);
});

test('theme input errors use the normal source resolver location and limits', () => {
  for (const [source, message] of [
    ['!theme', /Missing theme name/], ['!theme bad/name', /slash separators/],
    ['!theme valid from', /Missing theme location/], ['!theme valid from <library', /Unclosed standard-library theme/],
    ['!theme Outside', /was not found/],
  ]) {
    const result = preprocessText(source, { sourceName: 'host.ink', catalog });
    assert.equal(result.ok, false);
    assert.equal(result.diagnostics[0].code, 'text-syntax');
    assert.match(result.diagnostics[0].message, message);
    assert.equal(result.diagnostics[0].location.file, 'host.ink');
  }
  const recursive = createMemorySourceCatalog({ themes: { loop: '!theme loop' } });
  const exhausted = preprocessText('!theme loop', { catalog: recursive, limits: { callDepth: 2 } });
  assert.equal(exhausted.ok, false);
  assert.equal(exhausted.diagnostics[0].code, 'text-unsupported');
  assert.match(exhausted.diagnostics[0].message, /depth exceeded/);
});
