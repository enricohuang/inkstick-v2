import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import {
  exportHtml, extractDiagramMetadata, render, renderPdf, renderPng, rendererNames,
  svgToEps, svgToLatex, svgToVdx, svgsToPdf,
} from '@inkstick/core';
import { readPngChunks } from '../dist/png-chunks.js';

const license = readFileSync(new URL('../third_party/twemoji/LICENSE-GRAPHICS', import.meta.url), 'utf8');
const mathLicense = readFileSync(new URL('../third_party/mathjax-tex-font/OFL.txt', import.meta.url), 'utf8');
const source = 'title Dock scheduled <:smile:>\nclass Dispatch';
const attachment = 'inkstick-emoji-license.txt';
const mathAttachment = 'inkstick-math-font-license.txt';

function pngCredits(bytes, keyword = 'Copyright') {
  const prefix = Buffer.from(keyword + '\0', 'latin1');
  return [...readPngChunks(bytes)].filter(chunk =>
    chunk.type === 'iTXt' && chunk.data.subarray(0, prefix.length).equals(prefix));
}

function commentNotices(text) {
  const [, size, rows] = text.match(/^% Inkstick-Notices-UTF8-Hex: (\d+) bytes\n((?:% [\da-f]+\n)+)/m);
  const data = Buffer.from(rows.replace(/% |\n/g, ''), 'hex');
  assert.equal(data.length, Number(size));
  return data.toString('utf8');
}

function documentDescription(xml) {
  return new DOMParser().parseFromString(xml, 'application/xml')
    .getElementsByTagName('DocumentProperties')[0].getElementsByTagName('Desc')[0].textContent;
}

for (const renderer of rendererNames) {
  test(`${renderer} keeps the full artwork notice in PNG with or without source metadata`, async () => {
    for (const metadata of [false, true]) {
      const png = await renderPng(source, { renderer, metadata });
      const notices = pngCredits(png);
      assert.equal(notices.length, 1);
      assert.deepEqual([...notices[0].data.subarray(10, 14)], [0, 0, 0, 0]);
      const notice = notices[0].data.subarray(14).toString('utf8');
      assert.match(notice, /Twemoji artwork\nCopyright/);
      assert.ok(notice.endsWith(license));
      assert.equal(extractDiagramMetadata(png)?.source, metadata ? source : undefined);
    }
  });

  test(`${renderer} carries the same passive notice in print and vector artifacts`, async () => {
    const drawing = await render(source, { renderer, metadata: false });
    const eps = svgToEps(drawing.svg);
    const tex = svgToLatex(drawing.svg).tex;
    const vdx = svgToVdx(drawing.svg).xml;
    for (const notice of [commentNotices(eps), commentNotices(tex), documentDescription(vdx)]) {
      assert.ok(notice.endsWith(license));
      assert.equal(notice.split('Twemoji artwork\nCopyright').length, 2);
      assert.match(notice, /SIL OPEN FONT LICENSE/);
    }
    assert.doesNotMatch(eps + tex + vdx, /Inkstick-Metadata/);
    const ordinary = await render('class Dock', { renderer, metadata: false });
    assert.doesNotMatch(commentNotices(svgToEps(ordinary.svg)), /Twemoji artwork/);
    assert.doesNotMatch(commentNotices(svgToLatex(ordinary.svg).tex), /Twemoji artwork/);
    assert.doesNotMatch(documentDescription(svgToVdx(ordinary.svg).xml), /Twemoji artwork/);
  });
}

test('the HTML overview supplies the same credit and only includes graphics when requested', async () => {
  for (const overview of [true, false]) {
    const catalog = await exportHtml(source, { overview, metadata: false });
    const { text: html } = catalog.files.find(file => file.fileName === 'index.html');
    assert.equal(html.includes('data-inkstick-emoji-license="true"'), overview);
    assert.equal(html.includes('<a href="https://github.com/jdecked/twemoji"'), overview);
    assert.doesNotMatch(html, /<template id="inkstick-source"/);
  }
});

test('a print document retains passive artwork credit independently of edits', async () => {
  const authoring = await renderPdf(source, { metadata: true });
  assert.ok(authoring.includes(attachment));
  assert.ok(authoring.includes('inkstick-source-1.json'));
  const drawing = await render(source, { metadata: false });
  const ordinary = await render('class Dock', { metadata: false });
  const booklet = (await svgsToPdf([ordinary.svg, drawing.svg, drawing.svg])).toString('latin1');
  assert.ok(booklet.includes(attachment));
  assert.ok(!booklet.includes('inkstick-source-'));
  assert.match(booklet, /\/Count 3\b/);
});

test('literal emoji spellings and unresolved emoji names produce no artwork license', async () => {
  const missing = 'title Waiting <:not_a_catalogued_emoji:>\nclass Dock';
  const literal = { type: 'class', textFormat: 'plain', nodes: [{ id: 'Dock', kind: 'class', label: '<:smile:>' }] };
  for (const model of [missing, literal]) {
    assert.deepEqual(pngCredits(await renderPng(model)), []);
    assert.ok(!(await renderPdf(model)).includes(attachment));
  }
});

test('math and emoji licenses coexist in a PNG with editable source', async () => {
  const diagram = 'title Ready <:smile:> <math>x^2</math>\nclass Dispatch';
  const bytes = await renderPng(diagram, { metadata: true });
  const pictureCredits = pngCredits(bytes);
  const mathCredits = pngCredits(bytes, 'Math font notice');
  assert.equal(pictureCredits.length, 1);
  assert.equal(mathCredits.length, 1);
  assert.deepEqual([...mathCredits[0].data.subarray(17, 21)], [0, 0, 0, 0]);
  assert.ok(mathCredits[0].data.subarray(21).toString('utf8').endsWith(mathLicense));
  assert.equal(extractDiagramMetadata(bytes).source, diagram);
  assert.deepEqual(pngCredits(await renderPng('class Dispatch'), 'Math font notice'), []);
});

test('print, vector and HTML transports keep the formula font notice', async () => {
  const program = 'title Ready <math>x^2</math>\nclass Dispatch';
  const drawing = await render(program, { metadata: false });
  const pdf = await svgsToPdf([drawing.svg, drawing.svg]);
  assert.ok(pdf.includes(mathAttachment));
  assert.ok(!pdf.includes('inkstick-source-'));
  assert.ok(!(await renderPdf('class Dispatch')).includes(mathAttachment));
  for (const notice of [
    commentNotices(svgToEps(drawing.svg)), commentNotices(svgToLatex(drawing.svg).tex),
    documentDescription(svgToVdx(drawing.svg).xml),
  ]) {
    assert.ok(notice.endsWith(mathLicense));
    assert.equal(notice.split('Mathematical vector glyphs').length, 2);
  }
  const catalog = await exportHtml(program, { metadata: false });
  const html = catalog.files.find(file => file.fileName === 'index.html').text;
  assert.match(html, /data-inkstick-math-license="true"/);
  assert.doesNotMatch(html, /<template id="inkstick-source"/);
});
