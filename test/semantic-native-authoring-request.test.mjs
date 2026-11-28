import assert from 'node:assert/strict';
import test from 'node:test';
import { authorNativeUmlRequest, compileNativeUmlText, SemanticDataError } from '@inkstick/core';
import { parcelAuthoringRequest } from '../examples/semantic/parcel-authoring-request.mjs';
import { lockerReconciliationDeclarations } from '../examples/semantic/locker-reconciliation.mjs';
import { parcelTextReconciliation } from '../examples/semantic/parcel-text-reconciliation.mjs';

const envelope = (operation, fields) => ({ format: 'inkstick.native-uml-authoring', version: 1, operation, ...fields });
const refusal = (code, path) => error => error instanceof SemanticDataError &&
  error.diagnostics.some(item => item.code === code && (path === undefined || path === item.path));

test('passive Class build and typed reconciliation share the native SDK', () => {
  const { before, after, decisions } = lockerReconciliationDeclarations();
  const request = envelope('build', { specification: before });
  const base = authorNativeUmlRequest(request);
  assert.deepEqual(authorNativeUmlRequest(JSON.stringify(request)), base);
  const updated = authorNativeUmlRequest(envelope('reconcile', { specification: after, existing: base, options: decisions }));
  assert.deepEqual(updated.aliases.find(row => row.alias === 'CollectionBox').element,
    base.aliases.find(row => row.alias === 'Locker').element);
  assert.deepEqual(updated.reconciliation.retainedViews, ['operations']);
});

test('passive compact compilation and reconciliation retain native work and output identities', () => {
  const compile = parcelAuthoringRequest();
  const native = authorNativeUmlRequest(compile);
  const direct = compileNativeUmlText(compile.text, compile.options);
  assert.deepEqual(native.workspace, direct.workspace);
  assert.ok(native.work.usedAuthoringSteps > direct.work.usedAuthoringSteps);
  const { revision, options, result } = parcelTextReconciliation();
  const revised = authorNativeUmlRequest(envelope('reconcile-text', { text: revision, existing: native, options }));
  assert.deepEqual(revised.workspace, result.workspace);
  assert.deepEqual(revised.reconciliation, result.reconciliation);
});

test('authoring envelopes charge one exact allowance including passive admission', () => {
  const request = parcelAuthoringRequest();
  const { work } = authorNativeUmlRequest(request);
  request.options = { ...request.options, maxAuthoringSteps: work.usedAuthoringSteps };
  assert.equal(authorNativeUmlRequest(request).work.usedAuthoringSteps, work.usedAuthoringSteps);
  request.options.maxAuthoringSteps--;
  assert.throws(() => authorNativeUmlRequest(request), refusal('native-authoring-budget'));
});

test('budget accessors and proxies are refused before any executable property access', () => {
  const request = parcelAuthoringRequest();
  let touched = false;
  const options = { ...request.options, get maxAuthoringSteps() { touched = true; return 100000; } };
  assert.throws(() => authorNativeUmlRequest({ ...request, options }),
    refusal('native-authoring-request-passive-limit', '/options/maxAuthoringSteps'));
  const proxy = new Proxy(request, { getPrototypeOf() { touched = true; return null; } });
  assert.throws(() => authorNativeUmlRequest(proxy), SemanticDataError);
  assert.equal(touched, false);
});

test('malformed JSON and semantic specification refusals keep their own locations', () => {
  assert.throws(() => authorNativeUmlRequest('{"operation": !!}', { sourceName: 'bad-request.json' }), error =>
    error instanceof SemanticDataError && error.diagnostics[0].source.name === 'bad-request.json');
  const { before } = lockerReconciliationDeclarations();
  before.declarations[0].attributes[0].type = 'UnknownType';
  assert.throws(() => authorNativeUmlRequest(envelope('build', { specification: before })),
    error => error instanceof SemanticDataError && error.diagnostics[0].path.startsWith('/specification/declarations/'));
});

test('passive authoring rejects oversized JSON before attempting to parse it', () => {
  assert.throws(() => authorNativeUmlRequest(' '.repeat(4000001)), refusal('native-authoring-request-size', ''));
});
