import { pathToFileURL } from 'node:url';
import {
  buildNativeUmlWorkspace, reconcileNativeUmlWorkspace, renderNativeClassView, serializeUmlWorkspaceJson,
} from '@inkstick/core';

export function lockerReconciliationDeclarations() {
  const before = {
    umlVersion: '2.5.1', resource: 'urn:example:locker-reconciliation', primitiveTypes: true,
    declarations: [
      { kind: 'class', alias: 'Locker', name: 'Parcel locker', attributes: [{
        alias: 'limit', name: 'parcel limit', type: 'Integer', lower: '0', upper: '1',
        default: { kind: 'Integer', value: '18', type: 'Integer' },
      }] },
      { kind: 'class', alias: 'Prototype', name: 'Old prototype' },
      { kind: 'class', alias: 'Ticket', name: 'Parcel ticket', attributes: [
        { alias: 'locker', name: 'assigned locker', type: 'Locker' },
      ] },
    ],
    views: [
      { id: 'usage', kind: 'class', occurrences: [{ alias: 'locker', element: 'Locker' }, { alias: 'ticket', element: 'Ticket' }] },
      { id: 'operations', kind: 'class', occurrences: [{ alias: 'locker', element: 'Locker' }] },
      { id: 'prototype', kind: 'class', occurrences: [{ alias: 'old', element: 'Prototype' }] },
    ],
  };
  const after = structuredClone(before);
  const [locker, , ticket] = after.declarations;
  locker.alias = 'CollectionBox';
  locker.name = 'Collection box';
  locker.attributes[0].default.value = '24';
  ticket.attributes[0].type = 'CollectionBox';
  after.declarations = [locker, ticket];
  after.views = [after.views[0]];
  after.views[0].occurrences[0].element = 'CollectionBox';
  return {
    before, after,
    decisions: {
      bindings: [{ alias: 'CollectionBox', previous: 'Locker' }],
      remove: ['Prototype'],
      removeViews: ['prototype'],
    },
  };
}

export function lockerReconciliation() {
  const { before, after, decisions } = lockerReconciliationDeclarations();
  const base = buildNativeUmlWorkspace(before);
  const result = reconcileNativeUmlWorkspace(after, base, decisions);
  return { base, result };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { result } = lockerReconciliation();
  if (process.argv.includes('--workspace')) {
    process.stdout.write(serializeUmlWorkspaceJson(result.workspace));
  } else if (process.argv.includes('--svg')) {
    const { image } = await renderNativeClassView(result.workspace, 'usage', { showMemberValues: true });
    process.stdout.write(image.svg);
  } else {
    console.log(JSON.stringify(result.reconciliation, null, 2));
  }
}
