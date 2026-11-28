import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { Resvg } from '@resvg/resvg-js';
import { compileText, parseDiagram, render, validate, validateDocumentSet } from '@inkstick/core';

const style = body => '<style>\n' + body + '\n</style>\n';
const rule = (background, diagram) => ({
  selector: { target: 'page', ...(diagram && { diagram }), cascade: 'source-order' }, style: { background },
});
const pixel = svg => [...new Resvg(svg, { font: { loadSystemFonts: false } }).render().pixels.subarray(0, 4)];

test('A CSS document background keeps its canonical color and supports case and colon spelling', async () => {
  const authored = style("  ' Define the page surface\n  root { DoCument { backgroundCOLOR: LightSteelBlue; } }") + 'class Yard';
  const result = compileText(authored);
  assert.ok(result.ok);
  assert.deepEqual(result.input.styleRules, [rule('lightsteelblue')]);
  assert.equal(result.sourceMap['styleRules.0.style.background'].line, 3);
  assert.equal(result.sourceMap['styleRules.0.style.background'].column, authored.split('\n')[2].indexOf('LightSteelBlue') + 1);
  assert.deepEqual(pixel((await render(authored)).svg), [176, 196, 222, 255]);
});

test('Family scopes keep their page rules and apply only to the matching family', async () => {
  const source = style('document { BackgroundColor ivory }\nclassDiagram { document { BackgroundColor red } }\n' +
    'sequenceDiagram { document { BackgroundColor blue } }');
  const rules = [rule('ivory'), ...['class','package','profile','composite-structure'].map(family => rule('red', family)), rule('blue','sequence')];
  for (const [statement, expected] of [['class Yard', [255,0,0,255]], ['Clerk -> Desk: Pick up', [0,0,255,255]]]) {
    assert.deepEqual(parseDiagram(source + statement).styleRules, rules);
    assert.deepEqual(pixel((await render(source + statement)).svg), expected);
  }
  const object = style('objectDiagram { document { BackgroundColor red } }') + 'object Ledger';
  const compact = compileText(object);
  assert.ok(compact.ok);
  assert.equal(compact.input.styleRules[0].selector.kind, 'object');
  const rejected = validate(object);
  assert.equal(rejected.ok, false);
  assert.equal(rejected.diagnostics[0].path, 'styleRules.0');
  assert.match(rejected.diagnostics[0].message, /Page rules support/);
});

test('Multiple properties and legacy rules keep the original order', async () => {
  const source = 'skinparam BackgroundColor red\n' + style('document { BackgroundColor Gold; BackgroundColor Blue }') +
    'skinparam BackgroundColor Ivory\nclass Yard';
  assert.deepEqual(parseDiagram(source).styleRules, [rule('#ff0000'), rule('gold'), rule('blue'), rule('#fffff0')]);
  assert.deepEqual(pixel((await render(source)).svg), [255,255,240,255]);
});

test('The CSS reader keeps unknown properties and selectors as explicit located warnings', () => {
  const source = style('page { BackgroundColor gold }\ndocument { BackgroundColor blue; Quantum red; }') + 'class Yard';
  const result = compileText(source);
  assert.ok(result.ok);
  assert.deepEqual(result.input.styleRules, [rule('blue')]);
  assert.deepEqual(result.diagnostics.map(row => [row.code, row.location.line, row.message]), [
    ['text-style-noop', 2, 'Style selector page has no implemented effect.'],
    ['text-style-noop', 3, 'Unknown style property Quantum has no effect, matching native acceptance.'],
  ]);
});

test('Malformed CSS blocks keep their diagnostic type and physical token location', () => {
  for (const [source, message] of [
    ['<style> document { BackgroundColor blue } </style>\nclass Yard', /open on its own line/],
    ['<style>\ndocument { BackgroundColor blue }\nclass Yard', /Unclosed <style>/],
    [style('document\n{\nBackgroundColor Blue\n}') + 'class Yard', /missing selector block/],
    [style('document { BackgroundColor #red/missing }') + 'class Yard', /Unknown gradient color missing/],
  ]) {
    const result = compileText(source);
    assert.equal(result.ok, false);
    assert.match(result.diagnostics[0].message, message);
    assert.equal(result.diagnostics[0].code, 'text-syntax');
  }
  const included = 'document { BackgroundColor #red/UnknownPaint }';
  const result = compileText('!include shades.ink\nclass Yard', {
    include: ({ target }) => ({ id: target, source: style(included) }),
  });
  assert.equal(result.ok, false);
  assert.deepEqual(result.diagnostics[0].location, {
    file: 'shades.ink', line: 2, column: included.indexOf('UnknownPaint') + 1,
    expansionTrace: [{ line: 1, column: 1 }],
  });
});

test('Style clauses do not reclassify an Activity or cross a structural page boundary', () => {
  const paint = style('activityDiagram { document { BackgroundColor red|blue } }');
  const diagram = parseDiagram(paint + 'start\n:Receive;\nstop');
  const targets = ['activity', 'flowchart', 'interaction-overview'];
  const background = { kind: 'linear-gradient', from: 'red', to: 'blue', direction: 'horizontal' };
  assert.equal(diagram.type,'activity');
  assert.deepEqual(diagram.styleRules, targets.map(type => rule(background, type)));
  const set = validateDocumentSet(style('document { BackgroundColor blue }') + 'class A\nnewpage\nclass B');
  assert.ok(set.ok);
  assert.deepEqual(set.documentSet.documents.map(item => item.diagram.styleRules), [[rule('blue')], undefined]);
});

test('A stylesheet spelling inside Class members stays literal', () => {
  const result = compileText('class Yard {\n' + style('document { BackgroundColor red }') + '}');
  assert.ok(result.ok);
  assert.equal(result.input.styleRules, undefined);
  assert.deepEqual(result.input.nodes[0].attributes, ['<style>','document { BackgroundColor red }','</style>']);
});

test('The runnable stylesheet example renders the selected Sequence gradient in both styles', async () => {
  const source = await readFile(new URL('../examples/page-background-style.ink', import.meta.url), 'utf8');
  for (const renderer of ['inkstick', 'excalidraw']) {
    const image = await render(source, { renderer });
    const gradient = /<linearGradient [\s\S]*?<\/linearGradient>/.exec(image.svg)[0];
    assert.match(gradient, /x1="50%" y1="0%"/);
    assert.match(gradient, /stop-color="#e5eafa"/);
    assert.doesNotMatch(gradient, /#d8ece0/);
  }
});
