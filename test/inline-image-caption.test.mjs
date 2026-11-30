import assert from 'node:assert/strict';
import test from 'node:test';
import { diagram, inlineImage, parseRichText, richPlainText, validate } from '@inkstick/core';
import { serializeRichRuns } from '../dist/rich-text.js';

const image = inlineImage('<svg viewBox="0 0 12 9"><path d="M1 1h8v6H1z"/></svg>');

test('a linked image keeps its authored source key, offset and link on replay', () => {
  const caption = 'View [[https://example.org/gate{Schedule} Dock <img:"dock map.svg"{scale=0.5}>]] ready';
  const graphic = parseRichText(caption).runs.find(run => run.image);
  assert.equal(graphic.offset, caption.indexOf('<img:'));
  assert.deepEqual(graphic.image, { source: 'dock map.svg', scale: 0.5 });
  assert.deepEqual(graphic.style, { href: 'https://example.org/gate', underline: true, tooltip: 'Schedule' });
  assert.deepEqual(parseRichText(serializeRichRuns([graphic])).runs[0].image, graphic.image);
  assert.equal(richPlainText(caption), 'View Dock  ready');
});

test('a canonical image catalog validates any authored caption using the same source key', () => {
  const model = diagram('class', { textFormat: 'creole', images: { 'dock.svg': image } })
    .class('Gate', 'Gate <img:dock.svg>').toJSON();
  assert.deepEqual(model.images, { 'dock.svg': image });
  assert.equal(validate(model).ok, true);
  const large = validate({ ...model, title: '<img:dock.svg{scale=9000}>' });
  assert.equal(large.ok, false);
  assert.equal(large.diagnostics[0].code, 'rich-text-unsupported');
});

test('markup diagnostics use original source positions and treat code fences literally', () => {
  const missing = validate('title\nGate is ready\nSee <img:map.svg>\nend title\nclass Gate');
  assert.equal(missing.ok, true);
  assert.equal(missing.diagnostics[0].code, 'rich-image-missing');
  assert.deepEqual(missing.diagnostics[0].location, { line: 3, column: 5 });
  const fenced = validate('title\n<code>\n<img:map.svg>\n</code>\nend title\nclass Gate');
  assert.deepEqual(fenced.diagnostics, []);
  const invalid = validate('title Go <img:map.svg{scale=0}>\nclass Gate');
  assert.equal(invalid.ok, false);
  assert.equal(invalid.diagnostics[0].code, 'text-syntax');
});
