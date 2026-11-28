import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { diagram, parseModel, render, renderPage, renderPages, renderText, StyleRuleSchema, validate } from '@inkstick/core';

const classSheet = { type: 'class', nodes: [] };
const sequenceSheet = { type: 'sequence', participants: [], events: [] };
const tags = (root, name) => Array.from(root.getElementsByTagName(name));
const rows = view => tags(new DOMParser().parseFromString(view.svg, 'image/svg+xml'), 'g')
  .filter(node => node.getAttribute('data-document-block') === 'notice');
const glyphs = notice => tags(notice, 'text');

test('A notice alone admits an empty Class or Sequence body and uses measured sheet bounds', async () => {
  for (const sheet of [classSheet, sequenceSheet]) {
    const model = { ...sheet, notices: [{ text: 'Approved' }] };
    for (const [renderer, width] of [['inkstick', 117], ['excalidraw', 127]]) {
      const view = await render(model, { renderer });
      assert.deepEqual([view.width, view.height], [width, 106]);
      assert.deepEqual([view.document.body.width, view.document.body.height], [0, 0]);
      assert.equal(rows(view)[0].getAttribute('data-document-notice'), '0');
    }
    assert.equal(validate({ ...sheet, notices: [] }).ok, false);
  }
});

test('The zero-based notice index preserves order after headings and before a top legend', async () => {
  const model = { ...classSheet, title: 'Heading', legend: { text: 'Legend', position: 'top' },
    notices: ['First', 'Next', 'Final'].map(text => ({ text })) };
  const view = await render(model);
  assert.deepEqual(view.document.blocks.map(block => block.role), ['title', 'notice', 'notice', 'notice', 'legend']);
  assert.deepEqual(rows(view).map(notice => [notice.getAttribute('data-document-notice'), glyphs(notice)[0].textContent]), [
    ['0', 'First'], ['1', 'Next'], ['2', 'Final'],
  ]);
  assert.ok(view.document.blocks.at(-1).y < view.document.body.y);
});

test('An ID selector wins reusable defaults for one notice and its frame only', async () => {
  const model = { ...classSheet, notices: [{ text: 'First' }, { text: 'Second' }], styleRules: [
    { selector: { target: 'notice', id: 'notice-1', cascade: 'source-order' }, style: { text: { color: 'red' } } },
    { selector: { target: 'notice', diagram: 'class' }, style: { text: { color: 'green' } } },
    { selector: { target: 'notice-frame', id: 'notice-1' }, style: { color: '#34566d', width: 2 } },
  ] };
  const [first, second] = rows(await render(model));
  assert.equal(glyphs(first)[0].getAttribute('fill'), '#008000');
  assert.equal(glyphs(second)[0].getAttribute('fill'), '#ff0000');
  assert.equal(tags(first, 'path').length, 0);
  assert.ok(tags(second, 'path').some(path => path.getAttribute('stroke') === '#34566d'));
  assert.equal(StyleRuleSchema.safeParse({ selector: { target: 'page', id: 'notice-1' }, style: { background: 'white' } }).success, false);
});

test('Local formats preserve literal and emphasized notices through both renderer families and the terminal', async () => {
  const input = { ...classSheet, textFormat: 'creole', notices: [
    { text: '**Review** <b>Literal</b>', textFormat: 'plain', style: { text: { font: 'mono', size: 10 } } },
    { text: '**Approved**', textFormat: 'creole' },
  ] };
  for (const renderer of ['inkstick', 'excalidraw']) {
    const [first, second] = rows(await render(input, { renderer }));
    assert.equal(glyphs(first)[0].textContent, '**Review** <b>Literal</b>');
    assert.equal(glyphs(first)[0].getAttribute('font-family'), 'Inkstick Mono');
    assert.equal(glyphs(second)[0].textContent, 'Approved');
    assert.ok(Number(glyphs(second)[0].getAttribute('stroke-width')) > 0);
  }
  const terminal = await renderText(input);
  assert.match(terminal.text, /\*\*Review\*\* <b>Literal<\/b>/);
  assert.match(terminal.text, /Approved/);
});

test('Local rich validation reports exact notice paths within a plain diagram', () => {
  const result = validate({ ...classSheet, notices: [{ text: 'Review\nOpen <font color>', textFormat: 'creole' }] });
  assert.equal(result.ok, false);
  assert.equal(result.diagnostics[0].code, 'rich-text-syntax');
  assert.equal(result.diagnostics[0].path, 'notices.0.text');
  assert.deepEqual(result.diagnostics[0].textLocation, { line: 2, column: 6 });
  assert.equal(validate({ ...classSheet, notices: [{ text: 'Open <font color>', textFormat: 'plain' }] }).ok, true);
});

test('The notice count is bounded and the same field works through the builder', async () => {
  const notices = Array.from({ length: 64 }, (_, index) => ({ text: `Item ${index}`, alignment: 'left' }));
  assert.equal(parseModel({ ...classSheet, notices }).notices.length, 64);
  assert.equal(validate({ ...classSheet, notices: [...notices, { text: 'Extra' }] }).ok, false);
  const built = diagram('class', { notices: [{ text: 'Scope' }] });
  assert.equal(glyphs(rows(await render(built))[0])[0].textContent, 'Scope');
});

test('Sequence notices expand on selected logical pages and retain the canonical template', async () => {
  const notice = { text: 'Sheet %page% of %lastpage%' };
  const sheet = { ...sequenceSheet, notices: [notice] };
  assert.equal(glyphs(rows(await render(sheet))[0])[0].textContent, notice.text);
  assert.equal(glyphs(rows(await renderPage(sheet, 1))[0])[0].textContent, 'Sheet 1 of 1');
  const pages = await renderPages({ ...sheet, participants: [{ id: 'Reader' }], events: [
    { type: 'message', from: 'Reader', to: 'Reader', label: 'Check' }, { type: 'page-break' },
    { type: 'message', from: 'Reader', to: 'Reader', label: 'Confirm' },
  ] });
  assert.deepEqual(pages.map(view => glyphs(rows(view)[0])[0].textContent), ['Sheet 1 of 2', 'Sheet 2 of 2']);
});

test('The runnable notice example keeps its own frame above the ordinary drawing', async () => {
  const source = JSON.parse(await readFile(new URL('../examples/document-notices.json', import.meta.url), 'utf8'));
  const view = await render(source);
  const notices = view.document.blocks.filter(block => block.role === 'notice');
  assert.ok(notices[1].y + notices[1].height < view.document.body.y);
  assert.equal(glyphs(rows(view)[0])[0].getAttribute('font-family'), 'Inkstick Mono');
});
