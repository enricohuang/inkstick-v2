import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { applyStyleRules, compileDocumentSetAsync, compileText, createMemoryIncludeResolver } from '@inkstick/core';

const studio = await readFile(new URL('../examples/source-styles/studio.skin', import.meta.url), 'utf8');

test('the final skin before the first element supplies defaults and retains the stylesheet origin', () => {
  const deck = studio.replace('#d6e7f4', '#f3e0c9');
  const include = createMemoryIncludeResolver({ 'studio.skin': studio, 'deck.skin': deck });
  const result = compileText('title Delivery\nskin studio\nSKIN deck\nclass Folder\n  skin studio', {
    sourceName: 'plan.ink', include,
  });
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  const [node] = applyStyleRules(result.input).nodes;
  assert.equal(node.style.background, '#f3e0c9');
  assert.equal(node.style.color, '#385a73');
  assert.deepEqual(result.diagnostics.map(row => [row.code, row.location]), [
    ['source-skin-after-style', { file: 'plan.ink', line: 5, column: 3 }],
  ]);
  const selected = Object.values(result.sourceMap).filter(row => row.file?.endsWith('.skin'));
  assert.ok(selected.length);
  assert.ok(selected.every(row => row.file === 'deck.skin'));
});

test('a malformed inactive skin still reports its complete-root validation', () => {
  const result = compileText('header Handoff\nskin partial\nclass Folder', {
    include: createMemoryIncludeResolver({ 'partial.skin': 'root { BackgroundColor #fcfafa }' }),
  });
  assert.equal(result.ok, false);
  assert.equal(result.diagnostics[0].location.line, 2);
  assert.match(result.diagnostics[0].message, /missing FontName, FontSize/);
  assert.equal(compileText('skin -> Bob: Send').ok, true);
});

test('implicit defaults are opt-in and independent per envelope', async () => {
  const dark = studio.replace('#d6e7f4', '#bdcadd');
  const seen = [];
  const include = async ({ target }) => {
    seen.push(target);
    return { id: target, source: target === 'plantuml.skin' ? studio : dark };
  };
  const input = '@startuml early\nskin evening\nclass Intake\n@enduml\n@startuml later\nclass Summary\n@enduml';
  const packet = await compileDocumentSetAsync(input, { implicitSkin: true, include });
  assert.ok(packet.ok, JSON.stringify(packet.diagnostics));
  assert.deepEqual(seen, ['evening.skin', 'plantuml.skin']);
  assert.deepEqual(packet.input.documents.map(({ diagram }) => applyStyleRules(diagram).nodes[0].style.background),
    ['#bdcadd', '#d6e7f4']);
  const plain = compileText('class Summary', { include: () => assert.fail('Unexpected ambient lookup') });
  assert.ok(plain.ok);
});
