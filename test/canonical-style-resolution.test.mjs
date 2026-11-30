import assert from 'node:assert/strict';
import test from 'node:test';
import { diagram, resolveStyle } from '@inkstick/core';

test('scoped and inline styles merge property by property', () => {
  const model = diagram('class', { styleRules: [
    { selector: { target: 'element' }, style: { color: 'navy', text: { size: 16, color: '#345678' } } },
    { selector: { target: 'node-header', diagram: 'class', id: 'Ramp' }, style: { text: { bold: true } } },
    { selector: { target: 'node-header', diagram: 'sequence' }, style: { text: { size: 32 } } },
  ] }).class('Ramp').build();
  const body = resolveStyle(model, { target: 'node', id: 'Ramp' });
  assert.equal(body.color, 'navy');
  const header = resolveStyle(model, { target: 'node-header', id: 'Ramp' }, { text: { size: 19 } }, ['element']);
  assert.deepEqual(header.text, { size: 19, color: '#345678', bold: true });
});

test('qualifier ordering and scheme filtering do not alter model topology', () => {
  const model = diagram('sequence', { colorScheme: 'dark', styleRules: [
    { selector: { target: 'element' }, style: { color: 'black' } },
    { selector: { target: 'message', styleClass: 'receipt' }, colorScheme: 'dark', style: { color: 'white' } },
    { selector: { target: 'message', styleClass: 'receipt' }, colorScheme: 'light', style: { color: 'navy' } },
  ] }).participant('Loader').participant('Ramp').message('Loader', 'Ramp', 'Receipt').build();
  assert.equal(resolveStyle(model, { target: 'message', styleClasses: ['receipt'] }).color, 'white');
  assert.equal(resolveStyle(model, { target: 'message', styleClasses: ['other'] }).color, 'black');
  assert.deepEqual([model.events[0].from, model.events[0].to], ['Loader', 'Ramp']);
});
