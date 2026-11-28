import { pathToFileURL } from 'node:url';
import { prepareNativeStateViewArtifacts, projectNativeStateView, renderNativeStateView } from '@inkstick/core';

export const lockerResource = 'urn:example:locker-state-machine';
export const lockerStateRef = ref => ({ resource: lockerResource, ref });
export const stateMachine = lockerStateRef('Locker');
const refs = (...ids) => ids.map(ref => ({ ref }));
const record = (id, metaclass, properties) => ({ id, metaclass, properties });
const transition = (id, source, target, properties = {}) =>
  record(id, 'Transition', { source: refs(source), target: refs(target), ...properties });

export function lockerStateWorkspace() {
  const model = {
    format: 'inkstick.uml-model', version: 1, umlVersion: '2.5.1',
    resources: [{
      uri: lockerResource,
      elements: [
        record('Package', 'Package', { name: ['Parcel lockers'], packagedElement: refs('Locker', 'CodeSignal', 'CodeEvent') }),
        record('Locker', 'StateMachine', { name: ['Locker'], region: refs('Door', 'Indicator') }),
        record('Door', 'Region', {
          name: ['Door'], subvertex: refs('ready', 'Closed', 'Unlocked', 'remember'),
          transition: refs('power', 'open', 'recordAttempt', 'resume'),
        }),
        record('Indicator', 'Region', {
          name: ['Indicator'], subvertex: refs('Quiet', 'Flashing'), transition: refs('notify'),
        }),
        record('ready', 'Pseudostate', { name: ['Initialize'] }),
        record('Closed', 'State', { name: ['Closed'], entry: refs('checkLatch') }),
        record('Unlocked', 'State', { name: ['Unlocked'] }),
        record('remember', 'Pseudostate', { name: ['Remember door'], kind: ['shallowHistory'] }),
        record('Quiet', 'State', { name: ['Quiet'] }),
        record('Flashing', 'State', { name: ['Flashing'] }),
        transition('power', 'ready', 'Closed'),
        transition('open', 'Closed', 'Unlocked', { trigger: refs('accepted'), guard: refs('activeCode'), effect: refs('unlockDoor') }),
        transition('recordAttempt', 'Closed', 'Closed', { kind: ['internal'], effect: refs('countAttempt') }),
        transition('resume', 'remember', 'Closed'),
        transition('notify', 'Quiet', 'Flashing'),
        record('CodeSignal', 'Signal', { name: ['Code accepted'] }),
        record('CodeEvent', 'SignalEvent', { name: ['Code accepted'], signal: refs('CodeSignal') }),
        record('accepted', 'Trigger', { name: ['accepted'], event: refs('CodeEvent') }),
        record('activeCode', 'Constraint', { specification: refs('active') }),
        record('active', 'LiteralBoolean', { value: [true] }),
        record('checkLatch', 'OpaqueBehavior', { body: ['check latch'], language: ['plain text'] }),
        record('unlockDoor', 'OpaqueBehavior', { body: ['unlock door'], language: ['plain text'] }),
        record('countAttempt', 'OpaqueBehavior', { body: ['count attempt'], language: ['plain text'] }),
      ],
    }],
  };
  const occurrence = (ref, parent) => ({
    id: ref, element: lockerStateRef(ref), ...(parent === undefined ? {} : { parent }),
  });
  const view = id => ({
    id, kind: 'state',
    occurrences: [
      occurrence('Locker'), occurrence('Door', 'Locker'), occurrence('Indicator', 'Locker'),
      ...['ready', 'Closed', 'Unlocked', 'remember', 'power', 'open', 'recordAttempt', 'resume'].map(ref => occurrence(ref, 'Door')),
      ...['Quiet', 'Flashing', 'notify'].map(ref => occurrence(ref, 'Indicator')),
    ],
  });
  return { format: 'inkstick.uml-workspace', version: 1, model, views: [view('locker'), view('side-view')] };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const workspace = lockerStateWorkspace();
  const options = { stateMachine, seed: 37,
    renderer: process.argv.includes('--excalidraw') ? 'excalidraw' : 'inkstick' };
  if (process.argv.includes('--svg')) {
    process.stdout.write((await renderNativeStateView(workspace, 'locker', options)).image.svg);
  } else {
    const result = process.argv.includes('--workspace') ? workspace
      : process.argv.includes('--bundle') ? await prepareNativeStateViewArtifacts(workspace, 'locker', options)
        : projectNativeStateView(workspace, 'locker', options);
    console.log(JSON.stringify(result, null, 2));
  }
}
