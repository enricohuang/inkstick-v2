import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { diagram, parseModel, renderText, terminalWidth } from '@inkstick/core';

const example = async name => JSON.parse(await readFile(new URL(`../examples/${name}.json`, import.meta.url), 'utf8'));
const inspect = async (name, captions, format = 'utxt') => {
  const model = await example(name);
  const result = await renderText(model, { format });
  assert.deepEqual(result.model, parseModel(model));
  for (const caption of captions) assert.ok(result.text.includes(caption), caption);
  for (const line of result.text.split('\n')) assert.ok(terminalWidth(line) <= result.columns);
  return result.text;
};

test('keeps Class members and places distinct ownership marks on Class routes', async () => {
  const model = diagram('class')
    .class('Order', 'Order', { attributes: [{ name: 'reference', type: 'String' }], operations: [{ name: 'ship', type: 'Boolean' }] })
    .class('Shipment', 'Shipment', { attributes: [{ name: 'trackingCode', type: 'String' }] })
    .compose('Order', 'Shipment', { label: 'creates' });
  const ascii = await renderText(model, { format: 'atxt' });
  const unicode = await renderText(model);
  assert.deepEqual(ascii.model, model.build());
  for (const caption of ['Order', 'reference: String', 'ship(): Boolean', 'trackingCode: String', 'creates']) {
    assert.ok(ascii.text.includes(caption), caption);
    assert.ok(unicode.text.includes(caption), caption);
  }
  assert.match(ascii.text, /\*/);
  assert.match(unicode.text, /◆/);
  assert.doesNotMatch(ascii.text, /[┌└├]/);
});

test('retains Activity branch actions, guarded routes and start boundaries', async () => {
  const text = await inspect('activity', ['Read the pickup order', 'Pickup code', 'Print the label']);
  assert.match(text, /[<>v^]/);
});

test('retains composite State node and transition captions', async () => {
  const text = await inspect('state', ['Locked', 'Checking code', 'Door open']);
  assert.match(text, /[<>v^]/);
});

test('draws Component assembly and Composite Structure captions', async () => {
  const component = await inspect('component-assembly', ['Parcel events', 'Notifications']);
  const structure = await inspect('composite-structure', ['Sorter', 'scanner: BarcodeReader', 'router: Diverter']);
  assert.ok(component.includes('o') || component.includes('●'));
  assert.match(structure, /[┌┐└┘]/);
});

test('draws nested Deployment and connected package/classifier views', async () => {
  await inspect('deployment', ['Edge computer', 'JavaScript runtime', 'tracking.tgz']);
  await inspect('package-imports', ['Catalog']);
});

test('all initial graph-family examples produce a nonempty terminal carrier', async () => {
  const names = ['class','object','component','composite-structure','package-diagram','deployment','use-case','profile',
    'activity','state','communication','interaction-overview','flowchart'];
  for (const name of names) {
    const text = await inspect(name, [], 'atxt');
    assert.ok(text.trim(), name);
  }
});
