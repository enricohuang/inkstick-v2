import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { StyleRuleSchema, render, renderPageFromResult, rendererNames } from '@inkstick/core';

const sample = JSON.parse(await readFile(new URL('../examples/sequence-duration-rules.json', import.meta.url), 'utf8'));
const [send, reply, interval] = sample.events;
const [general, duration] = sample.styleRules;
const marker = 'data-duration="request:signed"';
const intervalMarkup = svg => svg.slice(svg.indexOf(marker), svg.indexOf('data-participant=', svg.indexOf(marker)));
const rule = (style, selector = {}) => ({ selector: { target: 'duration', ...selector }, style });

for (const renderer of rendererNames) {
  test(`${renderer} applies duration selector defaults before measuring and keeps overrides out of the model`, async () => {
    const original = structuredClone(sample);
    const { svg, layout } = await render(sample, { renderer });
    const [measured] = layout.durations;
    const paint = intervalMarkup(svg);
    assert.deepEqual(sample, original);
    assert.deepEqual(measured.event.style, {
      color: '#286580', width: 3, dash: [7, 2, 4, 1],
      text: { font: 'mono', size: 18, color: '#793451', wrapWidth: 0 },
    });
    assert.deepEqual(measured.lines, ['Verify the signed receipt']);
    assert.ok(measured.labelWidth > 230);
    assert.match(paint, /stroke="#286580" stroke-width="3".*stroke-dasharray="7 2 4 1"/);
    assert.match(paint, /font-family="Inkstick Mono" font-size="18"[^>]+fill="#793451"/);
  });

  test(`${renderer} carries the chosen pen and caption through nested frames and logical page cuts`, async () => {
    const drawing = await render({
      ...sample, events: [{ type: 'group', label: 'Filing',
        events: [send, { type: 'page-break', title: 'Archive' }, reply, interval] }],
    }, { renderer });
    const [expected] = drawing.layout.durations;
    for (let page = 1; page <= 2; page++) {
      const view = renderPageFromResult(drawing, page);
      const [visible] = view.layout.durations;
      assert.deepEqual(visible.event, expected.event);
      assert.equal(visible.labelWidth, expected.labelWidth);
      assert.equal(visible.continuedFrom, page === 2);
      assert.equal(visible.continuedTo, page === 1);
      assert.ok(intervalMarkup(view.svg).includes('stroke-dasharray="7 2 4 1"'));
    }
  });
}

test('rules for another diagram, participant identity or kind leave the duration style untouched', async () => {
  const styleRules = [
    rule({ width: 99 }, { diagram: 'class' }),
    rule({ width: 99 }, { id: 'request' }),
    rule({ width: 99 }, { kind: 'duration' }),
    rule({ width: 99 }, { stereotype: 'signed' }),
  ];
  const { layout } = await render({ ...sample, styleRules });
  assert.deepEqual(layout.durations[0].event.style, interval.style);
});

test('an inline named pattern replaces an inherited dash array and inherits the remaining paint', async () => {
  const event = { ...interval, style: { line: 'dotted' } };
  const { svg, layout } = await render({ ...sample, styleRules: [general, duration], events: [send, reply, event] });
  assert.equal(layout.durations[0].event.style.dash, undefined);
  assert.deepEqual(layout.durations[0].event.style.text, { font: 'mono', size: 18, color: '#163e61', wrapWidth: 0 });
  assert.match(intervalMarkup(svg), /stroke="#286580" stroke-width="3".*stroke-dasharray="1 5"/);
});

test('duration rule shape validates the same stroke and caption as the event', () => {
  assert.ok(StyleRuleSchema.safeParse(duration).success);
  assert.equal(StyleRuleSchema.safeParse(rule({ strokeGradient: null })).success, false);
  assert.equal(StyleRuleSchema.safeParse(rule({ padding: 2 })).success, false);
});
