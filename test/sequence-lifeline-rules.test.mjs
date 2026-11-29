import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { render, renderPageFromResult, rendererNames, validateModel } from '@inkstick/core';

const example = JSON.parse(await readFile(new URL('../examples/sequence-lifeline-rules.json', import.meta.url), 'utf8'));
const rule = (target, style, scope = {}) => ({ selector: { target, ...scope }, style });
const model = (styleRules, desk = {}, pause = {}) => ({ ...example, styleRules,
  participants: [{ id: 'Desk', ...desk }, { id: 'Tray' }], events: [example.events[0], { ...example.events[1], ...pause }, example.events[2]] });
const strokes = (view, id, kind) => [...view.svg.matchAll(/<g data-lifeline="([^"]+)" data-lifeline-segment="([^"]+)">(.*?)<\/g>/gs)]
  .filter(([, participant, mode]) => participant === id && mode === kind).flatMap(([, , , ink]) => [...ink.matchAll(/stroke="([^"]+)"/g)].map(match => match[1]));
const pauseText = view => Array.from(new DOMParser().parseFromString(view.svg, 'image/svg+xml').getElementsByTagName('g'))
  .find(node => node.getAttribute('data-event') === 'delay').getElementsByTagName('text')[0];

test('ordinary and paused Lifeline rules use the same stroke-only validation as participant fields', () => {
  assert.equal(validateModel(model([rule('lifeline', { text: { size: 21 } })])).ok, false);
  assert.equal(validateModel(model([rule('lifeline-delay', { color: '#264c5a', width: 2 })])).ok, true);
});

test('an exact participant rule wins and unrelated diagram scope stays inactive', async () => {
  const input = model([rule('lifeline',{ color: '#264c5a' }, { id: 'Desk' }), rule('lifeline',{ color: '#946275' }, { kind: 'participant' }),
    rule('lifeline',{ color: '#137070' }, { id: 'Desk', diagram: 'class' })]);
  const view = await render(input);
  assert.deepEqual(new Set(strokes(view, 'Desk', 'normal')), new Set(['#264c5a']));
  assert.deepEqual(new Set(strokes(view, 'Tray', 'normal')), new Set(['#946275']));
});

test('earlier displayed stereotypes win selected properties while their other rules still apply', async () => {
  const rules = [rule('lifeline', { color: '#264c5a' }, { stereotype: 'archive', stereotypeCase: 'insensitive', stereotypePriority: 'first' }),
    rule('lifeline', { color: '#946275', width: 3 }, { stereotype: 'Custody', stereotypePriority: 'first' })];
  const view = await render(model(rules, { stereotypes: ['Archive', 'Custody'] }));
  assert.deepEqual(view.layout.lifelines[0].participant.lifelineStyle, { color: '#264c5a', line: undefined, width: 3, dash: undefined, roughness: undefined });
});

test('a source-order rule tie allows the later value to replace the earlier role default', async () => {
  const order = { cascade: 'source-order' };
  const select = model([rule('lifeline', { color: '#264c5a' }, { ...order, kind: 'participant' }),
    rule('lifeline', { color: '#946275' }, order)]);
  assert.deepEqual(new Set(strokes(await render(select), 'Desk', 'normal')), new Set(['#946275']));
});

test('an event overrides inherited stroke and caption properties independently', async () => {
  const rules = [rule('lifeline-delay', { color: '#264c5a', dash: [4, 3], width: 3 }),
    rule('delay', { color: '#946275', text: { size: 22, color: '#137070' } })];
  const input = model(rules, {}, { style: { color: '#254967', line: 'solid', text: { size: 20 } } });
  const result = await render(input);
  assert.deepEqual(new Set(strokes(result, 'Desk', 'delay')), new Set(['#254967']));
  assert.equal(pauseText(result).getAttribute('font-size'), '20');
  assert.equal(pauseText(result).getAttribute('fill'), '#137070');
});

for (const renderer of rendererNames) {
  test(`${renderer} renders the example's scoped Lifeline rules with measured delay text`, async () => {
    const result = await render(example, { renderer });
    assert.deepEqual(new Set(strokes(result, 'Desk', 'normal')), new Set(['#264c5a']));
    assert.deepEqual(new Set(strokes(result, 'Desk', 'delay')), new Set(['#946275']));
    assert.deepEqual(new Set(strokes(result, 'Tray', 'delay')), new Set(['#137070']));
    assert.equal(pauseText(result).getAttribute('font-family'), 'Inkstick Mono');
    assert.equal(result.layout.rows.find(row => row.event.type === 'delay').delayEnd - result.layout.rows[1].y, 82);
    assert.equal(example.participants[0].lifelineStyle, undefined);
  });

  test(`${renderer} uses the authored paused role on a selected logical page`, async () => {
    const input = { ...example, events: [example.events[0], { type: 'page-break', title: 'Archive' }, ...example.events.slice(1)] };
    const whole = await render(input, { renderer });
    assert.deepEqual(strokes(renderPageFromResult(whole, 1), 'Tray', 'delay'), []);
    assert.deepEqual(new Set(strokes(renderPageFromResult(whole, 2), 'Tray', 'delay')), new Set(['#137070']));
  });
}
