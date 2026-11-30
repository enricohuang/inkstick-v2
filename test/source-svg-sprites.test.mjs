import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { compileText, parseDiagram, render, rendererNames } from '@inkstick/core';

const source = readFileSync(new URL('../examples/source-svg-sprites.ink', import.meta.url), 'utf8');

test('a multiline vector declaration maps its canonical snapshot to the opening SVG', () => {
  const compiled = compileText(source);
  assert.ok(compiled.ok, JSON.stringify(compiled.diagnostics));
  assert.equal(compiled.input.type, 'class');
  assert.equal(compiled.input.textFormat, 'creole');
  const sprite = compiled.input.sprites.signal;
  assert.deepEqual([sprite.kind, sprite.width, sprite.height], ['svg', 18, 12]);
  assert.deepEqual(compiled.sourceMap['sprites.signal.svg'], { line: 3, column: 16 });
});

test('XML comments, quoted attributes, and viewport text preserve the next resource declaration', () => {
  const compiled = compileText(`sprite $first <svg viewBox="0 0 8 6" data-note="a>b">
  <!-- literal </svg> -->
  <svg viewBox="0 0 2 2"/>
  <text><![CDATA[</svg>]]>
class Gate {
  </text>
</svg>
sprite $second <svg viewBox="0 0 2 2"/>
class Hub`);
  assert.ok(compiled.ok, JSON.stringify(compiled.diagnostics));
  assert.deepEqual(Object.keys(compiled.input.sprites), ['first', 'second']);
  assert.match(compiled.input.sprites.first.svg, /class Gate \{/);
  assert.deepEqual(compiled.sourceMap['sprites.second.svg'], { line: 8, column: 16 });
});

test('unsupported SVG features and trailing source text retain their own physical positions', () => {
  const unauthorized = compileText('sprite $signal <svg viewBox="0 0 8 8">\n  <use href="outside.svg#item"/>\n</svg>\nclass Hub');
  assert.equal(unauthorized.ok, false);
  assert.equal(unauthorized.diagnostics[0].code, 'text-unsupported');
  assert.deepEqual(unauthorized.diagnostics[0].location, { line: 2, column: 3 });
  const trailing = compileText('sprite $signal <svg viewBox="0 0 8 8">\n  </svg> suffix\nclass Hub');
  assert.equal(trailing.ok, false);
  assert.equal(trailing.diagnostics[0].code, 'text-syntax');
  assert.deepEqual(trailing.diagnostics[0].location, { line: 2, column: 10 });
});

for (const renderer of rendererNames) {
  test(renderer + ' draws the authored SVG through an identical canonical snapshot', async () => {
    const options = { renderer, metadata: false };
    const { svg } = await render(source, options);
    assert.match(svg, /data-sprite-definition="signal" data-sprite-kind="svg"/);
    assert.equal(svg, (await render(parseDiagram(source), options)).svg);
  });
}
