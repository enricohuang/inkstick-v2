import { pathToFileURL } from 'node:url';
import { prepareNativeTimingViewArtifacts, projectNativeTimingView, renderNativeTimingView } from '@inkstick/core';
import { interaction, interactionRef, lockerTimingWorkspace } from './locker-timing-facts.mjs';

export { interaction, interactionRef };
const sample = (id, ref, at) => ({ id, element: interactionRef(ref), at });

export function lockerTimingViewWorkspace() {
  const workspace = lockerTimingWorkspace();
  const occurrence = ref => ({ id: 'timing-' + ref, element: interactionRef(ref),
    ...(ref === 'Pickup' ? {} : { parent: 'timing-Pickup' }) });
  workspace.views.push({
    id: 'pickup-timing',
    kind: 'timing',
    occurrences: ['Pickup', 'Reader', 'Door', 'request', 'CodeChecked', 'Sent', 'Elapsed', 'ResponseWindow'].map(occurrence),
    timingView: {
      version: 1,
      unit: 'ms',
      window: { from: '9007199254740993.000', to: '9007199254741003.000' },
      lifelineOrder: ['Reader', 'Door'].map(interactionRef),
      samples: [
        sample('requestStart', 'requestSend', '9007199254740994.000'),
        sample('requestArrives', 'requestReceive', '9007199254740996.500'),
        sample('condition', 'CodeChecked', '9007199254740997.125'),
        sample('release', 'replySend', '9007199254741000.000'),
        sample('observedSend', 'Sent', '9007199254740994.0'),
      ],
      segments: [{ id: 'verified', lifeline: interactionRef('Door'), invariant: interactionRef('CodeChecked'),
        from: 'condition', to: 'release' }],
      constraints: [{ element: interactionRef('ResponseWindow'), from: 'requestStart', to: 'requestArrives' }],
      observations: [
        { element: interactionRef('Elapsed'), from: 'requestStart', to: 'requestArrives' },
        { element: interactionRef('Sent'), from: 'observedSend' },
      ],
      messages: [{ element: interactionRef('request'), send: 'requestStart', receive: 'requestArrives' }],
    },
  });
  return workspace;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const workspace = lockerTimingViewWorkspace();
  const options = { interaction, seed: 37,
    renderer: process.argv.includes('--excalidraw') ? 'excalidraw' : 'inkstick' };
  if (process.argv.includes('--svg')) {
    process.stdout.write((await renderNativeTimingView(workspace, 'pickup-timing', options)).image.svg);
  } else {
    const result = process.argv.includes('--workspace') ? workspace
      : process.argv.includes('--bundle') ? await prepareNativeTimingViewArtifacts(workspace, 'pickup-timing', options)
        : projectNativeTimingView(workspace, 'pickup-timing', options);
    console.log(JSON.stringify(result, null, 2));
  }
}
