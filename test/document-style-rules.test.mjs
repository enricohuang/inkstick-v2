import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { diagram, parseModel, render, renderPages, StyleRuleSchema, styleTargets } from '@inkstick/core';

const sheet = { type: 'class', nodes: [] };
const rule = (target, style, selector = {}) => ({ selector: { target, ...selector }, style });
const text = (target, style, selector) => rule(target, { text: style }, selector);
const tags = (root, name) => Array.from(root.getElementsByTagName(name));
const reader = view => new DOMParser().parseFromString(view.svg, 'image/svg+xml');
const box = (view, role) => tags(reader(view), 'g').find(node => node.getAttribute('data-document-block') === role);
const glyph = (view, role) => tags(box(view, role), 'text')[0];
const stroke = (view, role, color) => tags(box(view, role), 'path').find(node => node.getAttribute('stroke') === color);

test('Canonical selectors accept all measured text and frame roles and validate paint-only boxes', () => {
  for (const role of ['title', 'header', 'footer', 'caption', 'legend']) {
    assert.ok(styleTargets.includes(role) && styleTargets.includes(`${role}-frame`));
    assert.ok(StyleRuleSchema.safeParse(text(role, { size: 24 })).success);
    assert.ok(StyleRuleSchema.safeParse(rule(`${role}-frame`, { color: 'blue' })).success);
    assert.equal(StyleRuleSchema.safeParse(text(`${role}-frame`, { size: 24 })).success, false);
    assert.equal(StyleRuleSchema.safeParse(rule(`${role}-frame`, { padding: 3 })).success, false);
  }
});

test('Frame rules change outline and background independently of text and sheet paint', async () => {
  for (const renderer of ['inkstick', 'excalidraw']) {
    const view = await render({ ...sheet, title: 'Review', styleRules: [
      text('title', { color: 'red', bold: true }),
      rule('title-frame', { background: 'aliceblue', color: '#123456', width: 2 }),
      rule('page', { background: 'ivory' }),
    ] }, { renderer });
    assert.equal(glyph(view, 'title').getAttribute('fill'), '#ff0000');
    assert.equal(stroke(view, 'title', '#123456').getAttribute('stroke-width'), '2');
    assert.equal(tags(reader(view), 'rect')[0].getAttribute('fill'), '#fffff0');
    assert.ok(tags(box(view, 'title'), 'path').some(node => node.getAttribute('fill') === '#f0f8ff'));
  }
});

test('Text properties merge individually before explicit fields and respect the diagram scope', async () => {
  const input = { ...sheet, header: { text: 'Review', style: { text: { color: 'red', size: undefined } } }, styleRules: [
    text('header', { color: 'blue', size: 22, bold: true }),
    text('header', { size: 40, bold: false }, { diagram: 'sequence' }),
  ] };
  const view = await render(input);
  assert.equal(glyph(view, 'header').getAttribute('fill'), '#ff0000');
  assert.equal(glyph(view, 'header').getAttribute('font-size'), '22');
  assert.ok(Number(glyph(view, 'header').getAttribute('stroke-width')) > 0);
});

test('Dedicated frame defaults preserve inherited background and inline paint precedence', async () => {
  const input = { ...sheet, legend: { text: 'Review', style: { color: 'blue' }, frameStyle: { color: '#123456' } }, styleRules: [
    rule('legend', { background: 'aliceblue' }), rule('legend-frame', { color: '#755d2a', width: 3 }),
  ] };
  const view = await render(input);
  assert.equal(glyph(view, 'legend').getAttribute('fill'), '#315d91');
  assert.equal(stroke(view, 'legend', '#123456').getAttribute('stroke-width'), '3');
  assert.ok(tags(box(view, 'legend'), 'path').some(node => node.getAttribute('fill') === '#f0f8ff'));
});

test('Canonical specificity wins source-order ties and later peers replace dash patterns', async () => {
  const order = { cascade: 'source-order' };
  const input = { ...sheet, footer: { text: 'Review' }, styleRules: [
    text('footer', { color: 'green' }), text('footer', { color: 'red', size: 24 }, order),
    rule('footer-frame', { color: '#123456', dash: [4, 2] }, order), rule('footer-frame', { line: 'solid' }, order),
  ] };
  const view = await render(input);
  assert.equal(glyph(view, 'footer').getAttribute('fill'), '#008000');
  assert.equal(glyph(view, 'footer').getAttribute('font-size'), '24');
  assert.equal(stroke(view, 'footer', '#123456').hasAttribute('stroke-dasharray'), false);
});

test('Style projection keeps the canonical model and its explicitly authored fields', async () => {
  const rules = [text('title', { color: 'red' }), rule('title-frame', { background: 'aliceblue' })];
  const view = diagram('class', { title: 'Review', styleRules: rules }).class('Crate');
  const built = view.build();
  const before = structuredClone(built);
  assert.equal((await render(view)).svg, (await render(built)).svg);
  assert.deepEqual(built, before);
  assert.equal(parseModel(built).titleFrameStyle, undefined);
});

test('Logical Sequence pages apply the same annotation rules with their own expanded text', async () => {
  const input = { type: 'sequence', participants: [{ id: 'Reader' }],
    footer: { text: 'Sheet %page% of %lastpage%' }, styleRules: [text('footer', { color: 'maroon' })],
    events: [{ type: 'message', from: 'Reader', to: 'Reader', label: 'Accept' }, { type: 'page-break' },
      { type: 'message', from: 'Reader', to: 'Reader', label: 'Confirm' }],
  };
  const pages = await renderPages(input);
  assert.equal(pages.length, 2);
  for (const [index, page] of pages.entries()) {
    const caption = glyph(page, 'footer');
    assert.equal(caption.textContent, `Sheet ${index + 1} of 2`);
    assert.equal(caption.getAttribute('fill'), '#800000');
  }
});

test('The reusable example combines scoped paint with the inline title border', async () => {
  const input = JSON.parse(await readFile(new URL('../examples/document-style-rules.json', import.meta.url), 'utf8'));
  const view = await render(input);
  assert.equal(glyph(view, 'title').getAttribute('fill'), '#000080');
  assert.ok(stroke(view, 'title', '#834f38'));
  assert.ok(stroke(view, 'legend', '#3e7180'));
  assert.equal(glyph(view, 'header').getAttribute('font-family'), 'Inkstick Mono');
});
