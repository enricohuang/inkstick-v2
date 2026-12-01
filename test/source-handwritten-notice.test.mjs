import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { compileText, extractDiagramMetadata, render, rendererNames } from '@inkstick/core';

const example = await readFile(new URL('../examples/source-handwritten-notice.ink', import.meta.url), 'utf8');
const message = "Please use '!option handwritten true' to enable handwritten";

test('legacy handwriting emits one located plain-text notice and a warning for each declaration', () => {
  const source = 'skinparam handwritten true\n' + example;
  const result = compileText(source);
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  assert.deepEqual(result.diagnostics.map(row => [row.code, row.location.line, row.location.column]), [
    ['text-style-noop', 1, 1], ['text-style-noop', 3, 1],
  ]);
  assert.deepEqual(result.sourceMap['notices.0.text'], { line: 1, column: 1 });
  assert.equal(result.input.notices.length, 1);
  assert.equal(result.input.notices[0].text, message);
  assert.equal(result.input.notices[0].textFormat, 'plain');
  assert.equal(result.input.exportOptions.handwritten, false);
});

test('the notice uses measured bundled text and keeps the activated pen independent', async () => {
  for (const renderer of rendererNames) {
    const drawing = await render(example, { renderer, metadata: true });
    const xml = new DOMParser().parseFromString(drawing.svg, 'image/svg+xml');
    const notice = Array.from(xml.getElementsByTagName('g')).find(group => group.getAttribute('data-document-notice') === '0');
    const [caption] = Array.from(notice.getElementsByTagName('text'));
    assert.equal(caption.textContent, message);
    assert.equal(caption.getAttribute('font-family'), 'Inkstick Mono');
    assert.equal(caption.getAttribute('font-size'), '10');
    assert.ok(drawing.document.blocks.find(block => block.role === 'notice').framed);
    assert.equal(extractDiagramMetadata(drawing.svg).model.exportOptions.handwritten, false);
  }
});

test('blocks keep physical warning locations and qualified forms leave no document notice', () => {
  const block = compileText('skinparam {\n  handwritten legacy\n}\nclass Dispatch');
  assert.ok(block.ok);
  assert.deepEqual(block.sourceMap['notices.0'], { line: 2, column: 3 });
  const noNotice = compileText('skinparam handwritten<<Claim>> true\nclass Dispatch');
  assert.ok(noNotice.ok);
  assert.equal(noNotice.input.notices, undefined);
  assert.equal(noNotice.diagnostics[0].message, 'Qualified handwritten skin parameters have no native effect.');
});
