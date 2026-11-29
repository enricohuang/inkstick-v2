import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { diagram, parseModel, render, rendererNames } from '@inkstick/core';

const xml = svg => new DOMParser().parseFromString(svg, 'image/svg+xml');
const all = (element, name) => Array.from(element.getElementsByTagName(name));
const port = (document, id) => all(document, 'g').find(group => group.getAttribute('data-port') === id);
const paths = (document, id) => all(port(document, id), 'path');
const hasPaint = (paths, property, value) => paths.some(path => path.getAttribute(property) === value);
const gradient = (from, to) => ({ kind: 'linear-gradient', from, to, direction: 'vertical' });
const example = JSON.parse(await readFile(new URL('../examples/painted-ports.json', import.meta.url), 'utf8'));
const model = (style, styleRules = [], seed = 25) => diagram('component', { direction: 'right', ...(styleRules.length && { styleRules }), seed })
  .component('Scanner', 'Scan station', { ports: [{ id: 'output', style }] })
  .component('Sorter', 'Sorting station', { ports: [{ id: 'input', side: 'west' }] })
  .connect('Scanner.output', 'Sorter.input', 'connector').build();

for (const renderer of rendererNames) {
  const draw = async input => xml((await render(input, { renderer })).svg);

  test(`${renderer} paints the square interior and outline independently`, async () => {
    const svg = await draw(model({ background: '#f9dad2', color: '#68298a', fill: 'solid', width: 2.5 }));
    const squares = paths(svg, 'output');
    assert.ok(hasPaint(squares, 'fill', '#f9dad2'));
    const outline = squares.find(path => path.getAttribute('stroke') === '#68298a');
    assert.equal(outline?.getAttribute('stroke-width'), '2.5');
    assert.ok(!hasPaint(paths(svg, 'input'), 'stroke', '#68298a'));
    assert.ok(!hasPaint(paths(svg, 'input'), 'fill', '#f9dad2'));
  });

  test(`${renderer} resolves rule defaults by port ID and inline properties`, async () => {
    const svg = await draw(model({ color: '#68298a', text: { size: 19 } }, [
      { selector: { target: 'port' }, style: { color: '#123456', background: '#e9bed3', text: { color: '#127485', size: 16 } } },
      { selector: { target: 'port', id: 'output' }, style: { background: '#f9dad2' } },
      { selector: { target: 'port', diagram: 'class', id: 'output' }, style: { color: '#833c28' } },
    ]));
    assert.ok(hasPaint(paths(svg, 'output'), 'fill', '#f9dad2'));
    assert.ok(hasPaint(paths(svg, 'output'), 'stroke', '#68298a'));
    assert.ok(hasPaint(paths(svg, 'input'), 'fill', '#e9bed3'));
    const caption = all(port(svg, 'output'), 'text')[0];
    assert.equal(caption.getAttribute('fill'), '#127485');
    assert.equal(caption.getAttribute('font-size'), '19');
  });

  test(`${renderer} paints independent linear gradients on the boundary square`, async () => {
    const svg = await draw(model({ background: gradient('#ababcd', '#f8d9be'), strokeGradient: gradient('#2f1435', '#f4b1ce') }));
    const gradients = all(svg, 'linearGradient');
    const resolvePaint = (attribute, stops) => {
      const actual = gradients.find(value => all(value, 'stop').map(stop => stop.getAttribute('stop-color')).join(',') === stops);
      assert.ok(actual);
      assert.ok(hasPaint(paths(svg, 'output'), attribute, `url(#${actual.getAttribute('id')})`));
    };
    resolvePaint('fill', '#ababcd,#f8d9be');
    resolvePaint('stroke', '#2f1435,#f4b1ce');
  });

  test(`${renderer} retains explicit dash and width controls`, async () => {
    const svg = await draw(model({ color: '#68298a', line: 'dotted', width: 2.5, dash: [2, 3] }));
    const outline = paths(svg, 'output').find(path => path.getAttribute('stroke') === '#68298a');
    assert.equal(outline?.getAttribute('stroke-width'), '2.5');
    assert.equal(outline?.getAttribute('stroke-dasharray'), '2 3');
  });

  test(`${renderer} suppresses fill and stroke independently of caption ink`, async () => {
    const transparent = await draw(model({ fill: 'none', color: '#68298a', background: '#f9dad2' }));
    assert.ok(!hasPaint(paths(transparent, 'output'), 'fill', '#f9dad2'));
    assert.ok(hasPaint(paths(transparent, 'output'), 'stroke', '#68298a'));
    const noOutline = await draw(model({ width: 0, color: '#68298a', background: '#f9dad2' }));
    assert.ok(!hasPaint(paths(noOutline, 'output'), 'stroke', '#68298a'));
    assert.ok(hasPaint(paths(noOutline, 'output'), 'fill', '#f9dad2'));
    assert.equal(all(port(noOutline, 'output'), 'text')[0].textContent, 'output');
  });

  test(`${renderer} keeps the existing routed anchors and authored model through paint`, async () => {
    const original = model(undefined);
    const painted = model({ color: '#68298a', background: '#f9dad2', fill: 'dots', roughness: .4 });
    const snapshot = structuredClone(painted);
    const neutralLayout = (await render(original, { renderer })).layout;
    const changedLayout = (await render(painted, { renderer })).layout;
    assert.deepEqual(painted, snapshot);
    assert.deepEqual(parseModel(JSON.parse(JSON.stringify(painted))), painted);
    assert.deepEqual(changedLayout.edges, neutralLayout.edges);
    const bounds = layout => layout.nodes.flatMap(node => node.ports.map(({ x, y, width, height }) => [x, y, width, height]));
    assert.deepEqual(bounds(changedLayout), bounds(neutralLayout));
  });

  test(`${renderer} draws every square pattern with a deterministic seeded definition`, async () => {
    for (const fill of ['hachure', 'cross-hatch', 'dots', 'zigzag', 'dashed', 'zigzag-line']) {
      const style = { color: '#6b1874', fill };
      const pattern = async seed => {
        const svg = await draw(model(style, [], seed));
        const value = all(port(svg, 'output'), 'rect').map(rect => rect.getAttribute('fill')).find(value => /^url\(#.+\)$/.test(value));
        assert.ok(value, fill);
        assert.ok(all(svg, 'pattern').find(pattern => value === `url(#${pattern.getAttribute('id')})`));
        return value;
      };
      const first = await pattern(25);
      assert.equal(await pattern(25), first, fill);
      assert.notEqual(await pattern(26), first, fill);
    }
  });

  test(`${renderer} runs the painted boundary-port example`, async () => {
    const svg = await draw(example);
    assert.ok(hasPaint(paths(svg, 'scan'), 'fill', '#c0e8ed'));
    assert.ok(hasPaint(paths(svg, 'intake'), 'stroke', '#773c28'));
    assert.equal(all(port(svg, 'intake'), 'text')[0].textContent, 'Intake ready');
  });
}
