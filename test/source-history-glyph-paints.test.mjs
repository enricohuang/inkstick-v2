import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { compileText, extractDiagramMetadata, parseText, render } from '@inkstick/core';

const source = await readFile(new URL('../examples/source-history-glyph-paints.ink', import.meta.url), 'utf8');

test('History glyphs consume the default or role face without rebinding the semantic targets', async () => {
  const model = parseText(source);
  for (const renderer of ['inkstick', 'excalidraw']) {
    const { svg, layout } = await render(source, { renderer, metadata: true });
    const shallow = layout.nodes.find(row => row.node.kind === 'history');
    const deep = layout.nodes.find(row => row.node.kind === 'deep-history');
    assert.equal(shallow.node.style.background, 'lightblue');
    assert.equal(shallow.node.style.color, '#2e8b57');
    assert.equal(shallow.historyMark.rows[0].text, 'H');
    assert.equal(shallow.historyMark.rows[0].appearance.size, 26);
    assert.equal(deep.historyMark.rows[0].text, 'H*');
    assert.equal(deep.historyMark.rows[0].appearance.size, 18);
    assert.equal(deep.node.style?.background, undefined);
    assert.deepEqual(extractDiagramMetadata(svg).model, model);
    assert.ok(layout.edges.some(({ edge }) => edge.from === shallow.node.id));
    assert.ok(layout.edges.some(({ edge }) => edge.from === deep.node.id));
  }
});

test('the deep History canonical header independently reserves space for a larger measured glyph', async () => {
  const model = parseText('state Container {\nstate Ready\n[H] --> Ready\n[H*] --> Ready\n}');
  const rule = { selector: { target: 'node-header', kind: 'deep-history' }, style: { text: { size: 48, font: 'mono' } } };
  const { layout } = await render({ ...model, styleRules: [rule] });
  const shallow = layout.nodes.find(row => row.node.kind === 'history');
  const deep = layout.nodes.find(row => row.node.kind === 'deep-history');
  assert.equal(shallow.historyMark.rows[0].appearance.size, 17);
  assert.equal(deep.historyMark.rows[0].appearance.size, 48);
  assert.equal(deep.historyMark.rows[0].appearance.typography.font, 'mono');
  assert.ok(deep.width > shallow.width);
  assert.ok(deep.height > shallow.height);
});

test('State box fonts and the two History CSS spellings have different consumers', async () => {
  const box = 'skinparam StateFontSize 21\nstate Inspect {\nstate Ready\n[H] --> Ready\n[H*] --> Ready\n}';
  const { layout } = await render(box);
  assert.ok(layout.nodes.filter(row => row.historyMark).every(row => row.historyMark.rows[0].appearance.size === 17));
  const css = '<style>\nstateDiagram { history* { FontSize 24; } deepHistory { FontSize 28; } }\n</style>\n';
  const result = compileText(css + box);
  assert.equal(result.ok, true);
  const marks = result.input.styleRules.filter(rule => rule.selector.kind.endsWith('history'));
  assert.deepEqual(marks.map(rule => [rule.selector.kind, rule.style.text.size]), [['history', 24]]);
  assert.equal(result.diagnostics[0].code, 'text-style-noop');
});
