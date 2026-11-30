import assert from 'node:assert/strict';
import test from 'node:test';
import { compileText, emojiCatalog, emojiCode, render, rendererNames, validate } from '@inkstick/core';

test('a wrapped emoji catalog keeps its prefix, source positions and known labels', () => {
  const source = "@startuml checks\n' inspect symbols\n  eMoJi 1F6\n@enduml";
  const result = compileText(source);
  assert.equal(result.ok, true);
  assert.equal(result.input.type, 'sequence');
  assert.deepEqual(result.input.events, []);
  assert.deepEqual(result.input.participants, []);
  assert.equal(result.input.title, 'Emoji · 1f6 · 181 entries');
  assert.match(result.input.notices[0].text, /^\|<:1f600:> 1f600 · grinning\|/);
  assert.deepEqual(result.sourceMap.$, { line: 3, column: 3 });
  assert.deepEqual(result.sourceMap['notices.0.text'], { line: 3, column: 3 });
});

test('an omitted prefix defaults to block 26 and long results keep complete table rows', () => {
  const defaultCatalog = compileText('emoji');
  assert.equal(defaultCatalog.ok, true);
  assert.deepEqual(defaultCatalog.input, compileText('emoji 26').input);
  const large = compileText('emoji 1');
  assert.equal(large.ok, true);
  assert.ok(large.input.notices.length > 1);
  const keys = [];
  for (const { text } of large.input.notices) {
    assert.ok(text.length <= 6000);
    for (const row of text.split('\n')) {
      assert.ok(row.startsWith('|') && row.endsWith('|'));
      keys.push(...[...row.matchAll(/<:([^:]+):>/g)].map(match => match[1]));
    }
  }
  assert.deepEqual(keys, Object.keys(emojiCatalog).filter(key => key.startsWith('1')));
});

test('an empty selection warns, mixed UML fails and emoji can remain a participant name', () => {
  const missing = validate('  emoji no_such_prefix');
  assert.equal(missing.ok, true);
  assert.equal(missing.diagnostics[0].code, 'text-emoji-catalog-empty');
  assert.deepEqual(missing.diagnostics[0].location, { line: 1, column: 3 });
  const punctuated = compileText('emoji <test>|_#~');
  assert.equal(punctuated.input.title, 'Emoji · ~<test>&#124;~_&#35;&#126; · 0 entries');
  const mixed = validate('@startuml\n emoji 26\n    class Dispatch\n@enduml');
  assert.equal(mixed.ok, false);
  assert.match(mixed.diagnostics[0].message, /requires a standalone document/);
  assert.deepEqual(mixed.diagnostics[0].location, { line: 3, column: 5 });
  const ordinary = compileText('emoji -> Dispatch: Ready');
  assert.equal(ordinary.ok, true);
  assert.deepEqual(ordinary.input.participants.map(participant => participant.id), ['emoji', 'Dispatch']);
});

for (const renderer of rendererNames) {
  test(`${renderer} renders the selected catalog and the full artwork notice`, async () => {
    const result = await render('emoji 260', { renderer, metadata: false });
    const expected = Object.keys(emojiCatalog).filter(key => key.startsWith('260')).map(emojiCode).sort();
    const code = [...result.svg.matchAll(/data-emoji-code="([^"]+)"/g)].map(match => match[1]).sort();
    assert.deepEqual(code, expected);
    assert.match(result.svg, /data-inkstick-emoji-license="true"/);
  });
}
