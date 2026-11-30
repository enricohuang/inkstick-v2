import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { compileText, createMemoryIncludeResolver, extractDiagramMetadata, parseText, render } from '@inkstick/core';

const example = await readFile(new URL('../examples/source-swimlane-heading-wrap.ink', import.meta.url), 'utf8');
const bodies = '|intake| Intake receiving department\nstart\n|release| Release control\n:Inspect;\nstop';
const width = model => model.styleRules?.find(rule => rule.selector.kind === 'swimlane' && rule.style.text?.wrapWidth !== undefined)?.style.text.wrapWidth;

for (const renderer of ['inkstick', 'excalidraw']) {
  test(`${renderer} measures wrapped lane headings while keeping local partition and action captions intact`, async () => {
    const parsed = parseText(example);
    assert.equal(width(parsed), 105);
    const diagram = await render(example, { renderer, metadata: true });
    const lane = diagram.layout.nodes.find(row => row.lane && /Receiving/.test(row.node.label));
    assert.ok(lane.header.length > 1);
    assert.equal(lane.header.map(row => row.text).join(' '), 'Receiving and quality assurance staff');
    assert.ok(lane.header.every(row => row.appearance.style.wrapWidth === 105));
    const partition = diagram.layout.nodes.find(row => row.node.label === 'Source document review');
    const action = diagram.layout.nodes.find(row => row.node.label === 'Check the signed invoice');
    assert.deepEqual(partition.header.map(row => row.text), ['Source document review']);
    assert.deepEqual(action.header.map(row => row.text), ['Check the signed invoice']);
    assert.deepEqual(extractDiagramMetadata(diagram.svg).model, parsed);
    const zero = await render(example.replace('WrapTitleWidth 105', 'WrapTitleWidth 0'), { renderer });
    assert.equal(zero.layout.nodes.find(row => row.node.id === lane.node.id).header.length, 1);
  });
}

test('the final signed wrap setting and the located native zero fallback lower to the same style rule', () => {
  const latest = compileText('skinparam swimlaneWrapTitleWidth 40\n' + bodies + '\nskinparam swimlaneWrapTitleWidth -95');
  assert.ok(latest.ok);
  assert.equal(width(latest.input), 95);
  const source = compileText('!include wrap.ink\n' + bodies, { sourceName: 'review.ink',
    include: createMemoryIncludeResolver({ 'wrap.ink': '  skinparam swimlaneWrapTitleWidth "95"' }) });
  assert.ok(source.ok);
  assert.equal(width(source.input), 0);
  const issue = source.diagnostics[0];
  assert.equal(issue.code, 'text-style-noop');
  assert.equal(issue.path, 'styleRules.0.style.text.wrapWidth');
  assert.equal(issue.location.file, 'wrap.ink');
  assert.equal(issue.location.column, 36);
  assert.deepEqual(source.sourceMap[issue.path], issue.location);
});
