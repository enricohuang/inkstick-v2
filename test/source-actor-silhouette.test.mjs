import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { applyStyleRules, compileText, parseText, renderPage, rendererNames } from '@inkstick/core';

const source = await readFile(new URL('../examples/source-actor-silhouette.ink', import.meta.url), 'utf8');
const sequence = 'actor Member\nparticipant Desk\nMember -> Desk: Return wrench';

test('compact ActorStyle selects a glyph on each page through both backends', async () => {
  const model = parseText(source);
  assert.equal(model.styleRules[0].style.actorStyle, 'hollow');
  for (const renderer of rendererNames) {
    const { svg } = await renderPage(model, 2, { renderer });
    assert.equal((svg.match(/data-actor-style="hollow"/g) ?? []).length, 2);
    assert.match(svg, /Close the loan/);
  }
});

test('compact ActorStyle keeps a physical include origin and applies in source order', () => {
  const expanded = compileText('!include glyphs.iuml\nskinparam actorStyle Awesome\n' + sequence,
    { include: () => ({ id: 'glyphs.iuml', source: '  skinparam actorStyle hollow' }) });
  assert.ok(expanded.ok);
  const at = expanded.sourceMap['styleRules.0.style.actorStyle'];
  assert.deepEqual([at.file, at.line, at.column], ['glyphs.iuml', 1, 24]);
  assert.equal(at.expansionTrace[0].line, 1);
  assert.equal(applyStyleRules(expanded.input).participants[0].style.actorStyle, 'awesome');
});

test('an ActorStyle fallback and an ignored qualified declaration have different outcomes', () => {
  const fallback = compileText('skinparam actorStyle cartoon\n' + sequence);
  const qualified = compileText('skinparam actorStyle<<staff>> hollow\n' + sequence);
  assert.equal(fallback.diagnostics[0].location.column, 22);
  assert.equal(fallback.input.styleRules[0].style.actorStyle, 'stickman');
  assert.equal(qualified.diagnostics[0].code, 'text-style-noop');
  assert.equal(qualified.input.styleRules, undefined);
});
