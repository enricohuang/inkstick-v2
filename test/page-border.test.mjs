import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { Resvg } from '@resvg/resvg-js';
import { PageBorderSchema, diagram, parseText, render, renderPage, renderText, validate } from '@inkstick/core';

const example = JSON.parse(await readFile(new URL('../examples/page-border.json', import.meta.url), 'utf8'));
const base = { ...example, pageStyle: { ...example.pageStyle, border: undefined } };
const withBorder = border => ({ ...base, pageStyle: { ...base.pageStyle, border } });
const rule = (style, selector = {}) => ({ selector: { target: 'page-border', ...selector }, style });
const borderGroup = svg => /<g data-page-border="true">([\s\S]*?)<\/g>/.exec(svg)?.[1];
const gradient = example.pageStyle.border.strokeGradient;

test('Page-border rules and inline fields accept stroke paints and reject unrelated selectors or fills', () => {
  assert.deepEqual(PageBorderSchema.parse({ color: 'red', dash: [0, 4], width: 0 }), { color: 'red', dash: [0, 4], width: 0 });
  for (const options of [{ width: -1 }, { dash: [2] }, { roughness: 4 }, { fill: 'solid' }])
    assert.equal(PageBorderSchema.safeParse(options).success, false);
  for (const input of [rule({ margin: 9 }), rule({ color: 'red' }, { kind: 'class' }),
    { selector: { target: 'page' }, style: { border: { color: 'red' } } }])
    assert.equal(validate({ ...base, styleRules: [input] }).ok, false);
});

test('Both SVG styles contain the outline in the shared document without moving measured regions', async () => {
  for (const renderer of ['inkstick', 'excalidraw']) {
    const [plain, outlined] = await Promise.all([render(base,{renderer}), render(example,{renderer})]);
    const { pageBorder, ...rest } = outlined.document;
    assert.deepEqual(rest, plain.document);
    assert.deepEqual(outlined.layout, plain.layout);
    assert.equal(pageBorder.x, 5 / 2 + 3 * 0.7);
    assert.equal(pageBorder.height, plain.document.height - 2 * pageBorder.y);
    assert.match(borderGroup(outlined.svg), /stroke="url\(#inkstick-gradient-[0-9a-f]+\)" stroke-width="5" fill="none"/);
    assert.ok(outlined.svg.indexOf('data-page-border') < outlined.svg.indexOf('Production engineering'));
    const raster = new Resvg(outlined.svg, { font: { loadSystemFonts: false } }).render();
    assert.deepEqual([raster.width, raster.height], [plain.width, plain.height]);
  }
});

test('Scoped stroke rules merge separately from page paint and explicit zero omits the outline', async () => {
  const styleRules = [
    rule({ strokeGradient: gradient, width: 8, color: 'gold' }, { diagram: 'class' }),
    rule({ width: 29 }, { diagram: 'sequence' }),
    rule({ color: 'blue', width: 7 }, { cascade: 'source-order' }),
  ];
  const model = { ...base, styleRules };
  assert.deepEqual((await render(model)).document.pageBorder.style, { strokeGradient: gradient, color: 'gold', width: 8, roughness: 1 });
  const inline = await render({ ...model, pageStyle: { ...base.pageStyle, border: { strokeGradient: null, color: 'red' } } });
  assert.match(borderGroup(inline.svg), /stroke="#ff0000" stroke-width="8"/);
  const clear = await render({ ...model, pageStyle: { ...base.pageStyle, border: { width: 0 } } });
  assert.equal(clear.document.pageBorder, undefined);
  assert.equal(borderGroup(clear.svg), undefined);
});

test('Fully transparent or oversized strokes preserve the exact unframed output', async () => {
  const plain = await render(base);
  for (const options of [
    { width: 0 }, { width: Number.MAX_VALUE }, { color: 'transparent' },
    { strokeGradient: { ...gradient, from: '#00000000', to: 'transparent' } },
  ]) assert.equal((await render(withBorder(options))).svg, plain.svg);
  const visible = await render(withBorder({ strokeGradient: { ...gradient, from: 'transparent' } }));
  assert.match(borderGroup(visible.svg), /stroke="url\(/);
  assert.match(visible.svg, /stop-opacity="0"/);
});

test('Stroke dash, gradient definition and sketch seed remain deterministic', async () => {
  const input = withBorder({ strokeGradient: gradient, width: 5, dash: [1, 0, 7], roughness: 1 });
  input.pageStyle.background = gradient;
  for (const renderer of ['inkstick','excalidraw']) {
    const first = await render(input, { renderer });
    assert.equal((await render(input, { renderer })).svg, first.svg);
    const variation = await render({ ...input, seed: input.seed + 1 }, { renderer });
    assert.notEqual(borderGroup(first.svg), borderGroup(variation.svg));
    assert.match(borderGroup(first.svg), /stroke-dasharray="1 0 7"/);
    assert.equal((first.svg.match(/<linearGradient /g) || []).length, 1);
  }
});

test('Graph, Sequence and Timing builders carry the same border into their canonical model', async () => {
  const exampleTiming = JSON.parse(await readFile(new URL('../examples/timing.json', import.meta.url), 'utf8'));
  const border = { color: 'maroon', width: 3 };
  const graph = diagram('class', { pageStyle: { margin: 8 } }).class('Permit').pageBorder(border).build();
  const sequence = diagram('sequence').participant('Author').participant('Reviewer').message('Author', 'Reviewer', 'Approve').pageBorder(border).build();
  const { tracks, constraints, ...options } = exampleTiming;
  const builder = diagram('timing', options);
  for (const track of tracks) builder.signal(track);
  for (const { from, to, label } of constraints) builder.constraint(from, to, label);
  const timing = builder.pageBorder(border).build();
  for (const model of [graph, sequence, timing]) {
    assert.deepEqual(model.pageStyle.border, border);
    assert.match(borderGroup((await render(model)).svg), /stroke="#800000"/);
  }
  assert.equal(graph.pageStyle.margin, 8);
});

test('Logical Sequence views retain a whole-sheet outline in terminal and clipped SVG tiles', async () => {
  const source = 'Clerk -> Desk: Submit\nnewpage Follow-up\nDesk --> Clerk: Review';
  const input = { ...parseText(source), pageStyle: { border: { color: 'maroon', width: 2, roughness: 0 } } };
  const terminal = await renderText(input, { format: 'utxt' });
  assert.match(terminal.text, /^┌─+┐\n/);
  assert.match(terminal.text, /└─+┘\n$/);
  const view = await renderPage(input, 2);
  assert.equal(view.page.logical.number, 2);
  assert.match(borderGroup(view.svg), /stroke="#800000"/);
  const grid = { ...base, pageStyle: input.pageStyle, exportOptions: { pages: { columns: 2, rows: 1, margin: 4 } } };
  const tile = await renderPage(grid, 2);
  assert.equal(tile.width, Math.ceil(tile.document.width / 2) + 8);
  assert.match(borderGroup(tile.svg), /stroke="#800000"/);
});
