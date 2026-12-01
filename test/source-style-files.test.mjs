import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import {
  applyStyleRules, compileDocumentSetAsync, compileText, compileTextAsync, createFileIncludeResolver, preprocessText,
} from '@inkstick/core';

test('a stylesheet contributes ordinary ordered rules and keeps its own source locations', async () => {
  const file = new URL('../examples/source-styles/handoff.ink', import.meta.url);
  const source = await readFile(file, 'utf8');
  const sourceName = fileURLToPath(file), include = createFileIncludeResolver();
  const result = compileText(source, { sourceName, include });
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  assert.equal(applyStyleRules(result.input).nodes[0].style.background, '#f3ead9');
  assert.equal(result.sourceMap['styleRules.0'].file, fileURLToPath(new URL('review.css', file)));
  assert.equal(result.sourceMap['styleRules.0'].line, 2);
  assert.equal(result.sourceMap['nodes.0'].line, 3);
  const expanded = preprocessText(source, { sourceName, include });
  assert.ok(expanded.ok);
  assert.match(expanded.value.source, /<style file="review.css">/);
  const asyncResult = await compileTextAsync(source, { sourceName, include: async request => include(request) });
  assert.ok(asyncResult.ok);
  assert.deepEqual(asyncResult.input, result.input);
});

test('style commands are active per document and passive in notes and stylesheet contents', async () => {
  const source = '@startuml office\n<style file=office.css>\nclass Staff\n@enduml\n'
    + '@startuml depot\n<style file=depot.css>\nclass Stock\n@enduml';
  const catalog = { 'office.css': '#fed', 'depot.css': '#def' };
  const packet = await compileDocumentSetAsync(source, {
    include: async ({ target }) => ({ id: target, source: `class { BackgroundColor ${catalog[target]} }` }),
  });
  assert.ok(packet.ok, JSON.stringify(packet.diagnostics));
  assert.deepEqual(packet.input.documents.map(({ diagram }) => applyStyleRules(diagram).nodes[0].style.background),
    ['#ffeedd', '#ddeeff']);
  const note = compileText('A -> B: dispatch\nnote over A\n<style file=unused.css>\nend note', {
    include: () => assert.fail('Literal note content tried to load a stylesheet'),
  });
  assert.ok(note.ok, JSON.stringify(note.diagnostics));
  const rejected = compileText('  <style file=blocked.css>\nclass Staff', {
    include: () => ({ id: 'blocked.css', source: '\n!include other.css' }),
  });
  assert.equal(rejected.ok, false);
  assert.deepEqual(rejected.diagnostics[0].location, { file: 'blocked.css', line: 2, column: 1 });
  assert.match(rejected.diagnostics[0].message, /raw CSS/);
});
