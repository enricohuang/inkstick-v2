import { pathToFileURL } from 'node:url';
import {
  buildNativeUmlWorkspace, projectNativeStateView, renderNativeStateView, serializeUmlWorkspaceJson,
} from '@inkstick/core';

export function lockerStateDeclarations() {
  const label = (alias, caption) => ({ alias, body: [caption], languages: ['plain text'] });
  const door = {
    alias: 'door', name: 'Locker door',
    vertices: [
      { kind: 'pseudostate', alias: 'start' },
      { kind: 'state', alias: 'closed', name: 'Closed', entry: label('latch', 'Check latch') },
      {
        kind: 'state', alias: 'open', name: 'Open',
        regions: [{
          alias: 'sensor', name: 'Parcel sensor',
          vertices: [
            { kind: 'pseudostate', alias: 'read' },
            { kind: 'state', alias: 'detect', name: 'Detect parcel' },
          ],
          transitions: [{ alias: 'observe', sourceNode: 'read', targetNode: 'detect' }],
        }],
      },
    ],
    transitions: [
      { alias: 'power', sourceNode: 'start', targetNode: 'closed' },
      {
        alias: 'release', sourceNode: 'closed', targetNode: 'open',
        triggers: [{ alias: 'key', name: 'Unlock command', event: 'request' }],
        guard: { alias: 'authorised', specification: { kind: 'Boolean', value: true } },
        effect: label('unlock', 'Release latch'),
      },
      { alias: 'log', sourceNode: 'closed', targetNode: 'closed', transitionKind: 'internal',
        effect: label('count', 'Record attempt') },
    ],
  };
  const occurrences = [
    { alias: 'locker', element: 'Locker' },
    { alias: 'door', element: 'Locker::door', parent: 'locker' },
    ...[...door.vertices, ...door.transitions].map(({ alias }) => ({
      alias, element: 'Locker::door::' + alias, parent: 'door',
    })),
    { alias: 'sensor', element: 'Locker::door::open::sensor', parent: 'open' },
    ...['read', 'detect', 'observe'].map(alias => ({
      alias, element: 'Locker::door::open::sensor::' + alias, parent: 'sensor',
    })),
  ];
  return {
    umlVersion: '2.5.1', resource: 'urn:example:locker-state-authoring',
    declarations: [
      { kind: 'state-machine', alias: 'Locker', name: 'Parcel locker', regions: [door] },
      { kind: 'any-receive-event', alias: 'request', name: 'Parcel pickup request' },
    ],
    views: [{ id: 'door', kind: 'state', title: 'Parcel locker door', occurrences }],
  };
}

export function lockerStateAuthoringView() {
  const { workspace, aliases } = buildNativeUmlWorkspace(lockerStateDeclarations());
  return { workspace, stateMachine: aliases.find(row => row.alias === 'Locker').element };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { workspace, stateMachine } = lockerStateAuthoringView();
  if (process.argv.includes('--workspace')) {
    process.stdout.write(serializeUmlWorkspaceJson(workspace));
  } else if (process.argv.includes('--svg')) {
    const renderer = process.argv.includes('--excalidraw') ? 'excalidraw' : 'inkstick';
    const { image } = await renderNativeStateView(workspace, 'door', { stateMachine, renderer });
    process.stdout.write(image.svg);
  } else {
    const { transitions } = projectNativeStateView(workspace, 'door', { stateMachine });
    console.log(JSON.stringify(transitions, null, 2));
  }
}
