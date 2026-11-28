import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  compileDocumentSet, compileText, createMemoryIncludeResolver, parseText, preprocessText, preprocessTextAsync,
} from '../dist/index.js';

const rows = (...lines) => lines.join('\n');
const view = (...lines) => rows('@startuml', ...lines, '@enduml');
const fragment = (id, ...lines) => ({ id, source: rows(...lines) });
const expand = (source, options) => {
  const result = preprocessText(source, options);
  assert.equal(result.ok, true, JSON.stringify(result.diagnostics));
  return result.value;
};

test('runs fragments after supplied variables and before the root', () => {
  const configurations = [fragment('default.cfg', '!$operation ?= "Prepared"', '!$recipient = "East"'),
    fragment('app.cfg', '!$target = $recipient + " desk"')];
  const result = expand('A -> B : $operation for $target', { configurations, variables: { $operation: 'Review' } });
  assert.equal(result.source, 'A -> B : Review for East desk');
});

test('allows the root to override configurable defaults', () => {
  const configurations = [fragment('defaults.cfg', '!$status ?= "New"')];
  const diagram = parseText(view('A -> B : $status', '!$status = "Ready"', 'A -> B : $status'), { configurations });
  assert.deepEqual(diagram.events.map(event => event.label), ['New', 'Ready']);
});

test('inserts configured rows after the wrapper and keeps their source excerpts', () => {
  const configurations = [fragment('forms.cfg', '  class Record')];
  const result = compileText(view('class Desk'), { configurations, sourceName: 'forms.ink' });
  assert.equal(result.ok, true, JSON.stringify(result.diagnostics));
  assert.deepEqual(result.input.nodes.map(node => node.id), ['Record', 'Desk']);
  assert.deepEqual(result.sourceMap['nodes.0'], { line: 1, column: 3, file: 'forms.cfg' });
  assert.equal(result.preprocessed.sources['forms.cfg'], '  class Record');
});

test('registers callable definitions from a preceding configuration', () => {
  const configurations = [fragment('forms.cfg', '!procedure $prepare($label)', 'A -> B : $label', '!endprocedure')];
  const result = compileText(view('$prepare("North office")'), { configurations, sourceName: 'deck.ink' });
  assert.equal(result.ok, true, JSON.stringify(result.diagnostics));
  assert.equal(result.input.events[0].label, 'North office');
  assert.deepEqual(result.sourceMap['events.0'].expansionTrace, [{ line: 2, column: 1, file: 'deck.ink' }]);
  assert.equal(result.sourceMap['events.0'].file, 'forms.cfg');
});

test('replays each original fragment for an independent source envelope', () => {
  const source = rows(view('A -> B : $state', '!$state = "Changed"'), view('A -> B : $state'));
  const configurations = [fragment('defaults.cfg', '!$state ?= "Initial"', '!log Defaults')];
  const packet = compileDocumentSet(source, { configurations });
  assert.equal(packet.ok, true, JSON.stringify(packet.diagnostics));
  assert.deepEqual(packet.input.documents.map(row => row.diagram.events[0].label), ['Initial', 'Initial']);
  assert.deepEqual(packet.logs.map(row => row.text), ['Defaults', 'Defaults']);
});

test('allows identical repeated fragment identities and executes each occurrence', () => {
  const config = fragment('repeat.cfg', '!$count = $count + 1', '!log $count');
  const output = expand('class Ready', { configurations: [config, config], variables: { $count: 0 } });
  assert.deepEqual(output.logs.map(log => log.text), ['1', '2']);
});

test('rejects different snapshots of the same source identity before executing them', () => {
  const configurations = [fragment('duplicate.cfg', '!log first'), fragment('duplicate.cfg', '!log second')];
  const failure = preprocessText('class Main', { configurations });
  assert.equal(failure.ok, false);
  assert.deepEqual(failure.diagnostics[0].location, { file: 'duplicate.cfg', line: 1, column: 1 });
  assert.match(failure.diagnostics[0].message, /same source/);
  assert.equal(failure.diagnostics[0].sourceLine, '!log first');
  assert.equal(failure.logs, undefined);
  assert.equal(failure.partial, undefined);
});

test('enforces input, fragment and identity bounds with physical configuration diagnostics', () => {
  const invalid = [
    [{ configurations: [fragment('', 'class Main')] }, /nonempty bounded/],
    [{ configurations: [fragment('root.ink', 'different')], sourceName: 'root.ink' }, /cannot replace the root/],
    [{ configurations: Array.from({ length: 1001 }, (_, index) => fragment(`fragment-${index}.cfg`, '')) }, /1000 fragments/],
    [{ configurations: [fragment('long.cfg', ' '.repeat(200001))] }, /character budget/],
    [{ configurations: [fragment('root-budget.cfg', ' '.repeat(31))], limits: { inputCharacters: 37 } }, /Configurations and source/],
  ];
  for (const [options, expected] of invalid) {
    const failure = preprocessText('class Main', options);
    assert.equal(failure.ok, false);
    assert.match(failure.diagnostics[0].message, expected);
  }
});

test('copies all fragment text before an async resolver can change a caller record', async () => {
  const later = fragment('later.cfg', '!$label="Original"');
  const configurations = [fragment('load.cfg', '!include unit.ink'), later];
  const result = await preprocessTextAsync('A -> B : $label', {
    configurations, include: async () => {
      later.source = '!$label="Changed"';
      configurations.push(fragment('late.cfg', '!$label="New fragment"'));
      return { id: 'unit.ink', source: '!log resolved' };
    },
  });
  assert.equal(result.ok, true, JSON.stringify(result.diagnostics));
  assert.equal(result.value.source, 'A -> B : Original');
});

test('resolves configured paths from the root and nested modules from their own directory', () => {
  const include = createMemoryIncludeResolver({
    'diagrams/cells/shell.ink': '!include desk.ink', 'diagrams/cells/desk.ink': 'class Desk',
  });
  const configurations = [fragment('setup/defaults.cfg', '!include cells/shell.ink')];
  const requests = [];
  const result = expand('class Root', { configurations, sourceName: 'diagrams/root.ink', include: request => {
    requests.push([request.from, request.location.file]);
    return include(request);
  } });
  assert.equal(result.source, 'class Desk\nclass Root');
  assert.deepEqual(requests, [
    ['diagrams/root.ink', 'setup/defaults.cfg'], ['diagrams/cells/shell.ink', 'diagrams/cells/shell.ink'],
  ]);
});

test('context builtins refer to the root even inside a configuration', () => {
  const result = expand('B -> A : %filename()', {
    sourceName: 'district/queue.ink', configurations: [fragment('styles/desk.cfg', 'A -> B : %filename() %dirpath()')],
  });
  assert.equal(result.source, 'A -> B : queue.ink district\nB -> A : queue.ink');
  assert.equal(result.lines[0].location.file, 'styles/desk.cfg');
});

test('preserves independent physical comment state for each fragment', () => {
  const configurations = [fragment('first.cfg', "' ignored", " /' unterminated local comment"),
    fragment('second.cfg', 'class Inserted')];
  const result = expand('class Main', { configurations });
  assert.equal(result.source, 'class Inserted\nclass Main');
  assert.equal(result.lines[0].location.file, 'second.cfg');
});

test('runs a conditional opened by one fragment and closed by the root', () => {
  const configurations = [fragment('open.cfg', '!if 1'), fragment('visible.cfg', 'class Before')];
  const result = expand(view('class During', '!endif', 'class After'), { configurations });
  assert.equal(result.source, view('class Before', 'class During', 'class After'));
});

test('reads multiline ordered JSON across successive fragments and the root', () => {
  const configurations = [fragment('open.cfg', '!$message={', '"name": "Old",'),
    fragment('middle.cfg', '"name": "New",', '"receipt": 90071992547409937')];
  const result = expand(view('}', 'A -> B : $message.name $message.receipt'), { configurations });
  assert.equal(result.source, view('A -> B : New 90071992547409937'));
});

test('preserves source span identity when a logical continuation crosses fragments', () => {
  const configurations = [fragment('start.cfg', 'A -> B : New\\'), fragment('end.cfg', ' label')];
  const result = expand(view('B -> A : Ack'), { configurations });
  assert.equal(result.source, view('A -> B : New label', 'B -> A : Ack'));
  assert.deepEqual(result.lines[1].origins.map(span => span.location.file), ['start.cfg', 'end.cfg']);
});

test('preserves completed output and logs at a configuration failure', () => {
  const configurations = [fragment('prepare.cfg', 'class Visible', '!log prepared', '!assert 0 : "blocked"')];
  const result = preprocessText('class Main', { configurations, sourceName: 'root.ink' });
  assert.equal(result.ok, false);
  assert.equal(result.partial.source, 'class Visible');
  assert.deepEqual(result.logs.map(row => row.text), ['prepared']);
  assert.equal(result.diagnostics[0].location.file, 'prepare.cfg');
  assert.equal(result.diagnostics[0].sourceLine, '!assert 0 : "blocked"');
});
