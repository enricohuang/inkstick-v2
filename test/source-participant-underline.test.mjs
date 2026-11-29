import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { compileText, createMemoryIncludeResolver, parseText, renderPages, rendererNames } from '@inkstick/core';

const sample = readFileSync(new URL('../examples/source-participant-underline.ink', import.meta.url), 'utf8');
const setting = 'skinparam sequenceParticipant underline';
const message = 'Desk -> Gate : Inspect';

test('the final global underline applies to all explicit and inferred participants', () => {
  const declarations = [
    'participant Desk', 'actor Lead', 'boundary Gate', 'control Reader',
    'entity Load', 'database Record', 'collections Scans', 'queue Pending',
  ];
  const input = [...declarations, 'Desk -> Unlisted : Submit', 'Unlisted -> Gate : Inspect',
    'skinparam sequenceParticipant none', '  skinparam sequenceParticipant UnDeRLinE',
  ].join('\n');
  const result = compileText(input);
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  assert.equal(result.input.participants.length, 9);
  result.input.participants.forEach((participant, index) => {
    assert.equal(participant.headerUnderline, true, participant.id);
    const origin = result.sourceMap['participants.' + index + '.headerUnderline'];
    assert.deepEqual(origin, { line: 12, column: 33 });
  });
  assert.equal(result.diagnostics.filter(d => d.code === 'text-style-noop').length, 1);
});

test('flat, nested and locked aliases retain the physical setting', () => {
  for (const [directives, line, column] of [
    [setting, 1, 31],
    ['skinparamlocked sequenceParticipant underline', 1, 37],
    ['skinparam sequence {\n  Participant underline\n}', 2, 15],
    ['skinparam {\n  sequenceParticipant underline\n}', 2, 23],
    ['skinparam {\n  sequence {\n    Participant underline\n  }\n}', 3, 17],
  ]) {
    const result = compileText(directives + '\n' + message);
    assert.ok(result.ok, JSON.stringify(result.diagnostics));
    assert.equal(result.input.participants[0].headerUnderline, true);
    assert.deepEqual(result.sourceMap['participants.0.headerUnderline'], { line, column });
  }
  const include = createMemoryIncludeResolver({ 'captions.ink': setting });
  const result = compileText('!include captions.ink\n' + message, { sourceName: 'handoff.ink', include });
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  assert.deepEqual(result.sourceMap['participants.0.headerUnderline'], {
    file: 'captions.ink', line: 1, column: 31, expansionTrace: [{ file: 'handoff.ink', line: 1, column: 1 }],
  });
});

test('qualifiers preserve the earlier option and other values disable it', () => {
  const qualified = 'skinparam sequenceParticipant<<inspect>> none';
  const scoped = compileText([setting, qualified, message].join('\n'));
  assert.ok(scoped.ok);
  assert.equal(scoped.input.participants[0].headerUnderline, true);
  assert.equal(scoped.diagnostics[0].code, 'text-style-noop');
  assert.equal(scoped.diagnostics[0].location.line, 2);
  const reset = compileText([setting, 'skinparam sequenceParticipant "underline"', message].join('\n'));
  assert.ok(reset.ok);
  assert.equal(reset.input.participants[0].headerUnderline, undefined);
  assert.equal(reset.sourceMap['participants.0.headerUnderline'], undefined);
  assert.equal(reset.diagnostics[0].code, 'text-style-noop');
  const wrongFamily = compileText(setting + '\nclass Desk');
  assert.ok(wrongFamily.ok);
  assert.equal(wrongFamily.input.type, 'class');
  assert.equal(wrongFamily.diagnostics[0].code, 'text-style-noop');
  assert.deepEqual(wrongFamily.diagnostics[0].location, { line: 1, column: 31 });
});

test('directives in caption and note bodies are literal text', () => {
  const input = ['title', setting, 'end title',
    'participant Desk [', setting, ']', message, 'note over Desk', setting, 'end note',
  ].join('\n');
  const result = compileText(input);
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  assert.equal(result.input.title, setting);
  assert.equal(result.input.participants[0].header, setting);
  assert.equal(result.input.participants[0].headerUnderline, undefined);
  assert.equal(result.input.events[1].label, setting);
  assert.deepEqual(result.diagnostics, []);
});

for (const renderer of rendererNames) {
  test(renderer + ' underlines real glyphs on heads, footboxes and logical pages', async () => {
    const model = parseText(sample.replace('Log --> Lead', 'newpage Confirmation\nLog --> Lead'));
    const control = { ...model, participants: model.participants.map(({ headerUnderline, ...participant }) => participant) };
    const [pages, unstyled] = await Promise.all([renderPages(model, { renderer }), renderPages(control, { renderer })]);
    assert.equal(pages.length, 2);
    assert.deepEqual(pages.map(({ width, height }) => [width, height]), unstyled.map(({ width, height }) => [width, height]));
    for (const page of pages) {
      const root = new DOMParser().parseFromString(page.svg, 'image/svg+xml').documentElement;
      const labels = Array.from(root.getElementsByTagName('g'))
        .filter(el => el.getAttribute('data-participant-underline') === 'true');
      assert.deepEqual(labels.map(el => el.getAttribute('data-participant-caption')).sort(),
        ['Lead', 'Lead', 'Log', 'Log', 'Station', 'Station']);
      for (const label of labels) {
        const strokes = Array.from(label.getElementsByTagName('path'));
        assert.equal(strokes.length, label.getAttribute('data-participant-caption') === 'Station' ? 2 : 1);
        assert.ok(strokes.every(path => !path.hasAttribute('stroke-dasharray')));
      }
    }
  });
}
