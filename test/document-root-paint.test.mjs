import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { applyStyleRules, compileText, createMemoryIncludeResolver, parseDiagram, render, validate } from '@inkstick/core';

const css = text => `<style>\n${text}\n</style>\n`;
const fields = 'title Review\nheader Internal\nfooter Locked\ncaption Stock\nlegend Confirm';
const roles = ['title', 'header', 'footer', 'caption', 'legend'];
const rule = (target, style, diagram) => ({ selector: { target, cascade: 'source-order', ...(diagram && { diagram }) }, style });
const element = (style, diagram) => ({
  ...rule('element', style, diagram),
  selector: {
    ...rule('element', style, diagram).selector,
    ...((diagram === undefined || diagram === 'class') && { excludeKinds: ['initial', 'final', 'choice'] }),
  },
});
const tags = (root, name) => Array.from(root.getElementsByTagName(name));
const svg = view => new DOMParser().parseFromString(view.svg, 'image/svg+xml');
const sheet = view => tags(svg(view), 'rect')[0].getAttribute('fill');
const paths = (view, role) => {
  const group = tags(svg(view), 'g').find(node => node.getAttribute('data-document-block') === role);
  return group ? tags(group, 'path') : [];
};

test('Root background paints the sheet and clears earlier fills in each annotation role', async () => {
  const source = css('title { BackgroundColor Gold; }\nroot { BackgroundColor Ivory; }') + fields;
  const model = parseDiagram(source);
  assert.deepEqual(model.styleRules, [rule('title-frame', { background: 'gold' }), rule('page', { background: 'ivory' }),
    ...roles.map(role => rule(`${role}-frame`, { background: 'transparent' })), element({ background: 'ivory' })]);
  const view = await render(source);
  assert.equal(sheet(view), '#fffff0');
  assert.equal(view.document.blocks.find(row => row.role === 'title').framed, false);
  assert.equal(view.svg, (await render(model)).svg);
});

test('A later role paint can restore a fill while a document background preserves it', async () => {
  const source = css('root { BackgroundColor Ivory; }\ntitle { BackgroundColor Gold; }\ndocument { BackgroundColor Honeydew; }') + fields;
  const view = await render(source);
  assert.equal(sheet(view), '#f0fff0');
  assert.ok(paths(view, 'title').some(node => node.getAttribute('fill') === '#ffd700'));
  assert.ok(paths(view, 'legend').every(node => node.getAttribute('fill') !== '#ffd700'));
});

test('Global root stroke defaults apply field by field to every ordinary annotation frame', async () => {
  const source = css('root { LineColor DarkGreen; LineThickness -1.5; LineStyle 6-2; }') + fields;
  const view = await render(source);
  assert.equal(sheet(view), '#fcfaf5');
  for (const role of roles) {
    const pen = paths(view, role).find(path => path.getAttribute('stroke') === '#006400');
    assert.equal(pen.getAttribute('stroke-width'), '1.5');
    assert.equal(pen.getAttribute('stroke-dasharray'), '6 2');
  }
});

test('Family root selects the page, family elements and legend while leaving other annotations alone', async () => {
  const source = css('classDiagram { root { BackgroundColor Blue; LineColor Red; } }');
  const model = parseDiagram(source + 'class Stock\n' + fields);
  const configured = ['class', 'package', 'profile', 'composite-structure'];
  assert.deepEqual(model.styleRules, [
    ...configured.flatMap(diagram => [rule('page', { background: 'blue' }, diagram), rule('legend-frame', { background: 'blue' }, diagram),
      element({ background: 'blue' }, diagram)]),
    ...configured.flatMap(diagram => [rule('legend-frame', { color: '#ff0000' }, diagram), element({ color: '#ff0000' }, diagram)]),
  ]);
  assert.deepEqual(applyStyleRules(model).nodes[0].style, { background: 'blue', color: '#ff0000' });
  const classView = await render(model);
  const sequence = await render(source + 'Source -> Target: Stage\n' + fields);
  assert.equal(sheet(classView), '#0000ff');
  assert.equal(sheet(sequence), '#fcfaf5');
  assert.ok(paths(classView, 'legend').some(node => node.getAttribute('stroke') === '#ff0000'));
  assert.ok(paths(sequence, 'legend').every(node => node.getAttribute('stroke') !== '#ff0000'));
});

test('Root page and outline gradients retain their separate axes', async () => {
  const source = css('root { BackgroundColor Navy|White; LineColor red/blue; }') + fields;
  const model = parseDiagram(source);
  assert.equal(model.styleRules[0].style.background.direction, 'horizontal');
  assert.equal(model.styleRules.find(rule => rule.style.strokeGradient).style.strokeGradient.direction, 'diagonal-down');
  const view = await render(source);
  assert.ok(sheet(view).startsWith('url('));
  assert.ok(paths(view, 'title').some(path => path.getAttribute('stroke').startsWith('url(')));
});

test('Object root paints boxes with the canonical element role', () => {
  const source = css('objectDiagram { root { BackgroundColor Wheat; LineColor Red; LineThickness 2; } }');
  const model = parseDiagram(source + 'object Stock\nlegend Confirm');
  const projected = applyStyleRules(model);
  assert.deepEqual(projected.nodes[0].style, { background: 'wheat', color: '#ff0000', width: 2 });
  assert.equal(projected.pageStyle?.background, undefined);
});

test('A conditional root stroke keeps the located unsupported diagnostic', () => {
  const result = validate(css('root { LineColor #?black:white; }') + fields, { sourceName: 'dispatch.ink' });
  assert.equal(result.ok, false);
  assert.equal(result.diagnostics[0].code, 'text-unsupported');
  assert.equal(result.diagnostics[0].location.file, 'dispatch.ink');
  assert.equal(result.diagnostics[0].location.line, 2);
});

test('Root gradient origins survive include expansion without inventing frame stops', () => {
  const result = compileText('!include theme.ink\n' + fields, {
    sourceName: 'dispatch.ink', include: createMemoryIncludeResolver({ 'theme.ink': css('  root { BackgroundColor Navy|White; }') }),
  });
  assert.ok(result.ok);
  const origin = column => ({ file: 'theme.ink', line: 2, column, expansionTrace: [{ file: 'dispatch.ink', line: 1, column: 1 }] });
  assert.deepEqual(result.sourceMap['styleRules.0.style.background.from'], origin(26));
  assert.deepEqual(result.sourceMap['styleRules.0.style.background.to'], origin(31));
  assert.equal(result.sourceMap['styleRules.1.style.background.from'], undefined);
});

test('The runnable root stylesheet keeps a role-specific fill and two outline choices', async () => {
  const source = await readFile(new URL('../examples/document-root-paint.ink', import.meta.url), 'utf8');
  for (const renderer of ['inkstick', 'excalidraw']) {
    const view = await render(source, { renderer });
    assert.equal(sheet(view), '#fffff0');
    assert.ok(paths(view, 'title').some(path => path.getAttribute('stroke') === '#34566d'));
    assert.ok(paths(view, 'legend').some(path => path.getAttribute('stroke-dasharray') === '4 2'));
    assert.ok(paths(view, 'legend').some(path => path.getAttribute('fill') === '#f0f8ff'));
  }
});
