import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { extractDiagramMetadata, getRenderingBackend, parseRichText, render, rendererNames, richPlainText, validate } from '@inkstick/core';
import { serializeRichRuns } from '../dist/rich-text.js';

const example = JSON.parse(readFileSync(new URL('../examples/emoji-captions.json', import.meta.url), 'utf8'));

test('emoji reference runs preserve casing, linked source offsets and missing placeholders', () => {
  const caption = 'Late [[https://example.org/dock{Checklist} Ready <:SMILE:>]] <:not_a_catalogued_emoji:>';
  const [known, missing] = parseRichText(caption).runs.filter(run => run.emoji);
  assert.deepEqual(known.emoji, { name: 'SMILE' });
  assert.equal(known.offset, caption.indexOf('<:SMILE:>'));
  assert.equal(known.style.href, 'https://example.org/dock');
  assert.equal(known.style.tooltip, 'Checklist');
  assert.equal(missing.text, '¿not_a_catalogued_emoji?');
  assert.equal(richPlainText(caption), 'Late Ready  ¿not_a_catalogued_emoji?');
  assert.deepEqual(parseRichText(serializeRichRuns([known])).runs[0].emoji, known.emoji);
});

test('emoji validation marks physical unknown names, invalid colors and footprint bounds', () => {
  const result = validate('title Gate <#mystery:not_a_catalogued_emoji:>\nclass Dispatch');
  assert.equal(result.ok, true);
  assert.deepEqual(result.diagnostics.map(row => [row.code, row.location]), [
    ['rich-emoji-missing', { line: 1, column: 12 }],
    ['rich-emoji-color-noop', { line: 1, column: 12 }],
  ]);
  assert.equal(validate('title <size:6000><:smile:></size>\nclass Dispatch').diagnostics[0].code, 'text-unsupported');
});

for (const renderer of rendererNames) {
  test(`${renderer} draws shared original emoji artwork with visible and passive credit`, async () => {
    const size = getRenderingBackend(renderer, 'creole').text.measure('<size:18><:smile:></size>');
    assert.equal(size, 27);
    const result = await render(example, { renderer, metadata: false });
    assert.equal(extractDiagramMetadata(result.svg), undefined);
    assert.equal((result.svg.match(/data-sprite-definition="emoji:1f604:color"/g) ?? []).length, 1);
    assert.equal((result.svg.match(/data-emoji-code="1f604"/g) ?? []).length, 2);
    assert.match(result.svg, /data-inkstick-emoji-license="true"[^>]*>Twemoji artwork/);
    assert.match(result.svg, /<a href="https:\/\/github\.com\/jdecked\/twemoji"/);
    assert.match(result.svg, /<a href="https:\/\/creativecommons\.org\/licenses\/by\/4\.0\/legalcode"/);
    assert.ok(result.document.blocks.filter(block => block.role === 'footer').length >= 2);
  });
}

test('literal code and missing names produce neither emoji artwork nor its credit', async () => {
  const source = 'title\n<code>\n<:smile:>\n</code>\nend title\nclass "Ready <:not_a_catalogued_emoji:>" as Dock';
  const result = await render(source);
  assert.doesNotMatch(result.svg, /data-inkstick-emoji-license|data-emoji-code/);
  assert.match(result.svg, /¿not_a_catalogued_emoji\?/);
});
