import assert from 'node:assert/strict';
import test from 'node:test';
import { applyStyleRules, captureStyleTrace, diagram, parseDiagram, renderSvg } from '@inkstick/core';

test('a graph projection preserves identity, source rules and inline caption precedence', async () => {
  const graph = diagram('class', { styleRules: [
    { selector: { target: 'page' }, style: { margin: 12 } },
    { selector: { target: 'element' }, style: { color: 'navy', background: '#eaf1fc' } },
    { selector: { target: 'node-header', id: 'Gate' }, style: { text: { color: 'navy', bold: true } } },
  ] }).class('Gate').class('Yard').associate('Gate','Yard').build();
  const original = JSON.stringify(graph);
  const { value, trace } = await captureStyleTrace(() => applyStyleRules(graph));
  assert.equal(JSON.stringify(graph), original);
  assert.deepEqual(value.styleRules, graph.styleRules);
  assert.deepEqual(value.nodes[0].headerTextStyle, { color: 'navy', bold: true });
  assert.equal(value.nodes[0].style.background, '#eaf1fc');
  assert.equal(value.pageStyle.margin, 12);
  assert.ok(trace.contexts.some(row => row.subject.target === 'node-header' && row.subject.id === 'Gate'));
  assert.deepEqual(applyStyleRules(value), value);
  assert.equal(parseDiagram(JSON.parse(JSON.stringify(value))).edges[0].to, 'Yard');
  assert.match(await renderSvg(value), /#eaf1fc/i);
});

test('a Sequence projection retains ordered interaction occurrences', () => {
  const model = diagram('sequence', { styleRules: [
    { selector: { target: 'participant', kind:'participant' }, style:{ background:'#e0f0fb' } },
    { selector: { target: 'message' }, style: { color: 'red', text: { size: 18 } } },
  ] }).participant('Loader').participant('Ramp').message('Loader','Ramp','Scan').build();
  const effective = applyStyleRules(model);
  assert.equal(effective.events[0].from, 'Loader');
  assert.equal(effective.events[0].to, 'Ramp');
  assert.equal(effective.events[0].style.text.size, 18);
  assert.equal(effective.participants[1].style.background, '#e0f0fb');
  assert.deepEqual(applyStyleRules(effective), effective);
});
