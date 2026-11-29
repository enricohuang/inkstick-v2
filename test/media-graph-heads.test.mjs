import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, parseText, render, rendererNames } from '@inkstick/core';

const source = await readFile(new URL('../examples/media-graph-heads.ink', import.meta.url), 'utf8');

test('conditional head rules bind to the captured connector and retain both physical origins', () => {
  const result = compileText(source);
  assert.equal(result.ok, true, JSON.stringify(result.diagnostics));
  const [inherited, explicit] = result.input.edges;
  assert.deepEqual([inherited.id, inherited.from, inherited.to, inherited.style?.headColor],
    ['_head_1', 'Desk', 'Harbor', undefined]);
  assert.equal(explicit.id, undefined);
  assert.equal(explicit.style.color, '#29634c');
  const heads = result.input.styleRules.map((rule, index) => ({ ...rule, index })).filter(rule => rule.style.headColor !== undefined);
  assert.deepEqual(heads.map(rule => [rule.selector.id, rule.colorScheme, rule.style.headColor]),
    [['_head_1', undefined, '#315875'], ['_head_1', 'dark', '#bb486e']]);
  assert.deepEqual(heads.map(({ index }) => result.sourceMap['styleRules.' + index + '.style.headColor']), [
    { line: 6, column: 1 }, { line: 9, column: 12 },
  ]);
});

test('a newer stylesheet replaces prior head capture and an ordinary suppression stays effective', () => {
  const scope = (...lines) => ['<style>', ...lines, '</style>'].join('\n');
  const body = 'class Desk\nclass Harbor\nDesk --> Harbor';
  const dark = ['@media (prefers-color-scheme:dark) {', 'arrow { HeadColor #bb486e }', '}'];
  const replaced = compileText(scope('arrow { HeadColor #315875 }', ...dark) + '\n' +
    scope('arrow { HeadColor #528157 }') + '\n' + body);
  assert.ok(replaced.ok);
  assert.equal(replaced.input.edges[0].style.headColor, '#528157');
  assert.equal(replaced.input.edges[0].id, undefined);
  const suppressed = compileText(scope('arrow { HeadColor transparent }', ...dark) + '\n' + body);
  assert.ok(suppressed.ok);
  assert.equal(suppressed.input.edges[0].style.headColor, 'none');
  assert.match(suppressed.diagnostics[0].message, /suppresses glyphs in both schemes/);
});

for (const renderer of rendererNames) {
  test(`${renderer} applies a media head without changing its semantic ends or shaft paint`, async () => {
    const settings = { renderer, metadata: false };
    const model = parseText(source);
    const day = await render(model, settings);
    const dark = { ...model, colorScheme: 'dark' };
    const night = await render(dark, settings);
    assert.match(day.svg, /#315875/);
    assert.match(night.svg, /#bb486e/);
    assert.doesNotMatch(night.svg, /#315875/);
    assert.match(night.svg, /stroke="#385c55"/);
    assert.match(night.svg, /stroke="#29634c"/);
    assert.deepEqual(day.layout.edges.map(({ points }) => points), night.layout.edges.map(({ points }) => points));
    const override = { ...dark,
      edges: [{ ...dark.edges[0], style: { ...dark.edges[0].style, headColor: '#4a2bc8' } }, dark.edges[1]],
    };
    const changed = await render(override, settings);
    assert.match(changed.svg, /#4a2bc8/);
    assert.doesNotMatch(changed.svg, /#bb486e/);
  });
}
