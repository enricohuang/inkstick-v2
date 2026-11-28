import { pathToFileURL } from 'node:url';
import {
  buildNativeUmlWorkspace, projectNativeTimingView, renderNativeTimingView, serializeUmlWorkspaceJson,
} from '@inkstick/core';

export function parcelTimingDeclarations() {
  const value = (kind, value) => ({ alias: 'value', value: { kind, value, type: kind } });
  const send = 'Intake::sent';
  const receive = 'Intake::received';
  const recorded = 'Intake::recorded';
  const lower = '9007199254741010';
  const to = '9007199254741018';
  const sample = (id, element, at) => ({ id, element, at });
  return {
    umlVersion: '2.5.1', resource: 'urn:example:parcel-timing-authoring', primitiveTypes: true,
    declarations: [
      {
        kind: 'interaction', alias: 'Intake', name: 'Parcel intake time',
        lifelines: [{ alias: 'scanner', name: 'Barcode scanner' }, { alias: 'registry', name: 'Parcel registry' }],
        fragments: [
          { kind: 'message-occurrence', alias: 'sent', covered: 'scanner' },
          { kind: 'message-occurrence', alias: 'received', covered: 'registry' },
          { kind: 'state-invariant', alias: 'recorded', name: 'Stored parcel', covered: 'registry',
            invariant: { alias: 'stored', specification: value('String', 'Recorded') } },
        ],
        messages: [{ alias: 'scan', name: 'Register parcel', messageSort: 'asynchCall', send: 'sent', receive: 'received' }],
      },
      { kind: 'time-observation', alias: 'sentTime', name: 'Sent time', event: send },
      { kind: 'duration-observation', alias: 'latency', name: 'Registry latency', events: [send, receive],
        firstEvents: [true, false] },
      { kind: 'duration-expression', alias: 'minDuration', expression: value('Real', '2.125') },
      { kind: 'duration-expression', alias: 'maxDuration', expression: value('Real', '3.0') },
      { kind: 'duration-constraint', alias: 'receiptWindow', name: 'Receipt window',
        events: [send, receive], firstEvents: [true, false],
        interval: { alias: 'closed', minimum: 'minDuration', maximum: 'maxDuration' } },
    ],
    views: [{
      id: 'intake-time', kind: 'timing', title: 'Parcel receipt window',
      occurrences: [
        { alias: 'intake', element: 'Intake' },
        ...['Intake::scanner', 'Intake::registry', 'Intake::scan', recorded, 'sentTime', 'latency', 'receiptWindow']
          .map((element, index) => ({ alias: 'track-' + index, element, parent: 'intake' })),
      ],
      timingView: {
        version: 1, unit: 'ms', window: { from: lower + '.0', to: to + '.0' },
        lifelineOrder: ['Intake::scanner', 'Intake::registry'],
        samples: [
          sample('emitted', send, '9007199254741011.0'),
          sample('arrived', receive, '9007199254741013.5'),
          sample('stored', recorded, '9007199254741016.125'),
        ],
        segments: [{ id: 'storage', lifeline: 'Intake::registry', invariant: recorded, from: 'arrived', to: 'stored' }],
        constraints: [{ element: 'receiptWindow', from: 'emitted', to: 'arrived' }],
        observations: [{ element: 'sentTime', from: 'emitted' }, { element: 'latency', from: 'emitted', to: 'arrived' }],
        messages: [{ element: 'Intake::scan', send: 'emitted', receive: 'arrived' }],
      },
    }],
  };
}

export function parcelTimingAuthoringView() {
  const { workspace, aliases } = buildNativeUmlWorkspace(parcelTimingDeclarations());
  return { workspace, interaction: aliases.find(row => row.alias === 'Intake').element };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { workspace, interaction } = parcelTimingAuthoringView();
  if (process.argv.includes('--workspace')) {
    process.stdout.write(serializeUmlWorkspaceJson(workspace));
  } else if (process.argv.includes('--svg')) {
    const renderer = process.argv.includes('--excalidraw') ? 'excalidraw' : 'inkstick';
    const { image } = await renderNativeTimingView(workspace, 'intake-time', { interaction, renderer });
    process.stdout.write(image.svg);
  } else {
    const { samples, constraints, observations } = projectNativeTimingView(workspace, 'intake-time', { interaction });
    console.log(JSON.stringify({ samples, constraints, observations }, null, 2));
  }
}
